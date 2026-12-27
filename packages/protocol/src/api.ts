/**
 * API local da central (hub). Só escuta em 127.0.0.1.
 *
 * Três partes independentes:
 * 1. Escritórios: a central guarda o documento do editor como JSON, com revisão.
 *    Ela confere só o envelope (id, nome, tamanho); o conteúdo é do editor.
 *    Cada escritório gravado é um andar do prédio.
 * 2. Prédio: um documento só, com a ordem dos andares e as regras de quem fica onde.
 *    Também é guardado sem interpretar, com revisão.
 * 3. Agentes: lista, linha do tempo com leitura incremental e comandos com recibo.
 *    Toda lista de eventos aceita `after` (posição) e devolve só o que veio depois.
 * 4. Cotas: quanto do plano de cada IA já foi usado, lido de arquivos que as próprias
 *    ferramentas gravam neste computador. Sem credenciais e sem chamadas para fora.
 */
import type { AgentSnapshot, Command, Receipt, TimelineEvent } from './agents.ts';

export const HUB_DEFAULT_PORT = 4850;
export const OFFICE_DEV_PORT = 4851;

/** Ids de escritório: letras minúsculas, números, `_` e `-`. */
export const OFFICE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
/** Tamanho máximo do documento de um escritório (logos vão embutidos nele). */
export const OFFICE_MAX_BYTES = 16 * 1024 * 1024;
export const OFFICE_NAME_MAX = 80;
/** Tamanho máximo do documento do prédio (lista de andares, salas e regras; sem imagens). */
export const BUILDING_MAX_BYTES = 256 * 1024;
/** Tamanho máximo de um comando. */
export const COMMAND_MAX_BYTES = 64 * 1024;
export const TIMELINE_DEFAULT_LIMIT = 200;
export const TIMELINE_MAX_LIMIT = 500;

export const API = {
  /** GET -> HealthResponse */
  health: '/api/health',
  /** GET -> OfficesResponse */
  offices: '/api/offices',
  /**
   * GET -> OfficeRecord (404 se não existe)
   * PUT SaveOfficeRequest -> OfficeMeta (409 + ApiError.revision se `baseRevision` não bate)
   * DELETE -> { ok: true }
   */
  office: (id: string) => `/api/offices/${encodeURIComponent(id)}`,
  /** PUT { id } -> { id } (404 se não existe) */
  activeOffice: '/api/active-office',
  /**
   * GET -> BuildingRecord | null (200, revisão 0 para rascunho da 2.x, null se vazio)
   * PUT SaveBuildingRequest -> BuildingMeta (409 + ApiError.revision se `baseRevision` não bate)
   */
  building: '/api/building',
  /** GET -> AgentsResponse */
  agents: '/api/agents',
  /** GET ?after=<seq>&limit=<n> -> TimelineResponse */
  agentTimeline: (agentId: string) => `/api/agents/${encodeURIComponent(agentId)}/timeline`,
  /** POST Command -> Receipt (repetir o mesmo id devolve o mesmo recibo, sem repetir a ação) */
  commands: '/api/commands',
  /** GET -> Receipt (404 se não existe) */
  command: (id: string) => `/api/commands/${encodeURIComponent(id)}`,
  /** GET -> QuotasResponse */
  quotas: '/api/quotas',
} as const;

export interface HealthResponse {
  ok: true;
  name: 'aioffice-hub';
  version: string;
  /** Adaptadores ativos, ex.: ['claude-code', 'codex', 'demo']. */
  adapters: string[];
  /** Partes opcionais que esta central já tem. `building`: guarda o documento do prédio. `quotas`: lê as cotas das IAs. `talk`: entrega instruções a agentes reais. */
  features?: string[];
}

export interface OfficeMeta {
  id: string;
  name: string;
  /** Começa em 1 e sobe 1 a cada gravação. */
  revision: number;
  /** Epoch em ms. */
  updatedAt: number;
  bytes: number;
}

export interface OfficeRecord extends OfficeMeta {
  /** Documento do editor, devolvido como foi gravado. */
  doc: Record<string, unknown>;
}

