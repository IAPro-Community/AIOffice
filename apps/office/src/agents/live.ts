/**
 * Sessão ao vivo: o que o agente escreve e faz agora, antes de entrar na linha do tempo.
 * A central guarda poucos quadros por agente e só de turnos que ela mesma abriu.
 * Aqui fica a parte sem tela: juntar as leituras e decidir o que mostrar.
 */

export type LiveKind = 'draft' | 'message.agent' | 'tool.call' | 'tool.result' | 'terminal' | 'status';

export interface LiveFrame {
  seq: number;
  commandId: string;
  kind: LiveKind;
  text: string;
  at: number;
}

export interface LiveResponse {
  events: LiveFrame[];
  next: number;
  reset: boolean;
}

export interface LiveTrail {
  /** Último número lido; vai no próximo pedido. */
  next: number;
  frames: LiveFrame[];
}

/** O que a tela desenha: a prévia do que está sendo escrito e os últimos passos. */
export interface LiveView {
  commandId: string;
  draft: string;
  steps: LiveFrame[];
}

/** Sem recibo aberto, um quadro mais velho que isto já é passado. */
export const LIVE_FRESH_MS = 45_000;
/** Aviso que a central publica quando o turno acaba. Se o texto mudar lá, vale só o prazo acima. */
const TURN_END = /^Turno (?:concluído|encerrado)\.$/;
const KEEP = 40;
const SHOWN_STEPS = 6;
const KINDS: readonly string[] = ['draft', 'message.agent', 'tool.call', 'tool.result', 'terminal', 'status'];

export const emptyTrail = (): LiveTrail => ({ next: 0, frames: [] });

function isFrame(value: unknown): value is LiveFrame {
  if (!value || typeof value !== 'object') return false;
  const f = value as Record<string, unknown>;
  return Number.isSafeInteger(f.seq) && typeof f.commandId === 'string' && typeof f.text === 'string' &&
    typeof f.at === 'number' && typeof f.kind === 'string' && KINDS.includes(f.kind);
}

/** Junta uma leitura da central ao que já havia. Resposta torta não muda nada. */
export function advanceTrail(trail: LiveTrail, res: unknown): LiveTrail {
  if (!res || typeof res !== 'object') return trail;
  const { events, next, reset } = res as Partial<LiveResponse>;
  if (!Array.isArray(events) || !Number.isSafeInteger(next)) return trail;
  let frames = reset ? [] : [...trail.frames];
  let last = frames.at(-1)?.seq ?? (reset ? 0 : trail.next);
  for (const frame of events) {
    if (!isFrame(frame) || frame.seq <= last) continue;
    // A prévia nova troca a anterior: é o mesmo texto crescendo.
    if (frames.at(-1)?.kind === 'draft') frames.pop();
    frames.push(frame);
    last = frame.seq;
  }
  if (frames.length > KEEP) frames = frames.slice(-KEEP);
  return { next: Math.max(next as number, last), frames };
}

/**
 * O que mostrar agora, ou `null` se não há nada ao vivo.
 * `open`: instruções desta tela ainda sem resposta final. `closed`: as que já terminaram.
 */
export function liveView(trail: LiveTrail, now: number, open: readonly string[], closed: readonly string[]): LiveView | null {
  const latest = trail.frames.at(-1);
  if (!latest) return null;
  const { commandId } = latest;
  if (closed.includes(commandId)) return null;
  if (latest.kind === 'status' && TURN_END.test(latest.text)) return null;
  if (!open.includes(commandId) && now - latest.at > LIVE_FRESH_MS) return null;
  const mine = trail.frames.filter((f) => f.commandId === commandId);
  const draft = latest.kind === 'draft' ? latest.text : '';
  const steps = mine.filter((f) => f.kind !== 'draft').slice(-SHOWN_STEPS);
  return draft || steps.length ? { commandId, draft, steps } : null;
}

/** Título de cada passo, em palavras de gente. */
export function liveStepTitle(kind: LiveKind, agentName: string): string {
  switch (kind) {
    case 'message.agent': return `${agentName} disse`;
    case 'tool.call': return 'Está usando';
    case 'tool.result': return 'Resultado';
    case 'terminal': return 'Terminal';
    case 'status': return 'Andamento';
    default: return 'Escrevendo';
  }
}
