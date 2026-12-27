/**
 * Contrato de um adaptador de agentes. Cada adaptador olha uma fonte (sessões do Claude Code,
 * do Codex, o elenco de demonstração) e conta o que viu. Ele nunca escreve na fonte.
 */
import type { GitHubEvent } from './github.ts';
import type { AgentApproval, AgentDelivery, AgentKey, AgentStatus, Capability, InstructionAccess, TimelineEvent } from '@aioffice3/protocol';

/** Evento novo, ainda sem posição. A central numera, oculta segredos e guarda. */
export type NewEvent = Omit<TimelineEvent, 'seq' | 'agentId' | 'redacted'> & {
  /** Interno. O registro publica só a categoria, sem repo, URL, branch ou argumentos. */
  github?: GitHubEvent;
};

export type Emit = (agentId: string, event: NewEvent) => void;

/** O que um adaptador sabe de um agente neste momento. */
export interface SourceAgent {
  usage?: import('../history/usage.ts').Usage;
  id: string;
  key: AgentKey;
  name: string;
  provider: string;
  projectId?: string;
  /** Só para conciliar identidades da 2.x, nunca saem no retrato público. */
  aliasId?: string;
  roomId?: string;
  legacySession?: string;
  /** Interno. A semente anterior só vale para uma identidade reconhecida na 2.x. */
  legacySeed?: number;
  legacyAccount?: string;
  appearanceSeed?: number;
  projectName?: string;
  status: AgentStatus;
  activity?: string;
  waitingFor?: string;
  /** Ação de um turno aberto pela central, parada à espera da decisão do usuário. */
  approval?: AgentApproval;
  capabilities: Capability[];
  /** Como a central entrega instruções a este agente. Ausente: não entrega. */
  delivery?: AgentDelivery;
  /** `id` do agente de origem, quando esta conversa é uma cópia aberta pela central. */
  continues?: string;
  /** Sessão que delegou o trabalho. Um subagente nunca é uma cópia para envio. */
  parentId?: string;
  demo?: boolean;
  /** Último sinal de vida, em epoch ms. Ordena quem aparece quando há agentes demais. */
  activeAt: number;
}

export interface Adapter {
  readonly name: string;
  /** A fonte existe nesta máquina? */
  available(): boolean;
  /** Lê o que mudou desde a última vez e devolve os agentes atuais. */
  poll(now: number, emit: Emit): SourceAgent[];
  /** Sessão e pasta de um agente da última leitura. Fica só na central: a pasta nunca vai para a tela. */
  locate?(agentId: string): { sessionId: string; cwd?: string } | undefined;
}

/** O que um adaptador pergunta à entrega de instruções para declarar o que cada sessão aceita. */
export interface TalkLink {
  /** A central consegue entregar instruções a sessões deste provedor. */
  ready(provider: string): boolean;
  /** Sessão de origem, quando esta sessão é uma cópia aberta pela central. */
  originOf(provider: string, sessionId: string): string | undefined;
  /** Há um turno da central rodando nesta sessão agora. */
  running(provider: string, sessionId: string): boolean;
  /** Níveis de acesso que a central oferece para este provedor. Vazio: não entrega. */
  access(provider: string): InstructionAccess[];
  /** Ação parada à espera da decisão do usuário no turno aberto pela central nesta sessão. */
  asking(provider: string, sessionId: string): AgentApproval | undefined;
}

/** FNV-1a de 32 bits: semente estável para a aparência e para espalhar agentes. */
export function hash32(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
