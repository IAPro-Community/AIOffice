/** Palavras simples para estados, provedores e recibos. Um lugar só, para a tela falar sempre igual. */
import type { AgentApproval, AgentSnapshot, AgentStatus, InstructionAccess, ReceiptState, TimelineKind } from '@aioffice3/protocol';

export const STATUS_WORDS: Record<AgentStatus, string> = {
  working: 'Trabalhando',
  waiting_user: 'Precisa de você',
  idle: 'Parado',
  shell: 'No terminal',
  done: 'Terminou',
  offline: 'Desligado',
};

/** Ordem na lista: quem precisa de você primeiro. */
export const STATUS_ORDER: Record<AgentStatus, number> = { waiting_user: 0, working: 1, shell: 2, idle: 3, done: 4, offline: 5 };

export const RECEIPT_WORDS: Record<ReceiptState, string> = {
  accepted: 'Recebida pela central',
  queued: 'Na fila',
  delivered: 'Entregue ao agente',
  applied: 'Concluída',
  unconfirmed: 'Entregue, mas o agente não confirmou',
  failed: 'Falhou',
  expired: 'Venceu sem ser entregue',
  cancelled: 'Cancelada',
  rejected: 'Recusada',
};

const PROVIDERS: Record<string, string> = {
  'claude-code': 'Claude Code',
  codex: 'Codex',
  omp: 'OMP',
  antigravity: 'Antigravity',
  opencode: 'OpenCode',
  openbot: 'OpenBot',
  muse: 'Muse',
  hermes: 'Hermes',
  demo: 'Demonstração',
};

/** Id do agente pai, quando a central informa que esta sessão é um subagente. */
export const parentIdOf = (agent: AgentSnapshot): string | undefined => {
  const raw = (agent as AgentSnapshot & { parentId?: unknown }).parentId;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
};

export const providerName = (provider: string): string => PROVIDERS[provider] ?? provider;

export const isBusy = (agent: AgentSnapshot): boolean => agent.status === 'working' || agent.status === 'shell';

export function since(epochMs: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - epochMs) / 1000));
  if (s < 60) return 'agora há pouco';
  const m = Math.round(s / 60);
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'há 1 dia' : `há ${d} dias`;
}

