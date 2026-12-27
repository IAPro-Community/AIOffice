/**
 * Costuras entre as três partes da tela. Cada parte tem um dono e só conversa por aqui.
 *
 *   casca (app/)  ->  editor 3D (editor/)   : MountEditor
 *   casca (app/)  ->  painel de agentes     : AgentsSource
 *
 * A casca fala com a central, grava o escritório e busca os agentes.
 * O editor desenha, edita e mostra os bonecos. Ele não fala com a central.
 */
import type { AppearanceParts } from '@aioffice/shared/appearance.ts';
import type { ActivityKind, AgentSnapshot, AgentStatus, Command, QuotaAccount, Receipt, TimelineResponse } from '@aioffice3/protocol';

/**
 * O documento do escritório é do editor. Cada documento é um andar do prédio.
 * A casca só lê `id`, `name` e o resumo das salas em `rooms`.
 */
export interface OfficeDoc {
  /** Minúsculas, números, `_` e `-` (ver OFFICE_ID_PATTERN). */
  id: string;
  name: string;
  /**
   * Salas do andar. Cada item tem pelo menos os campos de `RoomInfo`; o editor guarda mais
   * (área, cor). Ausente ou vazio: o andar inteiro é uma sala só.
   */
  rooms?: unknown;
  [key: string]: unknown;
}

/** Para que serve uma sala. Decide quais agentes vão para ela. */
export const ROOM_ROLES = ['reception', 'project', 'cafe', 'lounge', 'meeting', 'corridor', 'general'] as const;
export type RoomRole = (typeof ROOM_ROLES)[number];

/** O que a casca precisa saber de uma sala para distribuir os agentes pelo prédio. */
export interface RoomInfo {
  /** Estável dentro do andar. Letras, números, `_` e `-`, até 64. */
  id: string;
  /** Até 60 letras. */
  name: string;
  role: RoomRole;
  /**
   * Só em sala `project`: o projeto dono da sala (`projectId` do agente).
   * Ausente = sala livre: a casca empresta ao primeiro projeto que chegar.
   */
  projectId?: string;
  /** A pessoa escolheu o nome: o projeto que usa a sala não escreve por cima dele. */
  named?: boolean;
}

/** Nome que ninguém escolheu: "Copa", "Sala de projeto 2" ou o "Projeto A" dos modelos. */
const AUTO_NAME = /^(?:Projeto [A-Z]|(?:Recepção|Sala de projeto|Copa|Lounge|Reunião|Corredor|Geral|Uso geral)(?: \d+)?)$/;
/** O nome que toda tela mostra: o que a pessoa deu; em sala com nome automático, o projeto que está nela. */
export const roomTitle = (r: Pick<RoomInfo, 'name' | 'named'>, project?: string): string => (r.named || !AUTO_NAME.test(r.name) ? r.name : project || r.name);

/** O que a casca manda escrever numa sala (placa da porta, contagem). */
export interface RoomTag {
  roomId: string;
  /** Nome do projeto que ocupa a sala agora. Para decidir o que mostrar, use `roomTitle`. */
  project?: string;
  /** Agentes na sala. */
  count: number;
  /** Alguém na sala espera uma resposta do usuário. */
  waiting: boolean;
}

/** Um modelo de planta que o editor sabe montar (ex.: "Andar completo"). */
export interface FloorTemplate {
  id: string;
  name: string;
  /** Uma linha curta: tamanho, quantas salas. */
  hint?: string;
}

/** Uma linha do quadro de andares (peça `floor_directory`), de cima para baixo. */
export interface DirectoryLine {
  /** "Térreo", "1º andar". */
  label: string;
  /** Nome que o usuário deu ao andar. */
  name: string;
  /** É o andar aberto. */
  here: boolean;
  /** Agentes no andar. */
  count: number;
}

export type SaveState = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

/** O que o editor precisa saber de um agente para pôr o boneco na cena. */
/** O que a barra do Replay sabe e a cena não adivinha: hora do quadro, velocidade e se está tocando. Tudo opcional. */
export interface ReplayInfo { replay?: boolean; at?: number; speed?: number; playing?: boolean }

