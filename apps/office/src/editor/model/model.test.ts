import { describe, expect, it } from 'vitest';
import { CATALOG, SHOP } from './catalog.ts';
import { History } from './history.ts';
import { STARTERS, STYLES } from './presets.ts';
import { addWall, applyStyle, canHang, canPlace, captureStyle, childrenOf, isStyle, nearestFree, nearestHang, parseScene, removeById, resize, rotateWithChildren, smartRot, wallFrame, type FloorItem, type OfficeScene, type WallItem } from './scene.ts';

const item = (catalogId: string, x: number, z: number, rot: 0 | 1 | 2 | 3 = 0): FloorItem => ({ id: `${catalogId}-${x}-${z}`, catalogId, x, z, rot });
const empty = () => STARTERS[0].build(STYLES[0]);
const withItems = (...items: FloorItem[]): OfficeScene => ({ ...empty(), items });

describe('plantas prontas', () => {
  for (const st of STARTERS) for (const style of STYLES) {
    it(`${st.id} em ${style.id}: tudo cabe e o arquivo abre de novo`, () => {
      const s = st.build(style);
      expect(s.items.filter((i) => !canPlace(s, i)).map((i) => `${i.catalogId}@${i.x},${i.z}`)).toEqual([]);
      expect(s.wallItems.filter((i) => !canHang(s, i)).map((i) => `${i.catalogId}@${i.wallId}:${i.at}`)).toEqual([]);
      expect(parseScene(JSON.parse(JSON.stringify(s)))).toEqual(s);
    });
  }
});

describe('móveis', () => {
  it('recusa sobreposição, saída da sala e enfeite sem apoio', () => {
    const s = withItems(item('desk_standard', 2, 2));
    expect(canPlace(s, item('sofa_2', 4, 3))).toBe(false);
    expect(canPlace(s, item('sofa_2', 6, 2))).toBe(true);
    expect(canPlace(s, item('sofa_2', 14, 2))).toBe(false);
    expect(canPlace(s, item('mug', 3, 3))).toBe(true);
    expect(canPlace(s, item('mug', 8, 8))).toBe(false);
    expect(canPlace(s, item('rug_rect', 1, 1))).toBe(true);
  });
  it('quatro giros devolvem mesa e enfeites ao mesmo lugar', () => {
    let group = [item('meeting_table_6', 4, 4), item('mug', 9, 4), item('books', 4, 6)];
    const start = structuredClone(group);
    for (let i = 0; i < 4; i++) {
      group = rotateWithChildren(group[0], group.slice(1));
      expect(childrenOf(group, group[0])).toHaveLength(2);
    }
    expect(group).toEqual(start);
  });
  it('apagar a mesa leva o que está em cima', () => {
    const desk = item('desk_standard', 2, 2);
    expect(removeById(withItems(desk, item('mug', 3, 3), item('stool', 9, 9)), desk.id).items.map((i) => i.catalogId)).toEqual(['stool']);
  });
  it('cadeira vira para a mesa e móvel encostado dá as costas para a parede', () => {
    const s = withItems(item('desk_standard', 4, 2));
    expect(smartRot(s, item('chair_ergonomic', 5, 4))).toBe(2);
    expect(smartRot(s, item('chair_ergonomic', 2, 2))).toBe(1);
    expect(smartRot(s, item('sofa_2', 14, 6))).toBe(3);
  });
  it('acha a vaga livre mais próxima', () => {
    const s = withItems(item('desk_standard', 4, 4));
    const got = nearestFree(s, item('sofa_2', 4, 4))!;
    expect(canPlace(s, got)).toBe(true);
  });
});

