/**
 * O prédio em uso: guarda a ordem dos andares e as regras, troca de andar, cria e apaga
 * andares e calcula onde cada agente fica. Quem desenha é o editor; quem grava é a central
 * (ou o navegador, se a central estiver desligada ou ainda não guardar o prédio).
 */
import { OFFICE_ID_PATTERN, type AgentSnapshot } from '@aioffice3/protocol';
import type { OfficeApi } from './api.ts';
import {
  FLOOR_MAX, MODEL_BUILDING, floorLabel, movedFloor, packBuilding, placeAgents, projectOf, readBuilding, readBuildingFile, reconcile, spotStats,
  withCharacters, withFloorAt, withFloorDoc, withFloorUse, withoutFloor, withPin, type BuildingDoc, type Place, type Placement, type Spot, type SpotStat,
} from './building.ts';
import { handedOver, nameProblem, withCharacter, type Draft } from './characters.ts';
import type { EditorHandle, FloorTemplate, OfficeDoc, RoomRole } from './contracts.ts';
import type { OfficeSession } from './session.ts';

const SAVE_DELAY_MS = 600;
const RETRY_MS = 5000;
const NOTICE_MS = 7000;
/** Tempo fora da lista até o personagem passar para outra sessão do projeto. */
const GONE_MS = 15_000;
const CLAIMS_KEY = 'aioffice3.claims.v1';

export interface Building {
  doc(): BuildingDoc;
  /** Andar aberto no editor. */
  floorId(): string;
  /** Onde cada agente está. Agente fora do mapa: mostre no andar aberto. */
  placements(): ReadonlyMap<string, Placement>;
  /** Contagem por sala; a chave é `spotKey`. */
  stats(): ReadonlyMap<string, SpotStat>;
  /** Projetos dos agentes que estão na lista agora. */
  projects(): { id: string; name: string }[];
  /** Aviso curto para o usuário (some sozinho). */
  notice(): string | undefined;
  /** Trocando de andar, criando ou apagando: os botões ficam parados. */
  busy(): boolean;
  subscribe(listener: () => void): () => void;
  /** Vai até um lugar: troca de andar se for preciso e enquadra a sala. */
  goTo(place: Place): Promise<boolean>;
  /** Sobe (`+1`) ou desce (`-1`) um andar a partir do aberto. */
  step(delta: 1 | -1): Promise<boolean>;
  /** Modelos de planta para um andar novo. Vazio: o editor não oferece modelos. */
  templates(): FloorTemplate[];
  /** Cria um andar acima dos outros. Sem modelo: vazio. */
  addFloor(templateId?: string): Promise<boolean>;
  /** O editor tem os modelos do prédio modelo e ainda cabem os andares dele. */
  canAddModel(): boolean;
  /** Monta o prédio modelo: térreo com recepção e dois andares de projetos, abaixo dos andares que já existem. Não apaga nada. */
  addModel(): Promise<boolean>;
  /** Desenho pequeno do andar visto de cima; `null` enquanto não há (ou se o editor não desenha). */
  picture(floorId: string): HTMLCanvasElement | null;
  removeFloor(floorId: string): Promise<boolean>;
  moveFloor(floorId: string, delta: 1 | -1): void;
  setFloorUse(floorId: string, role: RoomRole, projectId?: string): void;
  /** Fixa o agente num lugar; `null` solta. */
  pin(agentId: string, place: Place | null): void;
  /** Dá nome e aparência ao agente; `null` volta ao sorteio. Devolve o motivo, em palavras, se não puder. */
  setCharacter(agentId: string, draft: Draft | null): string | null;
  setWaitInReception(on: boolean): void;
  /** Texto do arquivo com o prédio inteiro (todos os andares); `null` se não deu para montar. */
  exportFile(): Promise<string | null>;
  /** Acrescenta os andares de um arquivo de prédio acima dos que já existem. Não apaga nada. */
  importFile(text: string): Promise<boolean>;
  /** O andar aberto mudou (nome, salas). */
  onFloorDoc(doc: OfficeDoc): void;
  setAgents(agents: readonly AgentSnapshot[]): void;
  /** Sobrepõe temporariamente as contagens e salas do prédio durante o Replay (D11), sem alterar dados nem gravações ao vivo. */
  setReplayAgents(agents: readonly AgentSnapshot[] | null): void;
}