export interface EditorAgent {
  id: string;
  name: string;
  /** Semente estável da aparência do boneco. */
  seed: number;
  /** Personagem desenhado (nome da folha de quadros). Sem ele, ou sem a folha, vale o boneco gerado pela semente. */
  character?: string;
  /** Peças que o usuário escolheu, por cima da aparência da semente. */
  parts?: AppearanceParts;
  status: AgentStatus;
  /** Frase curta do que faz agora. */
  activity?: string;
  /** Desde quando está neste estado (relógio da central, em milissegundos). */
  since?: number;
  projectId?: string;
  projectName?: string;
  /** Agente de demonstração: mostre isso no rótulo. */
  demo?: boolean;
  /**
   * Sala deste andar onde o boneco deve ficar (`RoomInfo.id`). Quando muda, o boneco anda
   * até a sala nova passando pelas portas. Ausente: qualquer lugar do andar.
   */
  roomId?: string;
  /** A pessoa fixou este agente na sala: a cena não o leva para a sala automática do projeto. */
  fixed?: boolean;
  /** Subagente: o `id` de quem delegou. Ele senta perto e, ao acabar, entrega o resultado a esse agente. */
  parentId?: string;
  /** Tipo do trabalho de agora: escolhe o ícone do balão e a tela do monitor. */
  activityKind?: ActivityKind;
  /** A cena só reage quando `seq` muda depois da primeira leitura. */
  lastCommand?: AgentSnapshot['lastCommand'];
  githubEvent?: AgentSnapshot['githubEvent'];
}

/** Conversa mostrada em balão sobre o boneco. Textos já curtos e sem formatação: escreva como texto puro. */
export interface AgentTalk {
  /** O que o usuário pediu. */
  said: string;
  /** Em que pé está o pedido, em palavras ("Na fila", "Concluída", "Falhou: motivo"). */
  state: string;
  tone: 'open' | 'done' | 'bad';
  /** O que o agente respondeu até agora. */
  reply?: string;
}

export interface EditorOptions {
  /**
   * Documento gravado, como veio da central ou do navegador (não confiável: valide).
   * Ausente ou inválido: o editor abre o modelo inicial.
   */
  initialDoc?: unknown;
  /**
   * Chamado a cada mudança confirmada do escritório, e uma vez logo após abrir
   * se o editor criou um escritório novo. Quem grava é a casca; o editor não usa
   * mais o localStorage para o documento.
   */
  onDocChange(doc: OfficeDoc): void;
  /** Toque em um boneco. */
  onAgentPick(agentId: string): void;
  /** Toque em um elevador ou escada: a casca abre a escolha de andar. */
  onLiftPick?(): void;
  /** Toque em uma peça de cotas (`quota_wall`, `quota_board`): a casca abre o painel de cotas, com os detalhes. */
  onQuotaPick?(): void;
  /** "Personagens" no menu: a casca abre a lista de agentes com nome, aparência e vida social. */
  onCharacters?(): void;
  /** Moedas do agente, para a aposta do jokenpô. Ausente: jogam só pela honra. */
  coins?(agentId: string): number;
  /** Uma partida acabou na cena (`what`: "no jokenpô", "no pingue-pongue"). Devolve quantas moedas mudaram de mãos. */
  onMatch?(winnerId: string, loserId: string, bet: number, what?: string): number;
}

export interface EditorHandle {
  getDoc(): OfficeDoc;
  /**
   * Troca o escritório inteiro (ex.: recarregar após conflito, mudar de andar). `false` se o
   * documento for inválido. `travel` diz que o usuário subiu ou desceu um andar: o editor pode
   * fazer uma passagem curta nesse sentido (e nenhuma com "reduzir movimento" ligado).
   */
  replaceDoc(raw: unknown, how?: { travel?: 'up' | 'down' }): boolean;
  /**
   * Agentes a mostrar como bonecos. Pode ser chamado a cada 2 s com a lista completa:
   * mantenha os bonecos que já existem (por `id`), sem piscar nem reposicionar à toa.
   * Lista vazia: nenhum boneco. `offline` não aparece.
   * `how`: só no Replay do dia, para a cena seguir a hora, a velocidade e a pausa da barra.
   */
  setAgents(agents: EditorAgent[], how?: ReplayInfo): void;
  /** Estado de todos os agentes, de todos os andares, para os sons de aviso. Lista completa a cada leitura. */
  setEveryone?(agents: readonly { id: string; status: AgentStatus }[]): void;
  /** Destaca e enquadra um boneco; `null` tira o destaque. */
  focusAgent(agentId: string | null): void;
  /**
   * Balão sobre o boneco com a ordem enviada e a resposta; `null` tira. Só na troca de texto.
   * Boneco que não está neste andar: guarde, e mostre se ele chegar.
   */
  setTalk?(agentId: string, talk: AgentTalk | null): void;
  /** Mostra o estado da gravação na barra de cima, em palavras simples. */
  setSaveState(state: SaveState, detail?: string): void;
  /** Elemento vazio na barra de cima, onde a casca põe o botão "Agentes". */
  readonly topSlot: HTMLElement;
  /** Retrato do boneco para listas (opcional). Devolve um canvas novo a cada chamada. Com `character`, usa o personagem desenhado. */
  portrait?(seed: number, character?: string, parts?: AppearanceParts): HTMLCanvasElement | null;
  /** Moedas que o agente acabou de ganhar ou perder sobem sobre o boneco. Fora deste andar: nada. */
  showCoins?(agentId: string, delta: number): void;

