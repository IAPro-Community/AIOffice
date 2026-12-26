/**
 * Entrega de instruções a agentes reais.
 *
 * Regras:
 * - A central nunca escreve numa sessão que não abriu. A primeira instrução a um agente abre uma
 *   cópia da conversa dele; as seguintes continuam nessa mesma cópia.
 * - Uma conversa atende um turno por vez. O resto espera na fila, na ordem de chegada.
 * - Enquanto o agente de origem trabalha, a cópia espera ele parar: ela nasce do que ele já terminou.
 * - Nada é reenviado sozinho. Falhou, o recibo diz o motivo e a decisão volta para o usuário.
 * - No nível `run`, a ação que o agente pede fica parada até o usuário decidir na tela. A decisão
 *   vem presa ao pedido e à ação exata; sem resposta no prazo, a ação é negada. Nada é aprovado
 *   sozinho, e desligar a central encerra o turno sem aprovar nada.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { AgentApproval, AgentSnapshot, Command, InstructionAccess, ReceiptState } from '@aioffice3/protocol';
import type { Journal } from './receipts.ts';
import type { NewEvent } from './agents/types.ts';
import { clip, oneLine, showsWhole } from './redact.ts';
import type { TalkAsk, TalkRun, Talker } from './talk.ts';

export interface Located {
  provider: string;
  sessionId: string;
  /** Pasta do projeto da conversa. Sem ela não há entrega. */
  cwd?: string;
}

export type Report = (state: ReceiptState, at: number, extra?: { reason?: string; continuedAs?: string }) => void;

export interface DeliveryOptions {
  live?: import('./live.ts').Live;
  talkers: Talker[];
  /** Arquivo onde a central guarda quais conversas ela abriu. Ausente: só na memória. */
  file?: string;
  /** Sessão e pasta de um agente da lista. */
  locate(agentId: string): Located | undefined;
  /** Estado atual de um agente da lista. */
  agent(agentId: string): AgentSnapshot | undefined;
  /** `id` de agente que uma sessão do provedor recebe na lista. */
  agentId(provider: string, sessionId: string): string;
  now?: () => number;
  /** Turnos ao mesmo tempo, somando todas as conversas. */
  maxRunning?: number;
  /** Quanto uma instrução espera na fila antes de vencer. */
  queueMs?: number;
  /** Quanto um pedido de aprovação espera a decisão antes de ser negado. */
  askMs?: number;
  /** Registra um evento da própria central na linha do tempo de um agente. */
  note?(agentId: string, event: NewEvent): void;
}

export interface Delivery {
  /** A central consegue entregar a sessões deste provedor. */
  ready(provider: string): boolean;
  /** Sessão de origem, quando esta sessão é uma cópia aberta pela central. */
  originOf(provider: string, sessionId: string): string | undefined;
  /** Há um turno da central rodando nesta sessão agora. */
  running(provider: string, sessionId: string): boolean;
  /** Níveis de acesso oferecidos para este provedor. Vazio: não entrega. */
  access(provider: string): InstructionAccess[];
  /** Ação parada à espera da decisão do usuário no turno aberto pela central nesta sessão. */
  asking(provider: string, sessionId: string): AgentApproval | undefined;
  /** Aplica a decisão do usuário a um pedido aberto. Devolve o motivo quando não vale. */
  decide(agent: AgentSnapshot, bind: { requestId: string; actionHash: string; decision: 'approve' | 'deny' }): string | undefined;
  /** Assume a instrução. `false`: não há como entregar a este agente. */
  take(command: Command, agent: AgentSnapshot, now: number, report: Report, recoveredAt?: number, immediateOnly?: boolean): boolean;
  journal(store: Journal | undefined): void;
  matches(agent: string, destination: string): boolean;
  /** Interrompe o turno aberto pela central. Devolve o motivo quando não há o que interromper. */
  interrupt(agent: AgentSnapshot): string | undefined;
  /** Vence o que esperou demais e inicia o que já pode. */
  advance(now: number): void;
  hasQueue(): boolean;
  /** Encerra todos os turnos em andamento (a central está desligando). */
  stopAll(): void;
}

export const QUEUE_MS = 60 * 60_000;
export const ASK_MS = 15 * 60_000;
const LINKS_KEEP = 300;
const SESSION = /^[A-Za-z0-9][A-Za-z0-9-]{7,63}$/;
const COPY_NOTE = 'Quem responde é uma cópia desta conversa, aberta pela central. O agente original não vê a instrução.';

interface Job {
  command: Command;
  agentId: string;
  cwd: string;
  access: InstructionAccess;
  report: Report;
  at: number;
  queued: boolean;
}

