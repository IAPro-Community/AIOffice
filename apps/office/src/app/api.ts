/**
 * Conversa com a central local. Se a central não responde ao abrir, a tela continua
 * funcionando sozinha: grava o escritório no navegador e mostra agentes de demonstração.
 */
import {
  API,
  type AgentsResponse, type ApiError, type BuildingMeta, type BuildingRecord, type Command, type HealthResponse, type OfficeMeta,
  type OfficeRecord, type OfficesResponse, type QuotasResponse, type Receipt, type SaveBuildingRequest, type SaveOfficeRequest, type TimelineResponse,
} from '@aioffice3/protocol';
import type { LiveResponse } from '../agents/live.ts';
import type { OfficeDoc } from './contracts.ts';
import { demoAgents, demoQuotas, demoReceipt, demoTimeline } from './demo.ts';

export interface LoadedOffice {
  doc: Record<string, unknown>;
  revision: number;
}

export type SaveResult =
  | { ok: true; revision: number }
  | { ok: false; conflict: true; revision: number };

export interface OfficeList {
  offices: { id: string; name: string }[];
  activeId: string | null;
}

/** Instrução que ficou parada quando a central fechou no meio da entrega. */
export interface QueuedItem {
  id: string;
  agentId: string;
  text: string;
  access: string;
  at: number;
  expiresAt: number;
  /** Dá para entregar de novo sem repetir o que já foi feito. */
  canResume: boolean;
}

const NO_LIVE: LiveResponse = { events: [], next: 0, reset: false };

function queuedItems(raw: unknown): QueuedItem[] {
  const list = isObject(raw) && Array.isArray(raw.queue) ? raw.queue : [];
  return list
    .filter((q): q is Record<string, unknown> => isObject(q) && typeof q.id === 'string' && typeof q.agentId === 'string')
    .map((q) => ({
      id: q.id as string,
      agentId: q.agentId as string,
      text: typeof q.text === 'string' ? q.text : '',
      access: typeof q.access === 'string' ? q.access : '',
      at: typeof q.at === 'number' ? q.at : 0,
      expiresAt: typeof q.expiresAt === 'number' ? q.expiresAt : 0,
      canResume: q.canResume === true,
    }));
}

export interface OfficeApi {
  readonly link: 'hub' | 'local';
  /** Versão da central que respondeu. No modo local não há. */
  readonly hubVersion?: string;
  /** Todos os escritórios gravados. Cada um é um andar do prédio. */
  list(): Promise<OfficeList>;
  /** Apaga um escritório gravado. Não volta. */
  remove(id: string): Promise<void>;
  /** Documento do prédio (ordem dos andares e regras); `null` se nunca foi gravado. */
  loadBuilding(): Promise<LoadedOffice | null>;
  saveBuilding(doc: Record<string, unknown>, baseRevision: number): Promise<SaveResult>;
  /** Escritório que abre ao entrar; `null` se ainda não há nenhum. */
  loadActive(): Promise<LoadedOffice | null>;
  load(id: string): Promise<LoadedOffice | null>;
  /** `baseRevision` 0 cria. Conflito não é erro: volta `{ ok: false, conflict: true }`. */
  save(doc: OfficeDoc, baseRevision: number): Promise<SaveResult>;
  setActive(id: string): Promise<void>;
  agents(): Promise<AgentsResponse>;
  timeline(agentId: string, after: number, limit?: number): Promise<TimelineResponse>;
  sendCommand(command: Command): Promise<Receipt>;
  receipt(commandId: string): Promise<Receipt>;
  /** Cotas das IAs. Central sem essa parte: lista vazia. Modo local: só contas de demonstração, marcadas. */
  quotas(): Promise<QuotasResponse>;
  /** O que o agente escreve e faz agora. Central sem essa parte, ou modo local: nada. */
  live(agentId: string, after: number): Promise<LiveResponse>;
  /** Instruções paradas por a central ter fechado no meio. Central sem essa parte: lista vazia. */
  queue(): Promise<QueuedItem[]>;
  /** Entrega de novo (`resume`) ou descarta (`cancel`) uma instrução parada. */
  queueAct(id: string, action: 'resume' | 'cancel'): Promise<Receipt>;
}