export function clock(epochMs: number): string {
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface SendOption {
  mode: 'now' | 'next_turn';
  label: string;
}

/** O que dá para pedir a este agente agora, só com o que o adaptador declara. */
export function sendOptions(agent: AgentSnapshot): SendOption[] {
  const caps = agent.capabilities;
  const busy = isBusy(agent);
  const out: SendOption[] = [];
  if (agent.status === 'offline') return out;
  if (!busy && caps.includes('send_when_idle')) out.push({ mode: 'now', label: 'Enviar agora' });
  if (busy && caps.includes('steer_mid_turn')) out.push({ mode: 'now', label: 'Orientar agora, no meio do trabalho' });
  if (caps.includes('queue_next_turn')) out.push({ mode: 'next_turn', label: busy ? 'Deixar para o próximo turno' : 'Colocar na fila' });
  return out;
}

export interface AccessWords {
  /** Nome curto, para o seletor de uma linha. */
  short: string;
  label: string;
  hint: string;
  /** Como o envio aparece no recibo. Vazio no nível mais contido. */
  tag: string;
}

/** Os níveis de acesso de uma instrução, do jeito que a tela oferece. */
export const ACCESS_WORDS: Record<InstructionAccess, AccessWords> = {
  talk: { short: 'Só conversar', label: 'Só conversar', hint: 'O agente responde e pode ler os arquivos do projeto. Não altera nada.', tag: '' },
  edit: { short: 'Editar arquivos', label: 'Pode criar e editar arquivos', hint: 'Só dentro da pasta do projeto. Não roda comandos nem usa o terminal.', tag: 'pode editar arquivos' },
  run: {
    short: 'Rodar comandos', label: 'Pode rodar comandos, com a sua aprovação',
    hint: 'Cada ação que muda algo (comando, arquivo, qualquer coisa fora da pasta) para e espera o seu OK aqui. Só leitura dentro da pasta do projeto passa direto.',
    tag: 'pode rodar comandos, com a sua aprovação',
  },
};

/** O Codex só conversa (a central não oferece editar: ele rodaria comandos sem pedir). A leitura dele alcança mais longe. */
const CODEX_WORDS: Partial<Record<InstructionAccess, Partial<AccessWords>>> = {
  talk: { hint: 'O agente responde e pode ler arquivos, inclusive fora da pasta do projeto, com comandos de leitura numa área isolada. Não altera nada.' },
};

export function accessWords(level: InstructionAccess, provider?: string): AccessWords {
  const words = ACCESS_WORDS[level];
  const own = provider === 'codex' ? CODEX_WORDS[level] : undefined;
  return own ? { ...words, ...own } : words;
}

/** O pedido de aprovação, em frase simples. */
export function approvalTitle(approval: Pick<AgentApproval, 'kind'>): string {
  if (approval.kind === 'command') return 'O agente quer rodar este comando';
  if (approval.kind === 'file') return 'O agente quer alterar este arquivo';
  return 'O agente quer fazer isto';
}

/** Quanto falta para a central negar sozinha um pedido sem resposta. */
export function approvalDeadline(approval: Pick<AgentApproval, 'expiresAt'>, now = Date.now()): string {
  if (!approval.expiresAt) return 'Se ninguém responder, a ação é negada.';
  const min = Math.ceil((approval.expiresAt - now) / 60_000);
  if (min <= 0) return 'O prazo acabou: a central nega esta ação.';
  return `Sem resposta em ${min === 1 ? '1 minuto' : `${min} minutos`}, a ação é negada.`;
}

export const FEED_FILTERS = ['all', 'talk', 'tools'] as const;
export type FeedFilter = (typeof FEED_FILTERS)[number];
export const FEED_FILTER_WORDS: Record<FeedFilter, string> = { all: 'Tudo', talk: 'Conversa', tools: 'Ferramentas' };
const TALK_KINDS: readonly TimelineKind[] = ['message.user', 'message.agent', 'approval.requested', 'approval.resolved', 'command.receipt', 'error'];
const TOOL_KINDS: readonly TimelineKind[] = ['tool.call', 'tool.result', 'file.change', 'terminal', 'approval.requested', 'approval.resolved'];

/** Esta etapa aparece com este filtro? */
export const inFeedFilter = (kind: TimelineKind, filter: FeedFilter): boolean => filter === 'all' || (filter === 'talk' ? TALK_KINDS : TOOL_KINDS).includes(kind);

export interface QuickOrder {
  label: string;
  text: string;
  /** Nível de acesso que o pedido exige. Ausente: serve em qualquer nível. */
  needs?: InstructionAccess;
}

/** Pedidos prontos: preenchem a caixa de texto, e você ainda confere antes de enviar. */
const QUICK_ORDERS: QuickOrder[] = [
  { label: 'Resumir', text: 'Resuma em poucas linhas o que foi feito até aqui e o que ainda falta.' },
  { label: 'Próximo passo', text: 'Qual é o próximo passo? Explique o que pretende fazer antes de fazer.' },
  { label: 'Revisar', text: 'Revise o que foi feito até aqui e aponte problemas, riscos e casos que ficaram de fora. Não altere nada.' },
  { label: 'Rodar testes', text: 'Rode os testes do projeto e me diga o resultado. Se algo falhar, explique a causa antes de corrigir.', needs: 'run' },
];

/** Os pedidos prontos que fazem sentido para este agente. */
export function quickOrders(agent: AgentSnapshot): QuickOrder[] {
  const levels = agent.delivery?.access ?? [];
  return QUICK_ORDERS.filter((o) => !o.needs || levels.includes(o.needs));
}

/** Dá para interromper agora: há um turno aberto, trabalhando ou parado num pedido de aprovação. */
export const canInterrupt = (agent: AgentSnapshot): boolean => agent.capabilities.includes('interrupt') && (isBusy(agent) || !!agent.approval);

/** Para onde a instrução vai, em frase simples. Vazio: o agente não tem entrega real (demonstração). */
export function routeNote(agent: AgentSnapshot): string {
  if (!agent.delivery) return '';
  if (agent.delivery.via === 'copy') return 'Sua instrução vai para uma cópia desta conversa, aberta pela central. Ela sabe tudo o que foi feito até aqui, mas o agente original segue o trabalho dele e não vê o que você escrever.';
  if (agent.approval) return 'Esta conversa espera a sua decisão acima. O que você escrever agora fica na fila e só chega depois.';
  return 'Esta conversa foi aberta por você pela central. O que você escrever chega direto nela.';
}

/** O mesmo aviso em uma linha, para o rodapé da conversa. Vazio: o aviso inteiro já é curto. */
export function routeBrief(agent: AgentSnapshot): string {
  return agent.delivery?.via === 'copy' ? 'Vai para uma cópia desta conversa. O agente original não vê.' : '';
}

export interface DestinationBadge {
  label: string;
  tone: 'copy' | 'direct' | 'observe';
}

/** Selo curto e explícito de destino antes do envio (ou modo somente observação). */
export function destinationBadge(agent: AgentSnapshot): DestinationBadge | null {
  if (parentIdOf(agent)) return { label: 'Subagente · somente observação', tone: 'observe' };
  if (agent.delivery?.via === 'copy') return { label: 'Destino: cópia da conversa (original não vê)', tone: 'copy' };
  if (agent.delivery?.via === 'direct') return { label: 'Destino: conversa aberta pela central', tone: 'direct' };
  if (agent.demo) return null;
  const caps = agent.capabilities;
  const canSomething = caps.includes('send_when_idle') || caps.includes('steer_mid_turn') || caps.includes('queue_next_turn');
  if (!canSomething) return { label: `Somente observação (${providerName(agent.provider)})`, tone: 'observe' };
  return null;
}

/** Por que não há caixa de instrução, em frase simples. */
export function whyNoSend(agent: AgentSnapshot): string {
  if (agent.status === 'offline') return 'Este agente está desligado. Dá para ler o que ele fez, mas não para mandar instrução.';
  const caps = agent.capabilities;
  const canSomething = caps.includes('send_when_idle') || caps.includes('steer_mid_turn') || caps.includes('queue_next_turn');
  if (!canSomething) {
    if (parentIdOf(agent)) {
      return 'Este é um subagente em observação. O resultado dele volta para o agente que delegou; não recebe instruções diretas por aqui.';
    }
    return `Este agente só pode ser observado por aqui. A ligação com o ${providerName(agent.provider)} ainda não aceita instruções.`;
  }
  if (isBusy(agent)) return agent.continues ? 'Esta conversa está respondendo. Assim que ela terminar, dá para escrever de novo.' : 'Este agente só recebe instrução quando está parado, e agora ele está trabalhando.';
  return 'Este agente só recebe orientação enquanto trabalha, e agora ele está parado.';
}
