import { describe, expect, it } from 'vitest';
import type { AgentSnapshot, AgentStatus } from '@aioffice3/protocol';
import {
  directoryLines, emptyBuilding, floorCount, floorLabel, MODEL_BUILDING, movedFloor, withFloorAt, packBuilding, placeAgents, placeLabel, readBuilding, readBuildingFile, reconcile, roomsOf, roomTags,
  spotKey, spotStats, spots, withFloorDoc, withFloorUse, withoutFloor, withPin, type BuildingDoc,
} from './building.ts';

const agent = (id: string, status: AgentStatus, project?: string): AgentSnapshot => ({
  id, key: { provider: 'demo', account: 'demo', agent: id, session: id }, name: id, provider: 'demo', status, statusSince: 0, capabilities: ['observe'], appearanceSeed: 1, lastSeq: 0,
  ...(project ? { projectId: project, projectName: `Projeto ${project}` } : {}),
});

const ground = {
  id: 'terreo', name: 'Térreo', rooms: [
    { id: 'rec', name: 'Recepção', role: 'reception', area: [0, 0, 4, 4] },
    { id: 'copa', name: 'Copa', role: 'cafe' },
    { id: 'geral', name: 'Sala geral', role: 'general' },
  ],
};
const upper = {
  id: 'cima', name: 'Projetos', rooms: [
    { id: 'p1', name: 'Sala 1', role: 'project', projectId: 'loja' },
    { id: 'p2', name: 'Sala 2', role: 'project' },
    { id: 'p3', name: 'Sala 3', role: 'project' },
  ],
};
const building = (): BuildingDoc => withFloorDoc(withFloorDoc(emptyBuilding(), ground), upper);

describe('ler o prédio', () => {
  it('ignora sala fora do formato e repetida', () => {
    const rooms = roomsOf({ rooms: [{ id: 'a', name: ' A ', role: 'cafe' }, { id: 'a', name: 'B', role: 'cafe' }, { id: 'b b', role: 'cafe' }, { id: 'c', role: 'spa' }, 7, { id: 'd', role: 'lounge', projectId: 'x' }] });
    expect(rooms).toEqual([{ id: 'a', name: 'A', role: 'cafe' }, { id: 'd', name: 'Lounge', role: 'lounge' }]);
    expect(roomsOf({ rooms: [{ id: 'a', name: 'Projeto A', role: 'project', named: true }, { id: 'b', name: 'B', role: 'cafe', named: 'x' }] })).toEqual([{ id: 'a', name: 'Projeto A', role: 'project', named: true }, { id: 'b', name: 'B', role: 'cafe' }]);
    expect(roomsOf({})).toEqual([]);
    expect(roomsOf(null)).toEqual([]);
  });

  it('recusa o que não é prédio e limpa o que veio sujo', () => {
    expect(readBuilding(null)).toBeNull();
    expect(readBuilding({ schemaVersion: 2, floors: [] })).toBeNull();
    const b = readBuilding({
      schemaVersion: 1, name: '  Sede  ', waitInReception: false,
      floors: [{ officeId: 'a', name: 'A', role: 'project', projectId: 'loja' }, { officeId: 'a', name: 'de novo' }, { officeId: 'Ruim!' }, { officeId: 'b', role: 'cafe', projectId: 'x' }],
      pins: { ana: { floorId: 'a' }, bia: { floorId: 'a', roomId: 'x y' }, caio: 3 },
    });
    expect(b?.name).toBe('Sede');
    expect(b?.waitInReception).toBe(false);
    expect(b?.floors.map((f) => [f.officeId, f.role, f.projectId])).toEqual([['a', 'project', 'loja'], ['b', 'cafe', undefined]]);
    expect(b?.pins).toEqual({ ana: { floorId: 'a' } });
  });

  it('passa por gravar e ler sem perder nada', () => {
    const b = withPin(building(), 'ana', { floorId: 'cima', roomId: 'p2' });
    expect(readBuilding(JSON.parse(JSON.stringify(b)))).toEqual(b);
  });
});