  // ---- Prédio. Tudo opcional: a casca funciona sem, e usa assim que existir. ----

  /** Enquadra uma sala do andar aberto; `null` volta a enquadrar o andar inteiro. */
  focusRoom?(roomId: string | null): void;
  /**
   * Monta um andar novo com identificador novo e o mesmo estilo e marca do andar aberto.
   * Sem `templateId` (ou com um desconhecido): vazio. Com `templateId`: a planta daquele modelo,
   * já com salas e móveis. Só devolve o documento: quem abre e grava é a casca.
   */
  blankDoc?(name: string, templateId?: string): OfficeDoc;
  /** Modelos de planta que `blankDoc` aceita, na ordem em que devem aparecer. */
  floorTemplates?(): FloorTemplate[];
  /**
   * Desenho pequeno de um andar visto de cima (paredes, salas, móveis), para o mapa do prédio.
   * Recebe um documento qualquer, não só o aberto (não confiável: valide). `null` se for inválido.
   * Tem de ser barato: desenho 2D, sem abrir outra cena 3D.
   */
  floorPicture?(raw: unknown, width: number, height: number): HTMLCanvasElement | null;
  /** Linhas do quadro de andares, para a peça `floor_directory`. Lista completa a cada chamada. */
  setDirectory?(lines: DirectoryLine[]): void;
  /** O que escrever em cada sala do andar aberto (placa da porta, contagem). Lista completa a cada chamada. */
  setRoomTags?(tags: RoomTag[]): void;
  /** Projetos conhecidos, para o usuário escolher o dono de uma sala de projeto. */
  setProjects?(projects: { id: string; name: string }[]): void;
  /**
   * Cotas das IAs para as peças de parede, como vieram da central (`QuotaAccount` do protocolo).
   * Lista completa a cada chamada, mais ou menos a cada 30 s. `now` é o relógio da central na hora
   * da leitura: use para calcular "renova em…" sem depender do relógio do navegador.
   * Lista vazia: sem leitura; a peça diz isso, nunca mostra 0%. Nunca chega e-mail nem identificador de conta.
   */
  setQuotas?(accounts: readonly QuotaAccount[], now?: number): void;
  /** Faixa vazia logo abaixo da barra de cima, onde a casca põe os botões das salas do andar. */
  readonly navSlot?: HTMLElement;
  /** Preenche um container com controles ao vivo da cena (aparência/luz, cenários de época ou sons). */
  renderSettings?(host: HTMLElement, section: 'appearance' | 'season' | 'sound'): void;

  dispose(): void;
}

export type MountEditor = (root: HTMLElement, options: EditorOptions) => Promise<EditorHandle>;

/** O que o painel de agentes recebe da casca. */
export interface AgentsSource {
  /** `hub`: ligado à central. `local`: central desligada, só agentes de demonstração. */
  readonly link: 'hub' | 'local';
  list(): AgentSnapshot[];
  /** A central parou de responder; a lista pode estar velha. */
  stale(): boolean;
  subscribe(listener: () => void): () => void;
  timeline(agentId: string, after: number, limit?: number): Promise<TimelineResponse>;
  send(command: Command): Promise<Receipt>;
  receipt(commandId: string): Promise<Receipt>;
  /** O que o agente escreve e faz agora (resposta da central, ainda não conferida). */
  live?(agentId: string, after: number): Promise<unknown>;
  /** Instruções que ficaram paradas quando a central fechou no meio da entrega. */
  queue?(): Promise<QueuedInstruction[]>;
  queueAct?(id: string, action: 'resume' | 'cancel'): Promise<Receipt>;
}

export interface QueuedInstruction {
  id: string;
  agentId: string;
  text: string;
  at: number;
  /** Dá para entregar de novo. Se não, só resta descartar. */
  canResume: boolean;
}
