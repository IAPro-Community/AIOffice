/**
 * Comandos com recibo. A central decide se uma ação pode acontecer; a tela só pede.
 * Repetir o mesmo id devolve o mesmo recibo, sem repetir a ação.
 *
 * Agente real só recebe instrução quando o adaptador dele declara como (`delivery`) e a entrega
 * (deliver.ts) está ligada; o recibo acompanha cada passo. Sem isso, o comando sai recusado, com o
 * motivo. Agentes de demonstração percorrem um ciclo simulado, e o recibo diz que é simulação.
 */
import { COMMAND_TYPES, INSTRUCTION_ACCESS, type AgentSnapshot, type Capability, type Command, type Receipt, type ReceiptState } from '@aioffice3/protocol';
import { openReceipts } from './receipts.ts';
import type { Delivery } from './deliver.ts';
import { HttpError, isObject } from './http.ts';
import { clip, oneLine } from './redact.ts';
import type { Registry } from './registry.ts';

const ID_PATTERN = /^[A-Za-z0-9_-]{6,80}$/;
const TEXT_MAX = 20_000;
/** Ciclo simulado dos agentes de demonstração: estado e quanto tempo depois do aceite. */
const DEMO_STEPS: [ReceiptState, number][] = [['queued', 600], ['delivered', 1500], ['applied', 3000]];
const DEMO_NOTE = 'Simulação: este é um agente de demonstração. Nenhuma sessão real recebeu a instrução.';

const NO_ROUTE = 'A central ainda não tem um caminho seguro para entregar instruções a este agente.';
const PROVIDER_WORDS: Record<string, string> = { 'claude-code': 'Claude Code', codex: 'Codex' };

export interface Commands {
  /** Valida e registra. Erro de formato vira HttpError 400; recusa por regra vira recibo `rejected`. */
  submit(body: unknown, now: number): Receipt;
  get(id: string, now: number): Receipt | undefined;
  /** Avança os ciclos simulados. */
  advance(now: number): void;
  close(): void;
}

function parse(body: unknown): Command {
  if (!isObject(body)) throw new HttpError(400, 'O comando veio em formato inesperado.');
  const { id, type, agentId, mode, text, refSeq, bind, access } = body;
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new HttpError(400, 'O comando precisa de um identificador válido.');
  if (typeof type !== 'string' || !(COMMAND_TYPES as readonly string[]).includes(type)) throw new HttpError(400, 'A central não conhece este tipo de comando.');
  if (typeof agentId !== 'string' || !agentId || agentId.length > 120) throw new HttpError(400, 'O comando não diz para qual agente é.');
  if (mode !== undefined && mode !== 'now' && mode !== 'next_turn') throw new HttpError(400, 'O comando pede um momento de entrega que a central não conhece.');
  if (text !== undefined && (typeof text !== 'string' || text.length > TEXT_MAX)) throw new HttpError(400, 'O texto da instrução é longo demais.');
  if (refSeq !== undefined && !(typeof refSeq === 'number' && Number.isInteger(refSeq) && refSeq >= 0)) throw new HttpError(400, 'A etapa citada no comando não é válida.');
  const command: Command = { id, type: type as Command['type'], agentId };
  if (mode !== undefined) command.mode = mode;
  if (typeof text === 'string') command.text = text;
  if (typeof refSeq === 'number') command.refSeq = refSeq;
  if (access !== undefined) {
    if (typeof access !== 'string' || !(INSTRUCTION_ACCESS as readonly string[]).includes(access)) throw new HttpError(400, 'O comando pede um nível de acesso que a central não conhece.');
    command.access = access as Command['access'];
  }
  if (type === 'instruction.send' && !command.text?.trim()) throw new HttpError(400, 'A instrução está vazia.');
  if (type === 'approval.decide') {
    if (!isObject(bind) || typeof bind.requestId !== 'string' || typeof bind.actionHash !== 'string' || (bind.decision !== 'approve' && bind.decision !== 'deny')) {
      throw new HttpError(400, 'A decisão precisa dizer exatamente qual pedido ela responde.');
    }
    if (!bind.requestId || bind.requestId.length > 120 || !bind.actionHash || bind.actionHash.length > 120) throw new HttpError(400, 'A decisão precisa dizer exatamente qual pedido ela responde.');
    command.bind = { requestId: bind.requestId, actionHash: bind.actionHash, decision: bind.decision };
  }
  return command;
}

