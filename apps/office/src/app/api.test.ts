import { beforeEach, describe, expect, it } from 'vitest';
import { carryLocalToHub, type LoadedOffice, type OfficeApi, type OfficeList } from './api.ts';

/** Guarda escritórios e prédio na memória, com o mínimo que a passagem para a central usa. */
function fakeApi(link: 'hub' | 'local', offices: Record<string, Record<string, unknown>> = {}, activeId: string | null = null): OfficeApi & { docs: Map<string, LoadedOffice>; active: string | null; building: LoadedOffice | null; failSave: boolean } {
  const docs = new Map<string, LoadedOffice>(Object.entries(offices).map(([id, doc]) => [id, { doc, revision: 1 }]));
  const never = (): never => {
    throw new Error('não usado');
  };
  const api = {
    link, docs, active: activeId, building: null as LoadedOffice | null, failSave: false,
    async list(): Promise<OfficeList> {
      return { offices: [...docs].map(([id, o]) => ({ id, name: String(o.doc.name) })), activeId: api.active };
    },
    async load(id: string) {
      return docs.get(id) ?? null;
    },
    async save(doc: { id: string }, baseRevision: number) {
      if (api.failSave) throw new Error('central fora do ar');
      if (docs.has(doc.id) && baseRevision === 0) return { ok: false as const, conflict: true as const, revision: 1 };
      docs.set(doc.id, { doc: doc as unknown as Record<string, unknown>, revision: baseRevision + 1 });
      return { ok: true as const, revision: baseRevision + 1 };
    },
    async setActive(id: string) {
      api.active = id;
    },
    async loadBuilding() {
      return api.building;
    },
    async saveBuilding(doc: Record<string, unknown>, baseRevision: number) {
      api.building = { doc, revision: baseRevision + 1 };
      return { ok: true as const, revision: baseRevision + 1 };
    },
    loadActive: never, remove: never, agents: never, timeline: never, sendCommand: never, receipt: never,
  };
  return api as unknown as ReturnType<typeof fakeApi>;
}

describe('primeira vez com a central ligada', () => {
  beforeEach(() => {
    const kept = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    };
  });

  it('leva os andares do navegador para a central vazia, com o prédio e o andar aberto', async () => {
    const local = fakeApi('local', { terreo: { id: 'terreo', name: 'Térreo' }, andar2: { id: 'andar2', name: '2º andar' } }, 'andar2');
    local.building = { doc: { floors: ['terreo', 'andar2'] }, revision: 4 };
    const hub = fakeApi('hub');
    expect(await carryLocalToHub(hub, local)).toBe(2);
    expect([...hub.docs.keys()]).toEqual(['terreo', 'andar2']);
    expect(hub.active).toBe('andar2');
    expect(hub.building?.doc).toEqual({ floors: ['terreo', 'andar2'] });
    // Nada sai do navegador, e a passagem acontece uma vez só.
    expect(local.docs.size).toBe(2);
    hub.docs.clear();
    expect(await carryLocalToHub(hub, local)).toBe(0);
    expect(hub.docs.size).toBe(0);
  });

  it('central que já tem andares: só acrescenta os que faltam e não mexe no prédio dela', async () => {
    const local = fakeApi('local', { terreo: { id: 'terreo', name: 'Térreo do navegador' }, extra: { id: 'extra', name: 'Extra' } }, 'extra');
    local.building = { doc: { floors: ['extra'] }, revision: 1 };
    const hub = fakeApi('hub', { terreo: { id: 'terreo', name: 'Térreo da central' } }, 'terreo');
    hub.building = { doc: { floors: ['terreo'] }, revision: 7 };
    expect(await carryLocalToHub(hub, local)).toBe(1);
    expect(hub.docs.get('terreo')?.doc.name).toBe('Térreo da central');
    expect(hub.docs.has('extra')).toBe(true);
    expect(hub.active).toBe('terreo');
    expect(hub.building).toEqual({ doc: { floors: ['terreo'] }, revision: 7 });
  });

  it('se a central falha no meio, tenta de novo na próxima abertura', async () => {
    const local = fakeApi('local', { terreo: { id: 'terreo', name: 'Térreo' } }, 'terreo');
    const hub = fakeApi('hub');
    hub.failSave = true;
    expect(await carryLocalToHub(hub, local)).toBe(0);
    hub.failSave = false;
    expect(await carryLocalToHub(hub, local)).toBe(1);
    expect(hub.docs.has('terreo')).toBe(true);
  });

  it('tentativa que parou depois de levar os andares ainda leva o prédio', async () => {
    const local = fakeApi('local', { terreo: { id: 'terreo', name: 'Térreo' } }, 'terreo');
    local.building = { doc: { floors: ['terreo'], waitInReception: true }, revision: 2 };
    // A aba fechou no meio: o andar já está na central, o prédio ainda não.
    const hub = fakeApi('hub', { terreo: { id: 'terreo', name: 'Térreo' } }, 'terreo');
    expect(await carryLocalToHub(hub, local)).toBe(0);
    expect(hub.building?.doc).toEqual({ floors: ['terreo'], waitInReception: true });
  });

  it('navegador sem nada gravado não cria nada na central', async () => {
    const hub = fakeApi('hub');
    expect(await carryLocalToHub(hub, fakeApi('local'))).toBe(0);
    expect(hub.docs.size).toBe(0);
    expect(hub.building).toBeNull();
  });
});