/** Um pedido de aprovação aberto. */
interface Ask {
  ask: TalkAsk;
  hash: string;
  at: number;
  timer?: ReturnType<typeof setTimeout>;
}

interface Running {
  job: Job;
  run: TalkRun;
  /** Na ordem em que chegaram. A tela mostra um por vez. */
  asks: Ask[];
  /** `id` do agente que responde neste turno, quando já se sabe. */
  agentId?: string;
}

interface Conversation {
  provider: string;
  /** Sessão de origem. */
  root: string;
  queue: Job[];
  running?: Running;
}

interface Link {
  provider: string;
  origin: string;
  copy: string;
  at: number;
}

const busy = (agent: AgentSnapshot | undefined): boolean => agent?.status === 'working' || agent?.status === 'shell';

export function createDelivery(options: DeliveryOptions): Delivery {
  const clock = options.now ?? Date.now;
  const maxRunning = options.maxRunning ?? 2;
  const queueMs = options.queueMs ?? QUEUE_MS;
  const askMs = options.askMs ?? ASK_MS;
  const key = (provider: string, sessionId: string): string => `${provider}:${sessionId}`;
  /** origem -> cópia */
  const links = new Map<string, Link>();
  /** cópia -> origem */
  const origins = new Map<string, string>();
  const conversations = new Map<string, Conversation>();

  const link = (entry: Link): void => {
    const old = links.get(key(entry.provider, entry.origin));
    if (old) origins.delete(key(old.provider, old.copy));
    links.set(key(entry.provider, entry.origin), entry);
    origins.set(key(entry.provider, entry.copy), entry.origin);
  };
  const unlink = (provider: string, origin: string): void => {
    const entry = links.get(key(provider, origin));
    if (!entry) return;
    links.delete(key(provider, origin));
    origins.delete(key(provider, entry.copy));
  };

  if (options.file) {
    try {
      const raw = JSON.parse(readFileSync(options.file, 'utf8')) as { links?: unknown };
      for (const item of Array.isArray(raw.links) ? raw.links : []) {
        const { provider, origin, copy, at } = (item ?? {}) as Record<string, unknown>;
        if (typeof provider === 'string' && typeof origin === 'string' && typeof copy === 'string' && SESSION.test(origin) && SESSION.test(copy) && origin !== copy && typeof at === 'number') link({ provider, origin, copy, at });
      }
    } catch {
      // Sem arquivo, ou ilegível: começa sem conversas abertas. O arquivo só é regravado numa conversa nova.
    }
  }

  const save = (): void => {
    if (!options.file) return;
    const list = [...links.values()].sort((a, b) => b.at - a.at).slice(0, LINKS_KEEP);
    try {
      mkdirSync(dirname(options.file), { recursive: true });
      const temp = `${options.file}.${process.pid}.tmp`;
      writeFileSync(temp, JSON.stringify({ version: 1, links: list }, null, 2));
      renameSync(temp, options.file);
    } catch (err) {
      console.error('[hub] não consegui gravar a lista de conversas abertas:', err instanceof Error ? err.message : err);
    }
  };

  let journal: Journal | undefined;
  const destinationOf = (id: string) => {
    const at = options.locate(id);
    if (!at?.cwd) return;
    const root = origins.get(key(at.provider, at.sessionId)) ?? at.sessionId;
    const copy = links.get(key(at.provider, root))?.copy;
    return JSON.stringify([at.provider, at.sessionId, root, copy, at.cwd]);
  };

  const talkerOf = (provider: string): Talker | undefined => options.talkers.find((t) => t.provider === provider && t.available());
  const accessFor = (provider: string): InstructionAccess[] => {
    const levels = talkerOf(provider)?.access ?? [];
    return provider === 'codex' ? levels.filter(level => level === 'talk') : [...levels];
  };
  const runningCount = (): number => [...conversations.values()].filter((c) => c.running).length;

  /** Encerra um pedido: responde ao provedor e conta na linha do tempo o que foi decidido. */
  const settle = (running: Running, entry: Ask, allow: boolean, by: 'user' | 'timeout' | 'withdrawn' | 'path'): string | undefined => {
    const at = running.asks.indexOf(entry);
    if (at < 0) return;
    running.asks.splice(at, 1);
    clearTimeout(entry.timer);
    try {
      if (journal && !journal.resolve(entry.hash, by === 'user' ? (allow ? 'approved' : 'denied') : by)) throw new Error();
    } catch {
      entry.ask.answer(false, 'Falha ao registrar a decisão. A ação foi negada.');
      return 'Não consegui registrar a decisão. A ação foi negada.';
    }
    const what = clip(oneLine(entry.ask.text), 300);
    if (by === 'path') {
      entry.ask.answer(false, 'O caminho do arquivo deixou de ser seguro. A ação foi negada.');
      if (running.agentId) options.note?.(running.agentId, { kind: 'approval.resolved', at: clock(), text: 'A central negou o acesso ao arquivo porque o caminho mudou.' });
      return;
    }
    if (by === 'withdrawn') {
      if (running.agentId) options.note?.(running.agentId, { kind: 'approval.resolved', at: clock(), text: `O agente desistiu deste pedido: ${what}` });
      return;
    }
    entry.ask.answer(allow, by === 'timeout' ? 'Ninguém respondeu a este pedido na tela do AiOffice dentro do prazo, então ele foi negado. Não tente outro caminho para o mesmo efeito.' : undefined);
    const said = by === 'timeout' ? `Ninguém respondeu em ${Math.round(askMs / 60_000)} minutos, então a central negou` : allow ? 'Você aprovou' : 'Você recusou';
    if (running.agentId) options.note?.(running.agentId, { kind: 'approval.resolved', at: clock(), text: `${said}: ${what}` });
  };

  const start = (conversation: Conversation, job: Job, talker: Talker): void => {
    const { provider, root } = conversation;
    const copy = links.get(key(provider, root))?.copy;
    let target: string | undefined;
    const current = (): Running | undefined => (conversation.running?.job === job ? conversation.running : undefined);
    const output: import('./live.ts').Output = (kind, text) => {
      const channels = new Set([job.agentId, current()?.agentId]);
      for (const id of channels) if (id) options.live?.publish(id, job.command.id, clock(), kind, text);
    };
    const run = talker.start({ sessionId: copy ?? root, cwd: job.cwd, copy: !copy, access: job.access, text: job.command.text ?? '' }, {
      output,
      started(sessionId) {
        if (target || sessionId === root || !SESSION.test(sessionId)) return;
        target = sessionId;
        const at = clock();
        // Conversa nova (a cópia), ou o provedor trocou o identificador ao continuar: a central passa a seguir a nova.
        if (sessionId !== copy) {
          link({ provider, origin: root, copy: sessionId, at });
          save();
        }
        const agentId = options.agentId(provider, sessionId);
        const running = current();
        if (running) running.agentId = agentId;
        job.report('delivered', at, agentId !== job.agentId ? { continuedAs: agentId, reason: COPY_NOTE } : undefined);
      },
      asked(ask) {
        const running = current();
        // Sem saber quem responde, não há tela onde mostrar o pedido.
        if (!running || !running.agentId || job.access !== 'run') return ask.answer(false, 'Este envio não permite esta ação.');
        // Mesmo se o programa reutilizar o id e o texto, uma decisão antiga nunca vale para um novo pedido.
        const entry: Ask = { ask, hash: createHash('sha256').update(randomUUID()).update(ask.raw).digest('hex').slice(0, 32), at: clock() };
        try {
          journal?.approval(entry.hash, running.agentId, ask.kind, entry.at, entry.at + askMs, ask.text);
        } catch {
          return ask.answer(false, 'Não consegui registrar o pedido de aprovação.');
        }
        entry.timer = setTimeout(() => settle(running, entry, false, 'timeout'), askMs);
        entry.timer.unref?.();
        running.asks.push(entry);
        const label = ask.kind === 'command' ? 'rodar o comando' : ask.kind === 'file' ? 'alterar o arquivo' : 'usar';
        options.note?.(running.agentId, { kind: 'approval.requested', at: entry.at, text: `Pede a sua aprovação para ${label}: ${clip(oneLine(ask.text), 300)}` });
      },
      withdrew(id) {
        const running = current();
        const entry = running?.asks.find((a) => a.ask.id === id);
        if (running && entry) settle(running, entry, false, 'withdrawn');
      },
      finished(outcome) {
        const ended = current();
        if (ended) output('status', outcome.ok ? 'Turno concluído.' : 'Turno encerrado.');
        // O turno acabou: o que ainda esperava decisão não tem mais a quem responder.
        if (ended) for (const entry of [...ended.asks]) settle(ended, entry, false, 'withdrawn');
        if (ended) delete conversation.running;
        const at = clock();
        // A cópia sumiu do provedor: a próxima instrução abre outra.
        if (outcome.missing && copy) {
          unlink(provider, root);
          save();
        }
        if (outcome.missing || (!target && (!copy || outcome.ok))) {
          for (const pending of conversation.queue.splice(0)) {
            pending.report('cancelled', at, { reason: 'A conversa de destino não foi confirmada. Confira a conversa antes de enviar novamente.' });
          }
        }
        if (outcome.ok && !target) {
          job.report('unconfirmed', at, { reason: 'O programa terminou sem identificar a conversa que respondeu. Confira o histórico antes de repetir.' });
        } else if (outcome.ok) {
          const limit = job.access === 'edit' ? 'criar e editar arquivos da pasta do projeto' : 'conversar e ler arquivos';
          const left = outcome.denied === 1 ? '1 ação ficou' : `${outcome.denied} ações ficaram`;
          const why = job.access === 'run' ? `${left} de fora: não ${outcome.denied === 1 ? 'foi aprovada' : 'foram aprovadas'}.` : `${left} de fora: este envio só permitia ${limit}.`;
          job.report('applied', at, outcome.denied ? { reason: `O agente respondeu, mas ${why}` } : undefined);
        } else if (outcome.stopped) job.report('cancelled', at, { reason: outcome.reason ?? 'O turno foi encerrado.' });
        else job.report('failed', at, { reason: outcome.missing && copy ? 'A conversa aberta antes não existe mais. Envie de novo para abrir outra.' : outcome.reason ?? 'O agente não respondeu.' });
        if (!conversation.queue.length && !conversation.running) conversations.delete(key(provider, root));
        pump(at);
      },
    });
    // `finished` nunca chega antes desta linha: o provedor só avisa depois.
    conversation.running = { job, run, asks: [] };
  };

  function pump(now: number): void {
    // Também vale ao terminar outro turno, mesmo sem ninguém consultando a tela.
    for (const [id, conversation] of conversations) {
      const { queue, provider, root } = conversation;
      while (queue[0] && now - queue[0].at >= queueMs) {
        queue.shift()!.report('expired', now, { reason: 'A instrução esperou demais na fila e não foi entregue.' });
      }
      if (conversation.running) continue;
      if (!queue.length) {
        conversations.delete(id);
        continue;
      }
      if (runningCount() >= maxRunning) continue;
      const talker = talkerOf(provider);
      if (!talker) {
        for (const job of queue.splice(0)) job.report('failed', now, { reason: 'O programa do agente não está mais disponível neste computador.' });
        conversations.delete(id);
        continue;
      }
      const copy = links.get(id)?.copy;
      const agentId = options.agentId(provider, copy ?? root);
      const agent = options.agent(agentId);
      if (!copy && busy(agent)) continue;
      const destination = options.locate(agentId);
      while (queue.length) {
        const job = queue.shift()!;
        // A cópia pode ainda não ter aparecido na lista. A origem, antes da cópia, precisa estar visível.
        if (job.queued && ((!copy && (!agent || !destination)) || agent?.status === 'offline' ||
          (agent && !agent.delivery?.access.includes(job.access)) ||
          (destination && (destination.provider !== provider || destination.sessionId !== (copy ?? root) || destination.cwd !== job.cwd)))) {
          job.report('cancelled', now, { reason: 'Não consegui confirmar a mesma conversa, pasta e permissão. Confira o agente antes de enviar novamente.' });
          continue;
        }
        if (job.queued && journal) {
          try {
            if (!journal.claim(job.command.id)) throw new Error();
          } catch {
            job.report('failed', now, { reason: 'Não consegui retirar a instrução da fila em disco.' });
            continue;
          }
          job.report('accepted', now);
        }
        start(conversation, job, talker);
        break;
      }
      if (!conversation.running && !queue.length) conversations.delete(id);
    }
  }

  return {
    journal(store) { journal = store; },
    matches(agent, destination) {
      if (destinationOf(agent) !== destination) return false;
      const at = options.locate(agent);
      if (!at) return false;
      const copy = links.get(key(at.provider, at.sessionId))?.copy;
      if (!copy) return true;
      const to = options.locate(options.agentId(at.provider, copy));
      return to?.sessionId === copy && to.provider === at.provider && to.cwd === at.cwd;
    },
    ready: (provider) => !!talkerOf(provider),

    originOf: (provider, sessionId) => origins.get(key(provider, sessionId)),

    running(provider, sessionId) {
      const root = origins.get(key(provider, sessionId));
      return root !== undefined && !!conversations.get(key(provider, root))?.running;
    },

    access: accessFor,

    asking(provider, sessionId) {
      const root = origins.get(key(provider, sessionId));
      const entry = root === undefined ? undefined : conversations.get(key(provider, root))?.running?.asks[0];
      if (!entry) return undefined;
      const { ask } = entry;
      return { requestId: ask.id, actionHash: entry.hash, kind: ask.kind, text: ask.text, ...(ask.note ? { note: ask.note } : {}), ...(ask.preview ? { preview: ask.preview } : {}), at: entry.at, expiresAt: entry.at + askMs };
    },

    decide(agent, bind) {
      const at = options.locate(agent.id);
      const root = at && origins.get(key(at.provider, at.sessionId));
      const running = at && root ? conversations.get(key(at.provider, root))?.running : undefined;
      const entry = running?.asks.find((a) => a.ask.id === bind.requestId);
      if (!running || !entry) return 'Este pedido não está mais aberto.';
      if (entry.hash !== bind.actionHash) return 'A ação não é a mesma que apareceu na tela. Confira o pedido de novo antes de decidir.';
      // O prazo vale pela hora, não só pelo temporizador: com o computador suspenso, o temporizador atrasa.
      if (clock() >= entry.at + askMs) {
        settle(running, entry, false, 'timeout');
        return 'O prazo deste pedido acabou, então ele foi negado. Nada foi aprovado.';
      }
      if (bind.decision === 'approve' && entry.ask.checkPath && !entry.ask.checkPath()) {
        settle(running, entry, false, 'path');
        return 'O caminho mudou. A central negou o acesso ao arquivo.';
      }
      // Aprovar só o que apareceu inteiro. Recusar continua valendo.
      if (bind.decision === 'approve' && !showsWhole(entry.ask.text, entry.ask.preview)) {
        return 'Este pedido não aparece inteiro na tela: uma parte foi cortada ou ocultada. Por isso não dá para aprovar. Recuse e peça ao agente uma ação menor.';
      }
      return settle(running, entry, bind.decision === 'approve', 'user');
    },

    take(command, agent, now, report, recoveredAt, immediateOnly) {
      const at = options.locate(agent.id);
      const access = command.access ?? 'talk';
      if (!at?.cwd || !SESSION.test(at.sessionId) || !accessFor(at.provider).includes(access)) return false;
      const origin = origins.get(key(at.provider, at.sessionId));
      // O painel ainda pode estar mostrando uma cópia que acabou de perder o vínculo.
      if (!origin && (agent.delivery?.via === 'direct' || agent.continues)) return false;
      const root = origin ?? at.sessionId;
      const id = key(at.provider, root);
      let conversation = conversations.get(id);
      if (!conversation) {
        conversation = { provider: at.provider, root, queue: [] };
        conversations.set(id, conversation);
      }
      const job: Job = { command, agentId: agent.id, cwd: at.cwd, access, report, at: recoveredAt ?? now, queued: recoveredAt !== undefined };
      conversation.queue.push(job);
      pump(now);
      if (conversation.queue.includes(job)) {
        if (immediateOnly) {
          conversation.queue.splice(conversation.queue.indexOf(job), 1);
          report('rejected', now, { reason: 'A entrega remota exige uma vaga imediata.' });
          return true;
        }
        if (journal && !job.queued) {
          try {
            const destination = destinationOf(agent.id);
            if (!destination) throw new Error();
            journal.enqueue({ command, destination, at: now, expiresAt: now + queueMs });
          } catch {
            conversation.queue.splice(conversation.queue.indexOf(job), 1);
            report('failed', now, { reason: 'Não consegui gravar a fila. A instrução não será entregue.' });
            return true;
          }
        }
        job.queued = true;
        report('queued', now);
      }
      return true;
    },

    interrupt(agent) {
      const at = options.locate(agent.id);
      const root = at && origins.get(key(at.provider, at.sessionId));
      const running = at && root ? conversations.get(key(at.provider, root))?.running : undefined;
      if (!running) return 'Não há um turno aberto pela central nesta conversa.';
      running.run.stop();
      return undefined;
    },

    advance: pump,

    hasQueue: () => [...conversations.values()].some(c => c.queue.length > 0),

    stopAll() {
      // O encerramento de um turno pode liberar uma vaga de forma síncrona.
      // Esvazia todas as filas antes de interromper o primeiro processo.
      for (const conversation of conversations.values()) {
        for (const job of conversation.queue.splice(0)) job.report('cancelled', clock(), { reason: 'A central foi desligada.' });
      }
      for (const { running } of conversations.values()) {
        if (!running) continue;
        for (const entry of running.asks.splice(0)) {
          clearTimeout(entry.timer);
          entry.ask.answer(false, 'A central foi desligada. Este pedido perdeu a validade.');
        }
        running.run.stop();
      }
    },
  };
}