export class ApiFailure extends Error {
  readonly status: number;
  readonly body: ApiError | undefined;
  constructor(status: number, message: string, body?: ApiError) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, { ...init, signal: controller.signal, headers: { Accept: 'application/json', ...init.headers } });
    const text = await res.text();
    let body: unknown;
    try {
      body = text ? JSON.parse(text) : undefined;
    } catch {
      body = undefined;
    }
    if (!res.ok) {
      const err = body && typeof body === 'object' ? (body as ApiError) : undefined;
      throw new ApiFailure(res.status, typeof err?.error === 'string' ? err.error : `A central respondeu ${res.status}.`, err);
    }
    return body as T;
  } finally {
    clearTimeout(timer);
  }
}

const json = (method: string, data: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Guarda um documento com revisão no navegador. Usado no modo local e quando a central ainda não guarda o prédio. */
function browserStore(key: string): { read(): LoadedOffice | null; write(doc: Record<string, unknown>, baseRevision: number): SaveResult; clear(): void } {
  const read = (): LoadedOffice | null => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (isObject(raw) && isObject(raw.doc) && typeof raw.revision === 'number') return { doc: raw.doc, revision: raw.revision };
    } catch {
      // Gravação ilegível: trata como se não houvesse nada.
    }
    return null;
  };
  return {
    read,
    write(doc, baseRevision) {
      const revision = Math.max(baseRevision, read()?.revision ?? 0) + 1;
      try {
        localStorage.setItem(key, JSON.stringify({ revision, doc }));
      } catch {
        throw new ApiFailure(507, 'Sem espaço neste navegador. Use Exportar para guardar o arquivo.');
      }
      return { ok: true, revision };
    },
    clear() {
      localStorage.removeItem(key);
    },
  };
}

function hubApi(features: readonly string[], hubVersion?: string): OfficeApi {
  const browserBuilding = features.includes('building') ? null : browserStore('aioffice3.building.hub.v1');
  const load = async (id: string): Promise<LoadedOffice | null> => {
    try {
      const rec = await request<OfficeRecord>(API.office(id));
      return isObject(rec?.doc) && Number.isInteger(rec.revision) ? { doc: rec.doc, revision: rec.revision } : null;
    } catch (err) {
      if (err instanceof ApiFailure && err.status === 404) return null;
      throw err;
    }
  };
  return {
    link: 'hub',
    hubVersion,
    async list() {
      const all = await request<OfficesResponse>(API.offices);
      return { offices: (all.offices ?? []).map((o) => ({ id: o.id, name: o.name })), activeId: all.activeId ?? null };
    },
    async remove(id) {
      // Toda escrita vai como JSON, mesmo sem corpo: é o que a central exige.
      await request(API.office(id), { method: 'DELETE', headers: { 'Content-Type': 'application/json' } });
    },
    async loadBuilding() {
      if (browserBuilding) return browserBuilding.read();
      try {
        const rec = await request<BuildingRecord>(API.building);
        return isObject(rec?.doc) && Number.isInteger(rec.revision) ? { doc: rec.doc, revision: rec.revision } : null;
      } catch (err) {
        if (err instanceof ApiFailure && err.status === 404) return null;
        throw err;
      }
    },
    async saveBuilding(doc, baseRevision) {
      if (browserBuilding) return browserBuilding.write(doc, baseRevision);
      const body: SaveBuildingRequest = { baseRevision, doc };
      try {
        const meta = await request<BuildingMeta>(API.building, json('PUT', body));
        return { ok: true, revision: meta.revision };
      } catch (err) {
        if (err instanceof ApiFailure && err.status === 409) return { ok: false, conflict: true, revision: err.body?.revision ?? baseRevision };
        throw err;
      }
    },
    async loadActive() {
      const all = await request<OfficesResponse>(API.offices);
      return all.activeId ? load(all.activeId) : null;
    },
    load,
    async save(doc, baseRevision) {
      const body: SaveOfficeRequest = { name: doc.name.slice(0, 80), baseRevision, doc };
      try {
        const meta = await request<OfficeMeta>(API.office(doc.id), json('PUT', body), 30000);
        return { ok: true, revision: meta.revision };
      } catch (err) {
        if (err instanceof ApiFailure && err.status === 409) return { ok: false, conflict: true, revision: err.body?.revision ?? baseRevision };
        throw err;
      }
    },
    async setActive(id) {
      await request(API.activeOffice, json('PUT', { id }));
    },
    agents: () => request<AgentsResponse>(API.agents),
    timeline: (agentId, after, limit = 200) => request<TimelineResponse>(`${API.agentTimeline(agentId)}?after=${after}&limit=${limit}`),
    sendCommand: (command) => request<Receipt>(API.commands, json('POST', command)),
    receipt: (id) => request<Receipt>(API.command(id)),
    quotas: async () => (features.includes('quotas') ? request<QuotasResponse>(API.quotas) : { accounts: [], now: Date.now() }),
    async live(agentId, after) {
      try {
        return await request<LiveResponse>(`/api/agents/${encodeURIComponent(agentId)}/live?after=${after}`);
      } catch (err) {
        if (err instanceof ApiFailure && err.status === 404) return NO_LIVE;
        throw err;
      }
    },
    async queue() {
      try {
        return queuedItems(await request<unknown>('/api/queue'));
      } catch (err) {
        if (err instanceof ApiFailure && err.status === 404) return [];
        throw err;
      }
    },
    queueAct: (id, action) => request<Receipt>(`/api/queue/${encodeURIComponent(id)}/${action}`, json('POST', {})),
  };
}