describe('andares', () => {
  it('reconcilia com os escritórios que existem', () => {
    const saved = withPin(building(), 'ana', { floorId: 'cima', roomId: 'p2' });
    const b = reconcile(saved, [{ id: 'terreo', name: 'Entrada' }, { id: 'novo', name: 'Novo' }]);
    expect(b.floors.map((f) => f.officeId)).toEqual(['terreo', 'novo']);
    expect(b.floors[0].name).toBe('Entrada');
    expect(b.floors[0].rooms).toHaveLength(3);
    expect(b.pins).toEqual({});
    expect(reconcile(null, [{ id: 'x', name: '' }]).floors).toEqual([{ officeId: 'x', name: 'Andar', rooms: [], role: 'general' }]);
  });

  it('sobe, desce, tira e renomeia', () => {
    const b = building();
    expect(movedFloor(b, 'terreo', 1).floors.map((f) => f.officeId)).toEqual(['cima', 'terreo']);
    expect(movedFloor(b, 'terreo', -1)).toBe(b);
    expect(movedFloor(b, 'nada', 1)).toBe(b);
    expect(withoutFloor(b, 'cima').floors.map((f) => f.officeId)).toEqual(['terreo']);
    expect(withFloorDoc(b, { ...upper, name: 'Times' }).floors[1].name).toBe('Times');
    expect(floorLabel(0)).toBe('Térreo');
    expect(floorLabel(2)).toBe('2º andar');
    expect(placeLabel(b, { floorId: 'cima', roomId: 'p2' })).toBe('1º andar · Sala 2');
    expect(placeLabel(b, { floorId: 'sumiu' })).toBe('');
  });

  it('apagar uma sala solta quem estava fixado nela', () => {
    const b = withPin(building(), 'ana', { floorId: 'cima', roomId: 'p2' });
    const after = withFloorDoc(b, { ...upper, rooms: upper.rooms.filter((r) => r.id !== 'p2') });
    expect(after.pins).toEqual({});
  });

  it('andar sem salas conta como uma sala com o uso do andar', () => {
    let b = withFloorDoc(emptyBuilding(), { id: 'so', name: 'Único' });
    expect(spots(b)).toEqual([{ floorId: 'so', floorIndex: 0, name: 'Único', role: 'general' }]);
    b = withFloorUse(b, 'so', 'project', 'loja');
    expect(spots(b)[0]).toMatchObject({ role: 'project', projectId: 'loja' });
    b = withFloorUse(b, 'so', 'cafe', 'loja');
    expect(spots(b)[0].projectId).toBeUndefined();
  });

  it('só fixa em lugar que existe', () => {
    const b = building();
    expect(withPin(b, 'ana', { floorId: 'cima', roomId: 'nada' }).pins).toEqual({});
    const pinned = withPin(b, 'ana', { floorId: 'terreo', roomId: 'copa' });
    expect(pinned.pins.ana).toEqual({ floorId: 'terreo', roomId: 'copa' });
    expect(withPin(pinned, 'ana', null).pins).toEqual({});
  });
});