describe('paredes', () => {
  it('a normal das paredes externas aponta para dentro', () => {
    const s = empty();
    for (const w of s.walls) {
      const f = wallFrame(w);
      const x = f.ox + f.ux * f.length / 2 + f.nx, z = f.oz + f.uz * f.length / 2 + f.nz;
      expect(x > 0 && x < s.size.w / 2 && z > 0 && z < s.size.d / 2).toBe(true);
    }
  });
  it('não atravessa móvel e bloqueia móvel novo', () => {
    const s = withItems(item('desk_standard', 4, 4));
    expect(addWall(s, [6, 0], [6, 10], 'solid')).toBeNull();
    const ok = addWall(s, [8, 0], [8, 10], 'solid')!;
    expect(canPlace(ok, item('sofa_2', 7, 5))).toBe(false);
    expect(canPlace(ok, item('sofa_2', 8, 5))).toBe(true);
  });
  it('externa não se apaga; divisória some com os quadros dela', () => {
    const s = addWall(empty(), [8, 0], [8, 10], 'solid')!;
    const id = s.walls.at(-1)!.id;
    const q: WallItem = { id: 'q', catalogId: 'poster', wallId: id, side: 1, at: 2, y: 1.7 };
    const after = removeById({ ...s, wallItems: [...s.wallItems, q] }, id);
    expect(after.wallItems.some((i) => i.id === 'q')).toBe(false);
    expect(removeById(s, 'n')).toBe(s);
  });
  it('redimensionar não perde nada em silêncio', () => {
    const s = withItems(item('desk_standard', 12, 2));
    expect(resize(s, 14, 14)).toBe('item');
    expect(resize(s, 60, 14)).toBe('limite');
    const big = resize(s, 20, 18) as OfficeScene;
    expect(big.walls.find((w) => w.id === 'e')!.a).toEqual([20, 0]);
    // a porta da parede oeste continua no mesmo ponto do escritório
    expect(big.wallItems[0].at).toBe(s.wallItems[0].at + 2);
  });
  it('pendura em vaga livre', () => {
    const s = empty();
    const w: WallItem = { id: 'j', catalogId: 'window_large', wallId: 'n', side: 1, at: 4, y: 1.65 };
    const s2 = { ...s, wallItems: [...s.wallItems, w] };
    const got = nearestHang(s2, { ...w, id: 'k' })!;
    expect(got.wallId).toBe('n');
    expect(canHang(s2, got)).toBe(true);
  });
});

describe('estilo', () => {
  it('trocar de estilo preserva a planta', () => {
    const s = STARTERS[3].build(STYLES[0]);
    const t = applyStyle(s, STYLES[1]);
    expect(t.items).toBe(s.items);
    const spots = (d: OfficeScene) => d.wallItems.map(({ id, catalogId, wallId, side, at, y }) => ({ id, catalogId, wallId, side, at, y }));
    expect(spots(t)).toEqual(spots(s));
    expect(t.patches.map(({ x, z, w, d }) => [x, z, w, d])).toEqual(s.patches.map(({ x, z, w, d }) => [x, z, w, d]));
    expect(t.patches.map((p) => p.floor)).toEqual([STYLES[1].areas!.hard, STYLES[1].areas!.soft]);
    expect(t.walls.find((w) => w.id === 'n')!.paint).toEqual(STYLES[1].walls.n);
  });
  it('letreiro acompanha o estilo, menos quando a cor foi escolhida à mão', () => {
    const s = STARTERS[3].build(STYLES[0]), sign = (d: OfficeScene) => d.wallItems.find((i) => i.sign)!.sign!.tint;
    expect(sign(applyStyle(s, STYLES[1]))).toBe(STYLES[1].sign);
    const mine = { ...s, wallItems: s.wallItems.map((i) => (i.sign ? { ...i, sign: { ...i.sign, tint: '#123456' } } : i)) };
    expect(sign(applyStyle(mine, STYLES[1]))).toBe('#123456');
  });
  it('estilo próprio guarda as cores da tela', () => {
    const s = empty();
    const pink = { ...s, walls: s.walls.map((w) => (w.id === 'n' ? { ...w, paint: { ...w.paint, color: '#ff77aa' } } : w)) };
    const mine = captureStyle(pink, 'Meu');
    expect(isStyle(mine)).toBe(true);
    expect(applyStyle(empty(), mine).walls.find((w) => w.id === 'n')!.paint.color).toBe('#ff77aa');
  });
});

describe('arquivo e histórico', () => {
  it('recusa arquivo inválido ou com conteúdo ativo', () => {
    const s = JSON.parse(JSON.stringify(empty()));
    expect(parseScene(null)).toBeNull();
    expect(parseScene({ ...s, items: [{ id: 'a', catalogId: 'toString', x: 0, z: 0, rot: 0 }] })).toBeNull();
    expect(parseScene({ ...s, assets: { a: { name: 'x', dataUrl: 'https://exemplo.com/x.png', w: 1, h: 1 } } })).toBeNull();
    expect(parseScene({ ...s, floor: { finish: 'madeira', color: 'red', color2: '#000000' } })).toBeNull();
    expect(parseScene({ ...s, walls: s.walls.slice(1) })).toBeNull();
  });
  it('desfaz, refaz e junta arrastes do mesmo controle', () => {
    const h = new History(0);
    h.commit(1, 'cor', 0); h.commit(2, 'cor', 100); h.commit(3, '', 200);
    h.undo(); expect(h.present).toBe(2);
    h.undo(); expect(h.present).toBe(0);
    h.redo(); expect(h.present).toBe(2);
  });
  it('catálogo coerente', () => {
    for (const d of SHOP) if (d.mount === 'wall') expect(d.wall && d.hang, d.id).toBeTruthy();
    expect(Object.keys(CATALOG).length).toBe(SHOP.length + 1);
  });
});