/** Gravação antiga do modo local, quando só havia um escritório. Lida uma vez e mantida como estava. */
const LOCAL_OLD = 'aioffice3.office.v2';
const LOCAL_INDEX = 'aioffice3.offices.v3';
const localOfficeKey = (id: string): string => `aioffice3.office.v3.${id}`;

function localApi(): OfficeApi {
  const receipts = new Map<string, Receipt>();
  const building = browserStore('aioffice3.building.local.v1');
  const writeIndex = (index: OfficeList): void => {
    try {
      localStorage.setItem(LOCAL_INDEX, JSON.stringify(index));
    } catch {
      throw new ApiFailure(507, 'Sem espaço neste navegador. Use Exportar para guardar o arquivo.');
    }
  };
  const readIndex = (): OfficeList => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(LOCAL_INDEX) ?? 'null');
      if (isObject(raw) && Array.isArray(raw.offices)) {
        const offices = raw.offices.filter((o): o is { id: string; name: string } => isObject(o) && typeof o.id === 'string' && typeof o.name === 'string').map((o) => ({ id: o.id, name: o.name }));
        const activeId = typeof raw.activeId === 'string' && offices.some((o) => o.id === raw.activeId) ? raw.activeId : offices[0]?.id ?? null;
        return { offices, activeId };
      }
    } catch {
      // Índice ilegível: recomeça.
    }
    // Primeira vez com vários andares: traz o escritório único de antes.
    const old = browserStore(LOCAL_OLD).read();
    const id = old && typeof old.doc.id === 'string' ? old.doc.id : '';
    if (!old || !id) return { offices: [], activeId: null };
    const index: OfficeList = { offices: [{ id, name: typeof old.doc.name === 'string' ? old.doc.name : 'Escritório' }], activeId: id };
    try {
      localStorage.setItem(localOfficeKey(id), JSON.stringify(old));
      writeIndex(index);
    } catch {
      return { offices: [], activeId: null };
    }
    return index;
  };
  const load = async (id: string): Promise<LoadedOffice | null> => (readIndex().offices.some((o) => o.id === id) ? browserStore(localOfficeKey(id)).read() : null);
  return {
    link: 'local',
    async list() {
      return readIndex();
    },
    async remove(id) {
      const index = readIndex();
      const offices = index.offices.filter((o) => o.id !== id);
      writeIndex({ offices, activeId: index.activeId === id ? offices[0]?.id ?? null : index.activeId });
      browserStore(localOfficeKey(id)).clear();
    },
    async loadBuilding() {
      return building.read();
    },
    async saveBuilding(doc, baseRevision) {
      return building.write(doc, baseRevision);
    },
    async loadActive() {
      const { activeId } = readIndex();
      return activeId ? load(activeId) : null;
    },
    load,
    async save(doc, baseRevision) {
      const result = browserStore(localOfficeKey(doc.id)).write(doc, baseRevision);
      const index = readIndex();
      const offices = index.offices.some((o) => o.id === doc.id) ? index.offices.map((o) => (o.id === doc.id ? { id: o.id, name: doc.name } : o)) : [...index.offices, { id: doc.id, name: doc.name }];
      writeIndex({ offices, activeId: index.activeId ?? doc.id });
      return result;
    },
    async setActive(id) {
      const index = readIndex();
      if (index.offices.some((o) => o.id === id)) writeIndex({ ...index, activeId: id });
    },
    async agents() {
      return demoAgents();
    },
    async timeline(agentId, after, limit = 200) {
      return demoTimeline(agentId, after, limit);
    },
    async sendCommand(command) {
      const existing = receipts.get(command.id);
      if (existing) return existing;
      const receipt = demoReceipt(command);
      receipts.set(command.id, receipt);
      return receipt;
    },
    async receipt(id) {
      const receipt = receipts.get(id);
      if (!receipt) throw new ApiFailure(404, 'Recibo não encontrado.');
      return receipt;
    },
    async quotas() {
      return demoQuotas(Date.now());
    },
    async live() {
      return NO_LIVE;
    },
    async queue() {
      return [];
    },
    async queueAct() {
      throw new ApiFailure(404, 'Não há instrução parada.');
    },
  };
}

