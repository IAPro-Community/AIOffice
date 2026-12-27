/**
 * Agentes, linha do tempo, comandos e recibos.
 *
 * Regras do contrato:
 * - A tela só mostra e pede. Quem decide se uma ação pode acontecer é a central.
 * - Segredos são ocultados na central, antes de gravar e antes de enviar.
 * - "Aceito" nunca é "concluído": todo comando tem recibo com estado.
 * - A tela só oferece o que o adaptador declara em `capabilities`.
 */

export const AGENT_STATUSES = ['working', 'waiting_user', 'idle', 'shell', 'done', 'offline'] as const;
export type AgentStatus = (typeof AGENT_STATUSES)[number];

export const CAPABILITIES = [
  /** Ver presença, atividade e conversa. */
  'observe',
  /** Enviar instrução que inicia um turno quando o agente está ocioso. */
  'send_when_idle',
  /** Enfileirar instrução para o próximo turno. */
  'queue_next_turn',
  /** Orientar no meio do turno. */
  'steer_mid_turn',
  /** Interromper o turno atual. */
  'interrupt',
  /** Aprovar ou recusar um pedido real do provedor. */
  'decide',
] as const;
export type Capability = (typeof CAPABILITIES)[number];

/**
 * Quanto o agente pode fazer ao cumprir uma instrução enviada pela tela.
 * `talk`: conversar e ler os arquivos da pasta do projeto. `edit`: também criar e editar arquivos
 * dentro dessa pasta. `run`: também rodar comandos no terminal, mas cada ação que muda algo espera
 * a decisão do usuário na tela (`AgentApproval`). Cada adaptador declara quais níveis oferece.
 */
export const INSTRUCTION_ACCESS = ['talk', 'edit', 'run'] as const;
export type InstructionAccess = (typeof INSTRUCTION_ACCESS)[number];

/** Uma ação que o agente quer fazer num turno aberto pela central e que espera a decisão do usuário. */
export interface AgentApproval {
  requestId: string;
  /** Resumo da ação exata. A decisão só vale se vier com este mesmo valor. */
  actionHash: string;
  kind: 'command' | 'file' | 'other';
  /** O comando, o arquivo ou a ferramenta, já sem segredos. */
  text: string;
  /** Para que serve, nas palavras do agente. Texto de agente é dado, nunca ordem. */
  note?: string;
  /** Em edição de arquivo: o trecho que entra (e o que sai), já sem segredos e possivelmente cortado. */
  preview?: string;
  /** Epoch em ms do pedido. */
  at: number;
  /** Epoch em ms em que a central nega a ação, se ninguém decidir até lá. */
  expiresAt?: number;
  /** A central ocultou algo no texto mostrado. */
  redacted?: boolean;
  /** O texto era longo e aparece cortado. */
  clipped?: boolean;
}

/** Como a central entrega instruções a um agente. */
export interface AgentDelivery {
  /**
   * `direct`: a própria conversa recebe a instrução.
   * `copy`: a central abre uma cópia da conversa (mesma memória, mesma pasta) e é a cópia que
   * responde. A sessão original não é tocada e não vê a instrução.
   */
  via: 'direct' | 'copy';
  /** Níveis que o usuário pode escolher a cada instrução. O primeiro é o padrão. */
  access: InstructionAccess[];
}

/** Tipo do trabalho de agora, para o desenho da cena. */
export type ActivityKind = 'think' | 'message' | 'read' | 'edit' | 'search' | 'shell' | 'delegate' | 'tool' | 'wait';
export type GitHubEventKind = 'pr_opened' | 'pr_merged' | 'push' | 'ci_failed' | 'ci_passed' | 'release';

export interface AgentKey {
  provider: string;
  account: string;
  agent: string;
  session: string;
}