describe('quem fica onde', () => {
  it('segue a ordem das regras', () => {
    const b = withPin(building(), 'fixo', { floorId: 'terreo', roomId: 'copa' });
    const claims = new Map<string, string>();
    const at = placeAgents(b, [
      agent('fixo', 'waiting_user', 'loja'),
      agent('espera', 'waiting_user', 'loja'),
      agent('folga', 'idle', 'loja'),
      agent('loja1', 'working', 'loja'),
      agent('site1', 'working', 'site'),
      agent('site2', 'shell', 'site'),
      agent('solto', 'working'),
      agent('fora', 'offline', 'loja'),
    ], claims);
    expect(at.get('fixo')).toEqual({ floorId: 'terreo', roomId: 'copa', why: 'pin' });
    expect(at.get('espera')).toEqual({ floorId: 'terreo', roomId: 'rec', why: 'waiting' });
    expect(at.get('folga')).toEqual({ floorId: 'terreo', roomId: 'copa', why: 'break' });
    expect(at.get('loja1')).toEqual({ floorId: 'cima', roomId: 'p1', why: 'project' });
    expect(at.get('site1')).toEqual({ floorId: 'cima', roomId: 'p2', why: 'project' });
    expect(at.get('site2')).toEqual(at.get('site1'));
    expect(at.get('solto')).toEqual({ floorId: 'terreo', roomId: 'geral', why: 'unassigned' });
    expect(at.has('fora')).toBe(false);
    expect(claims.get('site')).toBe('cima/p2');
  });

  it('o projeto não troca de sala emprestada quando outro chega, e solta quando sai', () => {
    const b = building();
    const claims = new Map<string, string>();
    placeAgents(b, [agent('z', 'working', 'zeta')], claims);
    expect(claims.get('zeta')).toBe('cima/p2');
    const at = placeAgents(b, [agent('z', 'working', 'zeta'), agent('a', 'working', 'alfa')], claims);
    expect(at.get('z')?.roomId).toBe('p2');
    expect(at.get('a')?.roomId).toBe('p3');
    const full = placeAgents(b, [agent('z', 'working', 'zeta'), agent('a', 'working', 'alfa'), agent('m', 'working', 'mi')], claims);
    expect(full.get('m')).toEqual({ floorId: 'terreo', roomId: 'geral', why: 'general' });
    placeAgents(b, [agent('a', 'working', 'alfa')], claims);
    expect([...claims.keys()]).toEqual(['alfa']);
  });

  it('respeita a regra da recepção desligada e a falta de recepção', () => {
    const off = { ...building(), waitInReception: false };
    expect(placeAgents(off, [agent('e', 'waiting_user', 'loja')], new Map()).get('e')?.roomId).toBe('p1');
    const noReception = withFloorDoc(emptyBuilding(), upper);
    expect(placeAgents(noReception, [agent('e', 'waiting_user', 'loja')], new Map()).get('e')?.roomId).toBe('p1');
    expect(placeAgents(noReception, [agent('s', 'idle')], new Map()).get('s')).toEqual({ floorId: 'cima', roomId: 'p1', why: 'unassigned' });
    expect(placeAgents(emptyBuilding(), [agent('s', 'idle')], new Map()).size).toBe(0);
  });

  it('num andar sem salas todos ficam no andar', () => {
    const b = withFloorDoc(emptyBuilding(), { id: 'so', name: 'Único' });
    const at = placeAgents(b, [agent('a', 'working', 'loja'), agent('b', 'waiting_user')], new Map());
    expect(at.get('a')).toEqual({ floorId: 'so', why: 'general' });
    expect(at.get('b')).toEqual({ floorId: 'so', why: 'unassigned' });
  });

  it('a mesma lista dá sempre o mesmo resultado', () => {
    const b = withFloorDoc(building(), { ...ground, rooms: [...ground.rooms, { id: 'lounge', name: 'Lounge', role: 'lounge' }] });
    const list = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => agent(id, 'idle'));
    const first = placeAgents(b, list, new Map());
    expect(placeAgents(b, [...list].reverse(), new Map())).toEqual(first);
    expect(new Set([...first.values()].map((p) => p.roomId)).size).toBe(2);
  });

  it('conta por sala e diz o projeto que ocupa', () => {
    const b = building();
    const claims = new Map<string, string>();
    const list = [agent('espera', 'waiting_user', 'loja'), agent('loja1', 'working', 'loja'), agent('site1', 'working', 'site')];
    const at = placeAgents(b, list, claims);
    const stats = spotStats(b, list, at, claims);
    expect(stats.get(spotKey({ floorId: 'terreo', roomId: 'rec' }))).toEqual({ count: 1, waiting: 1 });
    expect(stats.get('cima/p1')).toEqual({ count: 1, waiting: 0, project: 'Projeto loja' });
    expect(roomTags(b, 'cima', stats)).toEqual([
      { roomId: 'p1', count: 1, waiting: false, project: 'Projeto loja' },
      { roomId: 'p2', count: 1, waiting: false, project: 'Projeto site' },
      { roomId: 'p3', count: 0, waiting: false },
    ]);
    expect(roomTags(b, 'terreo', stats)[0]).toEqual({ roomId: 'rec', count: 1, waiting: true });
  });
});