/** Qual capacidade do adaptador este comando exige, dado o estado do agente. */
function needed(command: Command, agent: AgentSnapshot): Capability {
  const busy = agent.status === 'working' || agent.status === 'shell';
  switch (command.type) {
    case 'instruction.send':
      return command.mode === 'next_turn' ? 'queue_next_turn' : busy ? 'steer_mid_turn' : 'send_when_idle';
    case 'task.redirect':
      return 'steer_mid_turn';
    case 'session.interrupt':
      return 'interrupt';
    case 'approval.decide':
      return 'decide';
  }
}

function refusal(command: Command, agent: AgentSnapshot | undefined): string | undefined {
  if (!agent) return 'Este agente não está mais na lista da central.';
  if (agent.status === 'offline') return 'Este agente está desligado.';
  if (agent.provider === 'codex' && command.type === 'instruction.send' && (command.access ?? 'talk') !== 'talk') {
    return 'No beta, o Codex só aceita conversa. Selecione “Só conversar” para enviar sem edição.';
  }
  const need = needed(command, agent);
  if (agent.capabilities.includes(need)) return undefined;
  const only = agent.capabilities.every((c) => c === 'observe');
  if (only) return `Este agente só pode ser observado. A ligação com o ${PROVIDER_WORDS[agent.provider] ?? agent.provider} ainda não entrega instruções.`;
  if (need === 'steer_mid_turn') return 'Este agente não aceita orientação no meio do trabalho. Dá para deixar a instrução para o próximo turno.';
  if (need === 'send_when_idle') return 'Este agente não aceita instrução enquanto está parado.';
  if (need === 'interrupt') return 'Este agente não aceita ser interrompido por aqui.';
  if (need === 'decide') return 'Este agente não aceita aprovação por aqui.';
  return 'Este agente não aceita este tipo de pedido.';
}

interface Entry {
  receipt: Receipt;
  /** Só em simulação: quando o comando foi aceito e em que passo do ciclo está. */
  demo?: { agentId: string; acceptedAt: number; step: number };
}