export interface AgentSnapshot {
  /** Estável enquanto a sessão existir. Seguro para URL. */
  id: string;
  key: AgentKey;
  name: string;
  provider: string;
  projectId?: string;
  projectName?: string;
  status: AgentStatus;
  /** Epoch em ms. */
  statusSince: number;
  /** Frase curta do que faz agora (já sem segredos). */
  activity?: string;
  /** Preenchido em `waiting_user`: o que o agente espera de você. */
  waitingFor?: string;
  /** Ação parada à espera de aprovação. Responde-se com `approval.decide` (exige a capacidade `decide`). */
  approval?: AgentApproval;
  capabilities: Capability[];
  /** Como a central entrega instruções a este agente. Ausente: ela não entrega (só observação ou demonstração). */
  delivery?: AgentDelivery;
  /** Esta conversa foi aberta pela central como cópia de outro agente: o `id` dele. */
  continues?: string;
  /** Semente estável para montar a aparência do personagem. */
  appearanceSeed: number;
  /** Agente de demonstração, sem sessão real por trás. */
  demo?: boolean;
  /** Subagente: o `id` de quem delegou o trabalho. */
  parentId?: string;
  activityKind?: ActivityKind;
  /** Resultado do último comando de terminal. `seq` muda a cada resultado novo. */
  lastCommand?: { seq: number; at: number; ok: boolean; durationMs?: number };
  /** Último evento de GitHub, só enquanto é recente. */
  githubEvent?: { seq: number; at: number; kind: GitHubEventKind };
  /** Última posição da linha do tempo deste agente. */
  lastSeq: number;
}

export const TIMELINE_KINDS = [
  'message.user',
  'message.agent',
  'tool.call',
  'tool.result',
  'file.change',
  'terminal',
  'approval.requested',
  'approval.resolved',
  'command.receipt',
  'status',
  'error',
] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

/** Evento da linha do tempo de um agente. `seq` cresce por agente, sem buracos. */
export interface TimelineEvent {
  seq: number;
  /** Epoch em ms. */
  at: number;
  agentId: string;
  kind: TimelineKind;
  /** Texto já sem segredos. Texto de agente é dado, nunca ordem. */
  text?: string;
  tool?: { name: string; summary?: string; ok?: boolean; durationMs?: number };
  file?: { path: string; added?: number; removed?: number };
  receipt?: Receipt;
  status?: AgentStatus;
  /** A central ocultou algo neste evento. */
  redacted?: boolean;
}

export const COMMAND_TYPES = ['instruction.send', 'approval.decide', 'task.redirect', 'session.interrupt'] as const;
export type CommandType = (typeof COMMAND_TYPES)[number];

export interface Command {
  /** Gerado no aparelho. Repetir o mesmo id não repete a ação. */
  id: string;
  type: CommandType;
  agentId: string;
  /** Para `instruction.send`: quando aplicar. */
  mode?: 'next_turn' | 'now';
  text?: string;
  /** Para `instruction.send` a agente real: quanto ele pode fazer neste turno. Ausente: `talk`. */
  access?: InstructionAccess;
  /** Etapa da linha do tempo a que a orientação se refere. */
  refSeq?: number;
  /** Só em `approval.decide`: prende a decisão à ação exata. */
  bind?: { requestId: string; actionHash: string; decision: 'approve' | 'deny' };
}

export const RECEIPT_STATES = [
  'accepted',
  'queued',
  'delivered',
  'applied',
  /** Entregue, mas o adaptador não confirmou. Nunca é reenviado sozinho. */
  'unconfirmed',
  'failed',
  'expired',
  'cancelled',
  /** Recusado pela central: sem permissão ou sem capacidade no adaptador. */
  'rejected',
] as const;
export type ReceiptState = (typeof RECEIPT_STATES)[number];

export interface Receipt {
  commandId: string;
  state: ReceiptState;
  /** Epoch em ms da última mudança. */
  at: number;
  /** Motivo em linguagem simples, para falha, recusa ou expiração. */
  reason?: string;
  /**
   * `id` do agente que recebeu de fato a instrução, quando não é o do comando: a cópia da
   * conversa que a central abriu. A tela passa a mostrar essa conversa.
   */
  continuedAs?: string;
  history: { state: ReceiptState; at: number }[];
}

export const FINAL_RECEIPT_STATES: readonly ReceiptState[] = ['applied', 'unconfirmed', 'failed', 'expired', 'cancelled', 'rejected'];