const CARRIED_KEY = 'aioffice3.carried-to-hub.v1';

/**
 * Primeira vez com a central ligada: leva para ela os andares que este navegador tinha gravado
 * sozinho, para o trabalho não sumir da tela. Só acrescenta o que a central ainda não tem
 * e não apaga nada do navegador. Se falhar no meio, tenta de novo na próxima abertura.
 */
export async function carryLocalToHub(hub: OfficeApi, local: OfficeApi): Promise<number> {
  let carried = 0;
  try {
    if (localStorage.getItem(CARRIED_KEY)) return 0;
    const mine = await local.list();
    if (mine.offices.length) {
      const there = new Set((await hub.list()).offices.map((o) => o.id));
      const wasEmpty = there.size === 0;
      for (const office of mine.offices) {
        if (there.has(office.id)) continue;
        const saved = await local.load(office.id);
        const doc = saved?.doc;
        if (!doc || doc.id !== office.id || typeof doc.name !== 'string') continue;
        const result = await hub.save(doc as unknown as OfficeDoc, 0);
        if (result.ok) carried += 1;
      }
      // Central vazia: o andar que estava aberto continua sendo o que abre.
      if (wasEmpty && carried && mine.activeId) await hub.setActive(mine.activeId).catch(() => undefined);
      // O prédio (ordem dos andares e regras) vem junto se a central ainda não tem o dela.
      // Vale também quando uma tentativa anterior parou no meio, depois de levar os andares.
      const building = await local.loadBuilding();
      if (building && !(await hub.loadBuilding())) await hub.saveBuilding(building.doc, 0);
    }
    localStorage.setItem(CARRIED_KEY, new Date().toISOString());
  } catch {
    // Central ou navegador recusou agora: nada foi apagado; tenta de novo na próxima abertura.
  }
  return carried;
}

/** Procura a central. Sem resposta em pouco tempo, cai para o modo local. */
export async function connectApi(): Promise<OfficeApi> {
  try {
    const health = await request<HealthResponse>(API.health, {}, 1500);
    if (health?.ok && health.name === 'aioffice-hub') {
      const hub = hubApi(Array.isArray(health.features) ? health.features : [], typeof health.version === 'string' ? health.version : undefined);
      await carryLocalToHub(hub, localApi());
      return hub;
    }
  } catch {
    // Central desligada: segue no modo local.
  }
  return localApi();
}