export function createCommands(registry: Registry, delivery?: Delivery, file?: string): Commands {
  let saved: ReturnType<typeof openReceipts> | undefined;
  let closed = false;
  // Abrir apenas quando a central já estiver escutando. Outra instância que falhou
  // ao ocupar a porta não pode invalidar pedidos da primeira.
  const restore = (now: number): void => {
    if (closed || !file || saved) return;
    try {
      saved = openReceipts(file, registry, now);
    } catch {
      // A consulta aos agentes continua disponível, mas nenhuma ordem real deve sair sem reserva.
      throw new HttpError(503, 'Não consegui abrir os recibos. Confira a pasta de dados da central.');
    }
  };
  const entries = new Map<string, Entry>();
  const pending = new Set<Entry>();

  const move = (entry: Entry, state: ReceiptState, at: number, reason?: string, continuedAs?: string): void => {
    // Uma vez sabido quem recebeu de fato, o recibo guarda isso até o fim.
    const target = continuedAs ?? entry.receipt.continuedAs;
    const receipt: Receipt = { commandId: entry.receipt.commandId, state, at, history: [...entry.receipt.history, { state, at }], ...(reason ? { reason } : {}), ...(target ? { continuedAs: target } : {}) };
    entry.receipt = receipt;
  };

  /** A instrução como o agente vai ler: com a etapa da conversa que o usuário comentou, quando há. */
  const worded = (command: Command): string => {
    const text = command.text ?? '';
    if (command.refSeq === undefined || command.refSeq < 1) return text;
    const step = registry.timeline(command.agentId, command.refSeq - 1, 1)?.events[0];
    const about = step && step.seq === command.refSeq ? oneLine(step.text ?? step.tool?.summary ?? step.file?.path ?? '') : '';
    return about ? `Sobre esta etapa da conversa: "${clip(about, 600)}"\n\n${text}` : text;
  };

  const advance = (now: number): void => {
    if (closed) return;
    restore(now);
    delivery?.advance(now);
    for (const entry of pending) {
      const demo = entry.demo;
      if (!demo) continue;
      for (;;) {
        const step = DEMO_STEPS[demo.step];
        if (!step || now - demo.acceptedAt < step[1]) break;
        const at = demo.acceptedAt + step[1];
        const final = demo.step === DEMO_STEPS.length - 1;
        move(entry, step[0], at, final ? DEMO_NOTE : undefined);
        registry.append(demo.agentId, { kind: 'command.receipt', at, receipt: entry.receipt });
        if (final) registry.append(demo.agentId, { kind: 'message.agent', at, text: 'Recebi a instrução. Sou um agente de demonstração, então nada foi executado de verdade.' });
        demo.step += 1;
      }
      if (demo.step >= DEMO_STEPS.length) {
        delete entry.demo;
        pending.delete(entry);
      }
    }
  };

  return {
    submit(body, now) {
      if (closed) throw new HttpError(503, 'A central está desligando. Nenhuma instrução foi enviada.');
      const command = parse(body);
      advance(now);
      const existing = entries.get(command.id)?.receipt ?? saved?.get(command.id);
      if (existing) return existing;
      const agent = registry.get(command.agentId);
      const reason = refusal(command, agent);
      if (reason || !agent) {
        const entry: Entry = { receipt: { commandId: command.id, state: 'rejected', at: now, reason: reason ?? 'Agente não encontrado.', history: [{ state: 'rejected', at: now }] } };
        entries.set(command.id, entry);
        if (agent) registry.append(agent.id, { kind: 'command.receipt', at: now, receipt: entry.receipt });
        return entry.receipt;
      }
      const entry: Entry = { receipt: { commandId: command.id, state: 'accepted', at: now, history: [{ state: 'accepted', at: now }] } };
      entries.set(command.id, entry);
      const log = (): void => registry.append(agent.id, { kind: 'command.receipt', at: entry.receipt.at, receipt: entry.receipt });
      if (agent.demo) {
        entry.demo = { agentId: agent.id, acceptedAt: now, step: 0 };
        pending.add(entry);
        if (command.text) registry.append(agent.id, { kind: 'message.user', at: now, text: command.text });
        log();
        return entry.receipt;
      }
      // Agente real: só segue quando o adaptador declara a entrega e ela está ligada. Nunca finge.
      const route = delivery && agent.delivery ? agent.delivery : undefined;
      if (delivery && route && command.type === 'instruction.send') {
        const access = command.access ?? 'talk';
        if (!route.access.includes(access)) {
          move(entry, 'rejected', now, 'Este agente não aceita esse nível de acesso.');
          log();
          return entry.receipt;
        }
        try {
          saved?.reserve(command.id, agent.id, now);
        } catch {
          move(entry, 'rejected', now, 'Não consegui registrar o recibo. A instrução não foi enviada.');
          log();
          return entry.receipt;
        }
        log();
        const taken = delivery.take({ ...command, access, text: worded(command) }, agent, now, (state, at, extra) => {
          move(entry, state, at, extra?.reason, extra?.continuedAs);
          saved?.update(entry.receipt);
          log();
        });
        if (!taken) {
          move(entry, 'rejected', now, NO_ROUTE);
          saved?.update(entry.receipt);
          log();
        }
        return entry.receipt;
      }
      if (delivery && route && command.type === 'approval.decide' && command.bind) {
        // A decisão só vale para o pedido e a ação exata que estavam na tela.
        const failure = delivery.decide(agent, command.bind);
        move(entry, failure ? 'failed' : 'applied', now, failure);
        log();
        return entry.receipt;
      }
      if (delivery && route && command.type === 'session.interrupt') {
        const failure = delivery.interrupt(agent);
        move(entry, failure ? 'failed' : 'applied', now, failure);
        log();
        return entry.receipt;
      }
      move(entry, 'rejected', now, NO_ROUTE);
      log();
      return entry.receipt;
    },

    get(id, now) {
      advance(now);
      return entries.get(id)?.receipt ?? saved?.get(id);
    },

    advance,
    close() {
      if (closed) return;
      closed = true;
      // Manter no disco o sinal das pendências para avisar na próxima abertura.
      saved?.close();
      saved = undefined;
      delivery?.stopAll();
    },
  };
}