function readClaims(): Map<string, string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(CLAIMS_KEY) ?? 'null');
    if (Array.isArray(raw)) return new Map(raw.filter((e): e is [string, string] => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'string').slice(0, 200));
  } catch {
    // Sem a lembrança das salas emprestadas: os projetos escolhem de novo.
  }
  return new Map();
}

const newFloorId = (): string => `andar_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export async function openBuilding(api: OfficeApi, session: OfficeSession, editor: EditorHandle): Promise<Building> {
  let revision = 0;
  let savedText = '';
  let doc: BuildingDoc;
  /** Andares que o prédio gravado já conhecia. */
  const known = new Set<string>();
  try {
    const [list, saved] = await Promise.all([api.list(), api.loadBuilding()]);
    revision = saved?.revision ?? 0;
    const read = readBuilding(saved?.doc);
    savedText = read ? JSON.stringify(read) : '';
    read?.floors.forEach((f) => known.add(f.officeId));
    doc = reconcile(read, list.offices);
  } catch {
    doc = reconcile(null, []);
  }
  doc = withFloorDoc(doc, editor.getDoc());

  let agents: readonly AgentSnapshot[] = [];
  let placements = new Map<string, Placement>();
  let stats = new Map<string, SpotStat>();
  let replayAgents: readonly AgentSnapshot[] | null = null;
  let replayPlacements: Map<string, Placement> | null = null;
  let replayStats: Map<string, SpotStat> | null = null;
  let notice: string | undefined;
  let noticeTimer = 0;
  let busy = false;
  let saving = false;
  let saveTimer = 0;
  /** Personagens mexidos aqui e ainda não gravados: se outra janela gravar antes, entram por cima do que ela deixou. */
  let edits: ((b: BuildingDoc) => BuildingDoc)[] = [];
  const goneSince = new Map<string, number>();
  const beside = new Map<string, Set<string>>();
  let goneTimer = 0;
  const claims = readClaims();
  let claimsText = JSON.stringify([...claims]);
  const listeners = new Set<() => void>();
  const emit = (): void => listeners.forEach((fn) => fn());

  const say = (text: string): void => {
    notice = text;
    clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => {
      notice = undefined;
      emit();
    }, NOTICE_MS);
    emit();
  };

  const placeReplay = (): void => {
    if (replayAgents === null) {
      replayPlacements = null;
      replayStats = null;
      return;
    }
    const scratch = new Map(claims);
    replayPlacements = placeAgents(doc, replayAgents, scratch);
    replayStats = spotStats(doc, replayAgents, replayPlacements, scratch);
  };

  const place = (): void => {
    placements = placeAgents(doc, agents, claims);
    stats = spotStats(doc, agents, placements, claims);
    if (replayAgents !== null) placeReplay();
    const text = JSON.stringify([...claims]);
    if (text === claimsText) return;
    claimsText = text;
    try {
      localStorage.setItem(CLAIMS_KEY, text);
    } catch {
      // Sem espaço: só perde a lembrança das salas emprestadas.
    }
  };

  async function save(): Promise<void> {
    if (saving) return;
    const text = JSON.stringify(doc);
    if (text === savedText) return;
    saving = true;
    const sent = edits.length;
    try {
      const result = await api.saveBuilding(doc as unknown as Record<string, unknown>, revision);
      if (result.ok) {
        revision = result.revision;
        savedText = text;
        edits = edits.slice(sent);
        if (JSON.stringify(doc) !== text) schedule(SAVE_DELAY_MS);
      } else {
        // Outra janela mexeu no prédio: fica a versão gravada, mais o andar aberto aqui.
        const mine = JSON.stringify(doc);
        await reload(result.revision);
        // As duas janelas chegaram ao mesmo resultado: não há o que avisar.
        if (JSON.stringify(doc) !== mine) say('O prédio foi alterado em outra janela. Carreguei a versão gravada.');
        schedule(SAVE_DELAY_MS);
      }
    } catch {
      schedule(RETRY_MS);
    } finally {
      saving = false;
    }
  }
  /** Troca o prédio daqui pelo gravado, mantendo os personagens que faltava gravar. */
  async function reload(least = 0): Promise<void> {
    const [list, fresh] = await Promise.all([api.list(), api.loadBuilding()]);
    const read = readBuilding(fresh?.doc);
    revision = fresh?.revision ?? least;
    savedText = read ? JSON.stringify(read) : '';
    doc = edits.reduce((b, edit) => edit(b), withFloorDoc(reconcile(read, list.offices), editor.getDoc()));
    place();
    emit();
  }
  /** De volta a esta janela: personagem mudado em outra aparece aqui, se não há nada por gravar. */
  async function catchUp(): Promise<void> {
    if (document.hidden || busy || saving || JSON.stringify(doc) !== savedText) return;
    try {
      const fresh = await api.loadBuilding();
      if (!fresh || fresh.revision === revision || busy || saving || JSON.stringify(doc) !== savedText) return;
      saving = true;
      try { await reload(); } finally { saving = false; }
      if (JSON.stringify(doc) !== savedText) schedule(SAVE_DELAY_MS);
    } catch {
      // A central não respondeu: fica como está.
    }
  }
  /** Personagem de quem saiu do escritório passa para a próxima sessão do mesmo projeto. */
  function handOver(): void {
    clearTimeout(goneTimer);
    const list = doc.characters;
    if (!list || !agents.length) return;
    const now = Date.now(), live = agents.filter((a) => a.status !== 'offline'), here = new Set(live.map((a) => a.id));
    for (const c of list) {
      if (!here.has(c.owner)) { if (!goneSince.has(c.owner)) goneSince.set(c.owner, now); continue; }
      goneSince.delete(c.owner);
      const near = beside.get(c.owner) ?? new Set<string>();
      for (const a of live) if (a.id !== c.owner) near.add(a.id);
      beside.set(c.owner, near);
    }
    const next = handedOver(list, agents, (id) => now - (goneSince.get(id) ?? now) >= GONE_MS, (id, other) => !!beside.get(id)?.has(other));
    if (next !== list) change(withCharacters(doc, next));
    const waits = [...goneSince].filter(([id, at]) => list.some((c) => c.owner === id) && now - at < GONE_MS).map(([, at]) => at + GONE_MS - now);
    if (waits.length) goneTimer = window.setTimeout(handOver, Math.min(...waits) + 50);
  }
  function schedule(ms: number): void {
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => void save(), ms);
  }

  const change = (next: BuildingDoc): void => {
    if (next === doc) return;
    doc = next;
    place();
    schedule(SAVE_DELAY_MS);
    emit();
  };

  // ---- Desenho dos andares no mapa ----
  const PICTURE_W = 132, PICTURE_H = 88;
  /** Documento de cada andar que não é o aberto, como estava da última vez que esta tela viu. */
  const rawDocs = new Map<string, unknown>();
  const pictures = new Map<string, HTMLCanvasElement | null>();
  const fetching = new Set<string>();

  function picture(floorId: string): HTMLCanvasElement | null {
    if (!editor.floorPicture) return null;
    if (pictures.has(floorId)) return pictures.get(floorId) ?? null;
    const raw = floorId === session.id() ? editor.getDoc() : rawDocs.get(floorId);
    if (raw === undefined) {
      if (!fetching.has(floorId)) {
        fetching.add(floorId);
        void api.load(floorId).then((loaded) => {
          // `null` (andar que a central não tem) também fica guardado, para não pedir de novo a cada desenho.
          rawDocs.set(floorId, loaded?.doc ?? null);
          pictures.delete(floorId);
          emit();
        }, () => undefined).finally(() => fetching.delete(floorId));
      }
      return null;
    }
    let drawn: HTMLCanvasElement | null = null;
    try {
      drawn = raw ? editor.floorPicture(raw, PICTURE_W, PICTURE_H) : null;
    } catch {
      drawn = null;
    }
    pictures.set(floorId, drawn);
    return drawn;
  }
  /** Guarda o andar aberto antes de sair dele, para o desenho continuar certo sem ir à central. */
  function remember(): void {
    const open = session.id();
    rawDocs.set(open, structuredClone(editor.getDoc()));
    pictures.delete(open);
  }
  function forget(floorId: string): void {
    rawDocs.delete(floorId);
    pictures.delete(floorId);
  }

  /** Salas dos andares que entraram no prédio sem passar por esta tela (ex.: primeira abertura). */
  async function learnRooms(ids: string[]): Promise<void> {
    for (const id of ids) {
      try {
        const loaded = await api.load(id);
        const raw = loaded?.doc;
        if (raw) {
          rawDocs.set(id, raw);
          pictures.delete(id);
        }
        if (raw && typeof raw.name === 'string' && doc.floors.some((f) => f.officeId === id)) change(withFloorDoc(doc, { id, name: raw.name, rooms: raw.rooms }));
      } catch {
        // Fica sem o resumo até o usuário abrir esse andar.
      }
    }
  }

  async function lock<T>(work: () => Promise<T>, fallback: T): Promise<T> {
    if (busy) return fallback;
    busy = true;
    emit();
    try {
      return await work();
    } finally {
      busy = false;
      emit();
    }
  }

  async function settled(): Promise<boolean> {
    if (await session.settle()) return true;
    say(session.state() === 'conflict'
      ? 'Este andar foi alterado em outra janela. Escolha qual versão fica antes de trocar de andar.'
      : 'Este andar ainda não foi gravado. Espere gravar e tente de novo.');
    return false;
  }

  async function switchTo(floorId: string): Promise<boolean> {
    if (!(await settled())) return false;
    const from = doc.floors.findIndex((f) => f.officeId === session.id()), to = doc.floors.findIndex((f) => f.officeId === floorId);
    remember();
    if (!(await session.open(floorId, from >= 0 && to >= 0 && from !== to ? { travel: to > from ? 'up' : 'down' } : undefined))) {
      say('Não consegui abrir esse andar.');
      return false;
    }
    forget(floorId);
    change(withFloorDoc(doc, editor.getDoc()));
    emit();
    return true;
  }

  function templates(): FloorTemplate[] {
    try {
      const list = editor.blankDoc ? editor.floorTemplates?.() : undefined;
      return Array.isArray(list) ? list.filter((t) => t && typeof t.id === 'string' && typeof t.name === 'string').slice(0, 24) : [];
    } catch {
      return [];
    }
  }

  const building: Building = {
    doc: () => doc,
    floorId: () => session.id(),
    placements: () => replayPlacements ?? placements,
    stats: () => replayStats ?? stats,
    projects() {
      const out = new Map<string, string>();
      for (const a of agents) {
        const id = projectOf(a);
        if (id && !out.has(id)) out.set(id, a.projectName ?? id);
      }
      return [...out].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
    },
    notice: () => notice,
    busy: () => busy,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    goTo(target) {
      return lock(async () => {
        if (!doc.floors.some((f) => f.officeId === target.floorId)) return false;
        if (target.floorId !== session.id() && !(await switchTo(target.floorId))) return false;
        editor.focusRoom?.(target.roomId ?? null);
        return true;
      }, false);
    },
    step(delta) {
      const next = doc.floors[doc.floors.findIndex((f) => f.officeId === session.id()) + delta];
      return next ? building.goTo({ floorId: next.officeId }) : Promise.resolve(false);
    },
    templates,
    addFloor(templateId) {
      return lock(async () => {
        if (doc.floors.length >= FLOOR_MAX) {
          say(`O prédio já tem ${FLOOR_MAX} andares, que é o máximo.`);
          return false;
        }
        if (!(await settled())) return false;
        const label = floorLabel(doc.floors.length);
        const template = templateId ? templates().find((t) => t.id === templateId) : undefined;
        const name = 'Andar novo';
        let fresh: OfficeDoc | null = null;
        try {
          fresh = editor.blankDoc?.(name, template?.id) ?? null;
        } catch {
          fresh = null;
        }
        const copied = !fresh;
        if (!fresh || !OFFICE_ID_PATTERN.test(fresh.id) || doc.floors.some((f) => f.officeId === fresh?.id)) {
          fresh = { ...(structuredClone(editor.getDoc()) as OfficeDoc), id: newFloorId(), name };
        }
        remember();
        if (!(await session.adopt(fresh))) {
          say('Não consegui criar o andar novo.');
          return false;
        }
        change(withFloorDoc(doc, editor.getDoc()));
        editor.focusRoom?.(null);
        say(copied ? `${label} criado como cópia do andar em que você estava. Mude à vontade.` : template ? `${label} criado com o modelo "${template.name}".` : `${label} criado.`);
        return true;
      }, false);
    },
    canAddModel: () => !!editor.blankDoc && MODEL_BUILDING.every((m) => templates().some((t) => t.id === m.template)) && doc.floors.length + MODEL_BUILDING.length <= FLOOR_MAX,
    addModel() {
      return lock(async () => {
        if (!building.canAddModel()) {
          say('Não dá para montar o prédio modelo agora.');
          return false;
        }
        if (!(await settled())) return false;
        let added = 0;
        for (const item of MODEL_BUILDING) {
          let fresh: OfficeDoc | null = null;
          try {
            fresh = editor.blankDoc?.(item.name, item.template) ?? null;
          } catch {
            fresh = null;
          }
          if (!fresh || !OFFICE_ID_PATTERN.test(fresh.id) || doc.floors.some((f) => f.officeId === fresh?.id)) break;
          remember();
          if (!(await session.adopt(fresh))) break;
          // Os andares do modelo entram embaixo, na ordem: o térreo com recepção vira o térreo do prédio.
          change(withFloorAt(withFloorDoc(doc, editor.getDoc()), fresh.id, added));
          added++;
          if (!(await session.settle())) break;
        }
        editor.focusRoom?.(null);
        if (!added) say('Não consegui montar o prédio modelo. Nada mudou.');
        else if (added < MODEL_BUILDING.length) say(`Montei ${added} de ${MODEL_BUILDING.length} andares do prédio modelo e parei: não consegui gravar. Confira o aviso de gravação.`);
        else say(`Prédio modelo montado: ${MODEL_BUILDING.length} andares novos embaixo dos que já existiam. Apague os que não quiser.`);
        return added > 0;
      }, false);
    },
    picture,
    removeFloor(floorId) {
      return lock(async () => {
        const at = doc.floors.findIndex((f) => f.officeId === floorId);
        if (at < 0) return false;
        if (doc.floors.length < 2) {
          say('O prédio precisa de pelo menos um andar.');
          return false;
        }
        if (floorId === session.id()) {
          const other = doc.floors[at > 0 ? at - 1 : 1];
          if (!(await switchTo(other.officeId))) return false;
        }
        try {
          await api.remove(floorId);
        } catch {
          say('Não consegui apagar esse andar.');
          return false;
        }
        forget(floorId);
        change(withoutFloor(doc, floorId));
        return true;
      }, false);
    },
    moveFloor: (floorId, delta) => change(movedFloor(doc, floorId, delta)),
    setFloorUse: (floorId, role, projectId) => change(withFloorUse(doc, floorId, role, projectId)),
    pin: (agentId, target) => change(withPin(doc, agentId, target)),
    setCharacter(agentId, draft) {
      const agent = agents.find((a) => a.id === agentId);
      if (!agent) return 'O agente saiu do escritório.';
      if (draft) {
        const problem = nameProblem(doc.characters ?? [], agents, agent, draft.name);
        if (problem) return problem;
      }
      const id = `c_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at = Date.now();
      const edit = (b: BuildingDoc): BuildingDoc => withCharacters(b, withCharacter(b.characters ?? [], agent, draft, id, at));
      edits.push(edit);
      change(edit(doc));
      return null;
    },
    setWaitInReception: (on) => change(on === doc.waitInReception ? doc : { ...doc, waitInReception: on }),
    exportFile() {
      return lock(async () => {
        if (!(await settled())) return null;
        const docs = new Map<string, Record<string, unknown>>();
        for (const f of doc.floors) {
          try {
            const got = f.officeId === session.id() ? editor.getDoc() : (await api.load(f.officeId))?.doc;
            if (got) docs.set(f.officeId, got);
          } catch {
            // Tratado logo abaixo: sem o documento de um andar, não há arquivo.
          }
        }
        const file = packBuilding(doc, docs);
        if (!file) {
          say('Não consegui ler todos os andares para montar o arquivo.');
          return null;
        }
        return JSON.stringify(file);
      }, null);
    },
    importFile(source) {
      return lock(async () => {
        let raw: unknown;
        try {
          raw = JSON.parse(source);
        } catch {
          raw = null;
        }
        const file = readBuildingFile(raw);
        if (!file) {
          say('Esse arquivo não é um prédio do AiOffice.');
          return false;
        }
        const room = FLOOR_MAX - doc.floors.length;
        if (file.floors.length > room) {
          say(`O arquivo tem ${file.floors.length} andares e só cabem mais ${room} (o máximo é ${FLOOR_MAX}).`);
          return false;
        }
        if (!(await settled())) return false;
        let added = 0;
        let stopped = false;
        for (const f of file.floors) {
          const fresh = { ...structuredClone(f.doc), id: newFloorId() } as OfficeDoc;
          remember();
          if (!(await session.adopt(fresh))) continue;
          added++;
          change(withFloorUse(withFloorDoc(doc, editor.getDoc()), fresh.id, f.role, f.projectId));
          if (!(await session.settle())) {
            stopped = true;
            break;
          }
        }
        const skipped = file.floors.length - added;
        if (!added) say('Nenhum andar do arquivo pôde ser aberto. Nada mudou.');
        else if (stopped) say(`Importei ${added} de ${file.floors.length} andares e parei: não consegui gravar o último. Confira o aviso de gravação.`);
        else say(`${added === 1 ? '1 andar importado' : `${added} andares importados`}, acima dos que já existiam.${skipped ? ` ${skipped} não ${skipped === 1 ? 'pôde ser aberto' : 'puderam ser abertos'}.` : ''}`);
        editor.focusRoom?.(null);
        return added > 0;
      }, false);
    },
    onFloorDoc(next) {
      pictures.delete(next.id);
      const updated = withFloorDoc(doc, next);
      if (JSON.stringify(updated) !== JSON.stringify(doc)) change(updated);
    },
    setAgents(list) {
      agents = list;
      place();
      if (replayAgents === null) emit();
      handOver();
    },
    setReplayAgents(list) {
      replayAgents = list;
      placeReplay();
      emit();
    },
  };

  place();
  if (JSON.stringify(doc) !== savedText) schedule(SAVE_DELAY_MS);
  void learnRooms(doc.floors.filter((f) => f.officeId !== session.id() && !known.has(f.officeId)).map((f) => f.officeId));
  document.addEventListener('visibilitychange', () => void catchUp());
  addEventListener('focus', () => void catchUp());
  addEventListener('pagehide', () => {
    clearTimeout(saveTimer);
    void save();
  });
  return building;
}

/** Texto de um lugar para listas: "Térreo · Recepção". */
export const spotLabel = (s: Spot): string => `${floorLabel(s.floorIndex)} · ${s.name}`;