describe('quadro de andares e ordem', () => {
  it('lista do andar mais alto para o térreo, com a contagem de cada um', () => {
    const b = building();
    const agents = [agent('a', 'working', 'loja'), agent('b', 'idle'), agent('c', 'waiting_user', 'loja')];
    const claims = new Map<string, string>();
    const stats = spotStats(b, agents, placeAgents(b, agents, claims), claims);
    expect(directoryLines(b, 'terreo', stats)).toEqual([
      { label: '1º andar', name: 'Projetos', here: false, count: 1 },
      { label: 'Térreo', name: 'Térreo', here: true, count: 2 },
    ]);
    expect(floorCount(b.floors[0]!, stats)).toEqual({ count: 2, waiting: 1 });
  });

  it('põe um andar numa posição sem perder nenhum', () => {
    const b = withFloorDoc(building(), { id: 'novo', name: 'Novo' });
    expect(withFloorAt(b, 'novo', 0).floors.map((f) => f.officeId)).toEqual(['novo', 'terreo', 'cima']);
    expect(withFloorAt(b, 'terreo', 99).floors.map((f) => f.officeId)).toEqual(['cima', 'novo', 'terreo']);
    expect(withFloorAt(b, 'novo', 2)).toBe(b);
    expect(withFloorAt(b, 'nao-existe', 0)).toBe(b);
  });

  it('o prédio modelo começa pelo térreo com recepção', () => {
    expect(MODEL_BUILDING[0]?.template).toBe('terreo');
    expect(MODEL_BUILDING.length).toBeGreaterThan(1);
  });
});

describe('arquivo do prédio inteiro', () => {
  const docs = new Map<string, Record<string, unknown>>([['terreo', ground], ['cima', upper]]);

  it('vai e volta com os andares na ordem, sem levar os agentes fixados', () => {
    const b = withFloorUse(withPin(building(), 'a1', { floorId: 'terreo', roomId: 'copa' }), 'cima', 'general');
    const file = packBuilding(b, docs);
    expect(file).not.toBeNull();
    const text = JSON.stringify(file);
    expect(text).not.toContain('a1');
    const back = readBuildingFile(JSON.parse(text));
    expect(back?.floors.map((f) => f.id)).toEqual(['terreo', 'cima']);
    expect(back?.floors[1].doc).toEqual(upper);
    expect(back?.waitInReception).toBe(true);
  });

  it('guarda o uso e o dono do andar sem salas', () => {
    const b = withFloorUse(withFloorDoc(emptyBuilding(), { id: 'solo', name: 'Solo' }), 'solo', 'project', 'loja');
    const file = packBuilding(b, new Map([['solo', { id: 'solo', name: 'Solo' }]]));
    expect(readBuildingFile(JSON.parse(JSON.stringify(file)))?.floors[0]).toMatchObject({ role: 'project', projectId: 'loja' });
  });

  it('não monta o arquivo se faltar o documento de um andar', () => {
    expect(packBuilding(building(), new Map([['terreo', ground]]))).toBeNull();
    expect(packBuilding(emptyBuilding(), docs)).toBeNull();
  });

  it('recusa o que não é arquivo de prédio e descarta andar fora do formato', () => {
    expect(readBuildingFile(null)).toBeNull();
    expect(readBuildingFile({ kind: 'outro', version: 1, floors: [] })).toBeNull();
    expect(readBuildingFile({ kind: 'aioffice-building', version: 2, floors: [{ id: 'a', doc: { name: 'A' } }] })).toBeNull();
    expect(readBuildingFile({ kind: 'aioffice-building', version: 1, floors: [{ id: 'a', doc: 'x' }, 7] })).toBeNull();
    const ok = readBuildingFile({ kind: 'aioffice-building', version: 1, floors: [{ id: 'a', doc: 'x' }, { id: 'b', role: 'zzz', projectId: 'p', doc: { name: 'B' } }] });
    expect(ok?.floors).toEqual([{ id: 'b', role: 'general', doc: { name: 'B' } }]);
    expect(ok?.name).toBe('Meu prédio');
  });

  it('lê no máximo o limite de andares', () => {
    const floors = Array.from({ length: 40 }, (_, i) => ({ id: `f${i}`, doc: { name: `F${i}` } }));
    expect(readBuildingFile({ kind: 'aioffice-building', version: 1, floors })?.floors).toHaveLength(24);
  });
});