export interface OfficesResponse {
  offices: OfficeMeta[];
  /** Escritório que abre ao entrar. O primeiro gravado vira o ativo. */
  activeId: string | null;
}

export interface SaveOfficeRequest {
  name: string;
  /** Revisão que a tela tinha em mãos. 0 = criar (409 se já existir). */
  baseRevision: number;
  doc: Record<string, unknown>;
}

export interface BuildingMeta {
  /** 0 para rascunho. A primeira gravação gera a revisão 1. */
  revision: number;
  /** Epoch em ms. */
  updatedAt: number;
}

export interface BuildingRecord extends BuildingMeta {
  /** Documento do prédio, devolvido como foi gravado. */
  doc: Record<string, unknown>;
}

export interface SaveBuildingRequest {
  /** Revisão que a tela tinha em mãos. 0 = criar (409 se já existir). */
  baseRevision: number;
  doc: Record<string, unknown>;
}

export interface AgentsResponse {
  agents: AgentSnapshot[];
  /** Muda quando qualquer agente muda; serve para a tela saber se precisa redesenhar. */
  version: number;
}

export interface TimelineResponse {
  events: TimelineEvent[];
  /** Posição para a próxima consulta. */
  next: number;
  /** Há mais eventos além do limite pedido. */
  more: boolean;
  /** A central não tem mais os eventos antes de `after`; a tela deve recomeçar do zero. */
  reset?: boolean;
}

/** Janelas de uso de um plano: sessão de 5 horas, semana, 30 dias, ciclo mensal e semana por modelo. */
export const QUOTA_WINDOW_KINDS = ['session', 'week', 'month', 'billing', 'week_opus', 'week_sonnet', 'week_fable'] as const;
export type QuotaWindowKind = (typeof QUOTA_WINDOW_KINDS)[number];

/**
 * Abaixo de quanto do plano sobrando (em %) a tela avisa. Um número só para a parede e para o
 * painel, para os dois nunca discordarem: até 25 sobrando é "atenção", até 10 é "crítico".
 */
export const QUOTA_LOW_LEFT = 25;
export const QUOTA_CRITICAL_LEFT = 10;

export interface QuotaWindow {
  kind: QuotaWindowKind;
  /** Quanto já foi usado, de 0 a 100. */
  usedPercent: number;
  /** Quando a janela reinicia (epoch em ms). */
  resetsAt?: number;
}

/** A cota de uma conta de IA, como foi lida pela última vez. Nunca traz e-mail nem identificador da conta. */
export interface QuotaAccount {
  /** Perfis de sessão que usam a assinatura. Cruzar com provider e key.account. */
  profiles?: string[];
  /** Estável para a mesma conta. Seguro para URL. */
  id: string;
  /** Mesmo valor de `AgentSnapshot.provider` dos agentes que gastam esta cota. */
  provider: string;
  /** "Claude", "Codex". Com mais de uma conta do mesmo provedor: "Claude 2". */
  label: string;
  /** Nome do plano, quando a ferramenta informa. */
  plan?: string;
  /** Consumo recente informado separadamente quando não há denominador do plano. */
  activity?: { input: number; output: number; sessions: number; lastAt: number };
  /** Só as janelas com número válido. Janela que já reiniciou depois da leitura sai da lista. */
  windows: QuotaWindow[];
  /**
   * - ok: leitura recente;
   * - stale: leitura antiga (a ferramenta não gravou números novos há mais de 30 min);
   * - unknown: existe a conta, mas nenhum número que ainda valha.
   */
  state: 'ok' | 'stale' | 'unknown';
  /** A conta está sem cota nem créditos para usar agora. */
  exhausted?: boolean;
  /** Quando a ferramenta gravou estes números (epoch em ms). Zero indica ausência de leitura. */
  readAt: number;
  /** Conta de demonstração, sem plano real por trás. */
  demo?: boolean;
}

export interface QuotasResponse {
  accounts: QuotaAccount[];
  /** Relógio da central (epoch em ms), para a tela contar o tempo até o reinício. */
  now: number;
}

export interface ApiError {
  error: string;
  /** Em 409 de escritório ou de prédio: a revisão que está gravada. */
  revision?: number;
}

export type { AgentSnapshot, Command, Receipt, TimelineEvent };
