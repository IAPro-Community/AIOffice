import { CATALOG, CATEGORIES, SHOP, type Category } from '../model/catalog.ts';
import { isolatedRooms } from '../model/crew.ts';
import { STARTERS, STYLES } from '../model/presets.ts';
import { ROLES, ROOM_SIZES, roleOf, roomColor, roomName, type Partition } from '../model/rooms.ts';
import {
  captureStyle, FLOOR_FINISHES, heightOf, resize, signTint, NAME_MAX, ROOM_NAME_MAX, uid, WALL_FINISHES,
  type FloorFinish, type FloorPaint, type OfficeScene, type OfficeStyle, type Palette, type Room, type SignFinish, type SignProps, type TimeOfDay, type WallFinish, type WallItem, type WallPaint, type WayLine,
} from '../model/scene.ts';
import { autoRows, plateRoom } from '../model/wayfind.ts';
import { drawPlan } from '../view/plan2d.ts';
import { FONTS, hasFlatBackground, importImage } from '../view/signs.ts';
import { floorSurface, mixHex, wallSurface } from '../view/textures.ts';
import { tileOf, tilesFor, type Tile } from '../view/tiles.ts';
import type { App, Tab } from './app.ts';
import { h, icon } from './dom.ts';

export const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'estilo', name: 'Estilo', icon: 'palette' },
  { id: 'planta', name: 'Planta', icon: 'map' },
  { id: 'salas', name: 'Salas', icon: 'door-open' },
  { id: 'moveis', name: 'Móveis', icon: 'sofa' },
  { id: 'pintura', name: 'Paredes', icon: 'paint-roller' },
  { id: 'logo', name: 'Logo', icon: 'image-plus' },
];
const WALL_NAMES: Record<WallFinish, string> = { lisa: 'Lisa', faixa: 'Bicolor', tijolo: 'Tijolo', ripado: 'Ripado', concreto: 'Concreto', azulejo: 'Azulejo', listras: 'Listras' };
const FLOOR_NAMES: Record<FloorFinish, string> = { madeira: 'Madeira', porcelanato: 'Cerâmica', cimento: 'Cimento', carpete: 'Carpete', xadrez: 'Xadrez', neon: 'Neon' };
/** Ponto de partida de cada piso, para a troca já nascer bonita. */
const FLOOR_START: Record<FloorFinish, [string, string]> = { madeira: ['#a9764a', '#80552f'], porcelanato: ['#e8e4da', '#cbc5b7'], cimento: ['#a8a59f', '#86837d'], carpete: ['#4a546a', '#39415a'], xadrez: ['#efeae0', '#2c2e38'], neon: ['#1b2036', '#2f6bff'] };
/** Nestes acabamentos a segunda cor é só a sombra da primeira. */
const SHADED = ['ripado', 'listras', 'concreto', 'madeira', 'porcelanato', 'cimento', 'carpete'];
const shaded = (finish: string, color: string): { color2?: string } => (SHADED.includes(finish) ? { color2: mixHex(color, -0.22) } : {});
const SHELL_NAMES: Record<string, string> = { n: 'Parede do fundo', e: 'Parede da direita', s: 'Parede da frente', w: 'Parede da esquerda' };
const SWATCHES = ['#f4efe6', '#d9d4c7', '#9fa6b2', '#3b4152', '#171a26', '#a9563c', '#d9734e', '#e8b23e', '#8ea584', '#2f7f6b', '#2f6bb0', '#19bcd8', '#6a4bb0', '#d6457f'];
const SIGN_FINISH: { id: SignFinish; name: string }[] = [{ id: 'neon', name: 'Neon' }, { id: 'relevo', name: 'Relevo' }, { id: 'placa', name: 'Placa' }, { id: 'adesivo', name: 'Adesivo' }];

export class Panels {
  private cat: Category | 'todos' = 'todos';
  private query = '';
  private allWalls = false;
  private thumbs = new Map<string, string>();
  private thumbKey = '';
  private signDraft: SignProps = { finish: 'neon', width: 2.6, text: 'MEU TIME', font: 'forte' };
  private busy = '';

  constructor(private readonly app: App) {}

  render(): HTMLElement[] {
    return ({ planta: () => this.planta(), salas: () => this.salas(), moveis: () => this.moveis(), pintura: () => this.pintura(), logo: () => this.logo(), estilo: () => this.estilo() })[this.app.tab]();
  }
  private head(title: string, hint = ''): HTMLElement { return h('header', { class: 'p-head' }, h('h2', {}, title), hint && h('p', { class: 'hint' }, hint)); }
  private section(title: string, ...kids: (Node | false | null | Node[])[]): HTMLElement { return h('section', { class: 'sec' }, h('h3', {}, title), ...kids); }

  // ------------------------------------------------------------ peças de interface

  private color(id: string, label: string, value: string, set: (v: string, soft: boolean) => void, swatches = true): HTMLElement {
    const input = h('input', { type: 'color', value, 'data-k': id, 'aria-label': label, oninput: () => { chip.style.background = input.value; set(input.value, true); }, onchange: () => set(input.value, false) });
    const chip = h('span', { class: 'chip', style: { background: value } }, input);
    return h('div', { class: 'color' }, h('label', { class: 'row' }, h('span', {}, label), chip),
      swatches && h('div', { class: 'swatches' }, SWATCHES.map((c, i) => h('button', { type: 'button', class: 'sw', 'data-k': `${id}${i}`, style: { background: c }, 'aria-label': `${label}: cor ${i + 1}`, 'aria-pressed': c === value.toLowerCase() ? 'true' : 'false', onclick: () => set(c, false) }))));
  }
  private seg<T extends string>(id: string, label: string, opts: { id: T; name: string }[], value: T | undefined, set: (v: T) => void): HTMLElement {
    return h('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map((o) => h('button', { type: 'button', 'data-k': `${id}${o.id}`, 'aria-pressed': String(o.id === value), onclick: () => set(o.id) }, o.name)));
  }
  private range(id: string, label: string, value: number, min: number, max: number, step: number, unit: string, set: (v: number, soft: boolean) => void): HTMLElement {
    const fmt = (v: number): string => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unit}`;
    const out = h('output', {}, fmt(value)), i = h('input', { type: 'range', min, max, step, value, 'data-k': id, 'aria-label': label, oninput: () => { out.textContent = fmt(+i.value); set(+i.value, true); }, onchange: () => set(+i.value, false) });
    return h('label', { class: 'range' }, h('span', { class: 'row' }, h('span', {}, label), out), i);
  }
  private surface(kind: 'wall' | 'floor', p: { finish: string; color: string; color2: string; tile?: string }): HTMLElement {
    const s = kind === 'wall' ? wallSurface(p as WallPaint) : floorSurface(p as FloorPaint), src = s.map.image as HTMLCanvasElement;
    const c = h('canvas', { width: 64, height: 44, 'aria-hidden': 'true' }), g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    if (p.finish === 'faixa') g.drawImage(src, 0, 60, 32, 64, 0, 0, 64, 44); else { const w = Math.min(64, src.width), hh = Math.min(44, src.height); g.drawImage(src, 0, 0, w, hh, 0, 0, 64, (hh * 64) / w); if (hh < 44) g.drawImage(src, 0, 0, w, hh, 0, (hh * 64) / w, 64, (hh * 64) / w); }
    return c;
  }

  // ------------------------------------------------------------ estilo

  private styleCard(s: OfficeStyle, mine = false): HTMLElement {
    const c = h('canvas', { width: 128, height: 76, 'aria-hidden': 'true' }), g = c.getContext('2d')!;
    g.imageSmoothingEnabled = false;
    const w = wallSurface(s.walls.n).map.image as HTMLCanvasElement, w2 = wallSurface(s.walls.e).map.image as HTMLCanvasElement, f = floorSurface(s.floor).map.image as HTMLCanvasElement;
    const fill = (src: HTMLCanvasElement, x: number, y: number, ww: number, hh: number, oy = 0): void => { g.save(); g.beginPath(); g.rect(x, y, ww, hh); g.clip(); for (let yy = y - oy; yy < y + hh; yy += src.height) for (let xx = x; xx < x + ww; xx += src.width) g.drawImage(src, xx, yy); g.restore(); };
    fill(w, 0, 0, 88, 48, s.walls.n.finish === 'faixa' ? 72 : 0); fill(w2, 88, 0, 40, 48, s.walls.e.finish === 'faixa' ? 72 : 0); fill(f, 0, 48, 128, 28);
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(88, 0, 40, 48); g.fillRect(0, 47, 128, 2);
    const r = (x: number, y: number, ww: number, hh: number, col: string): void => { g.fillStyle = col; g.fillRect(x, y, ww, hh); };
    r(14, 40, 40, 5, s.palette.wood); r(17, 45, 3, 15, s.palette.metal); r(48, 45, 3, 15, s.palette.metal); r(24, 28, 18, 11, '#151a28'); r(26, 30, 14, 7, s.palette.accent);
    r(66, 44, 46, 12, s.palette.fabric); r(64, 50, 50, 12, s.palette.fabric); r(70, 52, 38, 3, 'rgba(255,255,255,.18)'); r(72, 45, 9, 8, s.palette.accent);
    if (s.walls.n.led) r(0, 3, 88, 2, s.walls.n.led);
    if (s.time === 'night') r(0, 0, 128, 76, 'rgba(14,14,50,.24)');
    if (s.time === 'dusk') r(0, 0, 128, 76, 'rgba(255,120,50,.12)');
    const on = this.app.doc.style.id === s.id;
    return h('div', { class: 'card-wrap' }, h('button', { type: 'button', class: 'card', 'data-k': `st${s.id}`, 'aria-pressed': String(on), onclick: () => this.app.useStyle(s) }, c, h('span', {}, s.name)),
      mine && h('button', { type: 'button', class: 'mini-x', 'aria-label': `Apagar o estilo ${s.name}`, onclick: () => this.app.saveStyles(this.app.myStyles.filter((m) => m.id !== s.id)) }, icon('x')));
  }
  private palette(k: keyof Palette, label: string): HTMLElement {
    const { app } = this, p = app.doc.style.palette;
    return this.color(`pal${k}`, label, p[k], (v, soft) => app.commit({ ...app.doc, style: { ...app.doc.style, palette: { ...app.doc.style.palette, [k]: v } } }, `pal${k}`, soft), false);
  }
  private estilo(): HTMLElement[] {
    const { app } = this;
    const name = h('input', { type: 'text', maxlength: 28, placeholder: 'Nome do estilo', 'aria-label': 'Nome do meu estilo', 'data-k': 'stname' });
    const save = (): void => { const n = name.value.trim() || `Meu estilo ${app.myStyles.length + 1}`; app.saveStyles([...app.myStyles, captureStyle(app.doc, n)]); app.toast(`Estilo "${n}" salvo.`); };
    return [
      this.head('Estilo visual', 'Um clique troca paredes, piso, luz e cores dos móveis. A arrumação fica igual.'),
      h('div', { class: 'cards' }, STYLES.map((s) => this.styleCard(s))),
      app.myStyles.length > 0 && this.section('Meus estilos', h('div', { class: 'cards' }, app.myStyles.map((s) => this.styleCard(s, true)))),
      this.section('Cores do escritório', this.palette('wood', 'Madeira'), this.palette('fabric', 'Estofados'), this.palette('metal', 'Metais'), this.palette('accent', 'Destaque'),
        this.color('back', 'Fundo da cena', app.doc.style.backdrop, (v, soft) => app.commit({ ...app.doc, style: { ...app.doc.style, backdrop: v } }, 'back', soft), false)),
      this.section('Guardar esta combinação', h('form', { class: 'inline', onsubmit: (e: Event) => { e.preventDefault(); save(); } }, name, h('button', { class: 'btn', type: 'submit' }, icon('save'), 'Salvar'))),
    ].filter(Boolean) as HTMLElement[];
  }

  // ------------------------------------------------------------ planta

  private mini(s: OfficeScene): HTMLElement { return drawPlan(s, 128, 76) ?? h('canvas', { width: 128, height: 76, 'aria-hidden': 'true' }); }
  private stepper(label: string, value: number, step: (d: number) => void): HTMLElement {
    return h('div', { class: 'row stepper' }, h('span', {}, label), h('span', { class: 'step' }, h('button', { type: 'button', 'data-k': `${label}-`, 'aria-label': `Diminuir ${label.toLowerCase()}`, onclick: () => step(-1) }, icon('minus')), h('output', {}, `${(value / 2).toLocaleString('pt-BR')} m`), h('button', { type: 'button', 'data-k': `${label}+`, 'aria-label': `Aumentar ${label.toLowerCase()}`, onclick: () => step(1) }, icon('plus'))));
  }
  private planta(): HTMLElement[] {
    const { app } = this, d = app.doc, t = app.tool;
    const size = (w: number, z: number): void => {
      const r = resize(d, w, z);
      if (typeof r !== 'string') { app.commit(r, 'size'); return; }
      app.toast({ limite: 'O tamanho vai de 4 a 24 metros.', item: 'Tem móvel no caminho. Afaste ele antes de encolher.', parede: 'Tem divisória no caminho. Apague ou mude ela antes.', quadro: 'Tem quadro, janela ou logo no caminho dessa parede.', sala: 'Tem sala marcada nesse pedaço. Apague ou mude ela antes.' }[r], 'erro');
    };
    const tool = (kind: 'solid' | 'glass' | 'half', name: string, ico: string): HTMLElement => { const on = t?.type === 'wall' && t.kind === kind; return h('button', { type: 'button', class: 'tile', 'data-k': `tw${kind}`, 'aria-pressed': String(on), onclick: () => app.startTool(on ? null : { type: 'wall', kind }) }, icon(ico), name); };
    return [
      this.head('Planta', 'Comece de um modelo pronto ou do zero e ajuste o tamanho.'),
      h('div', { class: 'cards' }, STARTERS.map((s) => h('button', { type: 'button', class: 'card', 'data-k': `sr${s.id}`, onclick: () => { const { assets, brandId } = d, n = s.build(d.style); app.replaceScene({ ...n, id: d.id, name: d.name, assets, ...(brandId ? { brandId } : {}) }, 'Planta trocada. Se não era isso, use Desfazer.'); } }, this.mini(s.build(STYLES[0])), h('span', {}, s.name, h('small', {}, s.hint))))),
      this.section('Tamanho', this.stepper('Largura', d.size.w, (k) => size(d.size.w + k, d.size.d)), this.stepper('Profundidade', d.size.d, (k) => size(d.size.w, d.size.d + k)),
        this.range('wh', 'Altura das paredes', d.wallHeight, 2.4, 4, 0.1, 'm', (v, soft) => {
          const next = { ...app.doc, wallHeight: v };
          const tall = next.wallItems.some((i) => { const w = next.walls.find((q) => q.id === i.wallId)!, s = i.sign ? 0 : CATALOG[i.catalogId].wall![1]; return i.y + s / 2 > heightOf(next, w); });
          if (tall) { if (!soft) { app.toast('Tem coisa pendurada mais alto que isso.', 'erro'); app.onChange('all'); } return; }
          app.commit(next, 'wh', soft); if (!soft) app.onChange('all');
        })),
      this.section('Puxar divisória', h('div', { class: 'tiles' }, tool('solid', 'Parede', 'brick-wall'), tool('glass', 'Vidro', 'blinds'), tool('half', 'Mureta', 'minus')), h('p', { class: 'hint' }, t?.type === 'wall' ? 'Agora clique no chão e arraste. Esc termina.' : 'Escolha um tipo e arraste no chão para dividir salas.')),
    ];
  }

  // ------------------------------------------------------------ salas

  private salas(): HTMLElement[] {
    const { app } = this, d = app.doc, rooms = d.rooms ?? [], cur = app.room, alone = rooms.length ? isolatedRooms(d) : new Set<string>(), draw = app.tool?.type === 'room';
    const m = (v: number): string => (v / 2).toLocaleString('pt-BR');
    const owner = (id?: string): string => (id ? app.projects.find((p) => p.id === id)?.name ?? 'Projeto de fora da lista' : '');
    const out: (HTMLElement | false)[] = [this.head('Salas', 'Divida o andar em áreas. Cada agente vai para a sala do projeto dele e entra pela porta.')];
    if (cur) out.push(this.roomForm(cur.id, alone.has(cur.id)));
    out.push(rooms.length > 0 && this.section(rooms.length === 1 ? '1 sala' : `${rooms.length} salas`, h('div', { class: 'rooms' }, rooms.map((r) => h('button', { type: 'button', class: 'room', 'data-k': `rm${r.id}`, 'aria-pressed': String(cur?.id === r.id), onclick: () => { app.select(cur?.id === r.id ? null : { kind: 'room', id: r.id }); if (cur?.id !== r.id) app.focusRoom(r.id); } },
      h('i', { style: { background: roomColor(r) } }), h('span', {}, h('b', {}, r.name), alone.has(r.id) ? h('small', { class: 'alone' }, 'Sem passagem') : h('small', {}, [roleOf(r.role).name === r.name ? '' : roleOf(r.role).name, owner(r.projectId), `${m(r.w)} × ${m(r.d)} m`].filter(Boolean).join(' · '))),
      alone.has(r.id) && h('span', { class: 'mark' }, icon('triangle-alert')))))));
    const nw = app.newRoom, set = (p: Partial<typeof nw>): void => { app.newRoom = { ...nw, ...p }; app.onChange('all'); };
    out.push(this.section('Sala nova',
      h('label', { class: 'field' }, h('span', {}, 'Uso'), h('select', { 'data-k': 'nrole', onchange: (e: Event) => set({ role: (e.target as HTMLSelectElement).value as typeof nw.role }) }, ROLES.map((r) => h('option', { value: r.id, ...(r.id === nw.role ? { selected: true } : {}) }, r.name)))),
      h('p', { class: 'hint' }, roleOf(nw.role).hint),
      this.seg<Partition>('nwall', 'Divisórias da sala', [{ id: 'solid', name: 'Parede' }, { id: 'glass', name: 'Vidro' }, { id: 'none', name: 'Sem parede' }], nw.walls, (walls) => set({ walls })),
      h('button', { type: 'button', class: `btn${draw ? '' : ' primary'}`, 'data-k': 'rdraw', 'aria-pressed': String(draw), onclick: () => app.startTool(draw ? null : { type: 'room' }) }, icon(draw ? 'x' : 'square-dashed'), draw ? 'Parar de desenhar' : 'Desenhar no chão'),
      h('p', { class: 'hint' }, draw ? 'Clique no chão e arraste até o tamanho que quer.' : 'Ou escolha um tamanho, e eu acho o lugar:'),
      h('div', { class: 'tiles' }, ROOM_SIZES.map((s) => h('button', { type: 'button', class: 'tile size', 'data-k': `rs${s.id}`, 'aria-label': `Criar sala ${s.id}, ${m(s.w)} por ${m(s.d)} metros`, onclick: () => app.makeRoomSized(s.w, s.d) }, h('b', {}, s.id), h('small', {}, `${m(s.w)} × ${m(s.d)} m`))))));
    return out.filter(Boolean) as HTMLElement[];
  }
  private roomForm(id: string, alone: boolean): HTMLElement {
    const { app } = this, r = app.doc.rooms!.find((k) => k.id === id)!;
    const auto = (role: typeof r.role): Partial<Room> => ({ name: roomName({ ...app.doc, rooms: app.doc.rooms!.filter((k) => k.id !== id) }, role), named: undefined });
    // Grava enquanto digita. Refazer o painel aqui comeria o clique seguinte: só a linha da lista acompanha.
    const write = (p: Partial<Room>): void => { app.patchRoom(id, p, `rn${id}`, true); const row = app.root.querySelector(`[data-k="rm${CSS.escape(id)}"] b`); if (row) row.textContent = p.name!; };
    const name = h('input', { type: 'text', maxlength: ROOM_NAME_MAX, value: r.name, 'data-k': 'rname', onkeydown: leave, oninput: () => { const v = name.value.trim(); if (v) write({ name: v, named: true }); }, onchange: () => { if (!name.value.trim()) { const p = auto(r.role); write(p); name.value = p.name!; } } });
    const opt = (value: string, label: string, on: boolean): HTMLElement => h('option', { value, ...(on ? { selected: true } : {}) }, label);
    const known = !r.projectId || app.projects.some((p) => p.id === r.projectId);
    return h('section', { class: 'sec first' }, h('h3', {}, 'Sala escolhida'),
      alone && h('p', { class: 'warn' }, icon('triangle-alert'), 'Ninguém consegue entrar aqui. Coloque uma porta ou um vão, ou tire o móvel da frente.'),
      h('label', { class: 'field' }, h('span', {}, 'Nome'), name),
      h('p', { class: 'hint' }, r.role === 'project' ? 'É o que aparece nas placas. Vazio, elas mostram o projeto que está na sala.' : 'É o que aparece nas placas da sala.'),
      h('label', { class: 'field' }, h('span', {}, 'Uso'), h('select', { 'data-k': 'rrole', onchange: (e: Event) => {
        // Sala que ainda tem o nome do uso antigo acompanha a troca.
        const role = (e.target as HTMLSelectElement).value as typeof r.role, now = app.doc.rooms!.find((k) => k.id === id)!, old = roleOf(now.role).name, follows = !now.named && (now.name === old || now.name.startsWith(`${old} `));
        app.patchRoom(id, { role, ...(follows ? auto(role) : {}) });
      } }, ROLES.map((k) => opt(k.id, k.name, k.id === r.role)))),
      h('p', { class: 'hint' }, roleOf(r.role).hint),
      r.role === 'project' && h('label', { class: 'field' }, h('span', {}, 'Projeto dono'), h('select', { 'data-k': 'rowner', onchange: (e: Event) => app.patchRoom(id, { projectId: (e.target as HTMLSelectElement).value || undefined }) },
        opt('', 'Automático', !r.projectId), !known && opt(r.projectId!, 'Projeto de fora da lista', true), app.projects.map((p) => opt(p.id, p.name, p.id === r.projectId)))),
      r.role === 'project' && !r.projectId && h('p', { class: 'hint' }, 'Automático: a sala fica com o primeiro projeto que precisar de lugar.'),
      this.color('rcol', 'Cor da placa', roomColor(r), (v, soft) => app.patchRoom(id, { color: v }, `rc${id}`, soft), false),
      h('div', { class: 'acts' },
        h('button', { type: 'button', class: 'btn', 'data-k': 'rfit', onclick: () => app.focusRoom(id) }, icon('scan'), 'Enquadrar'),
        h('button', { type: 'button', class: 'btn', 'data-k': 'rmark', title: 'Paredes e móveis ficam', onclick: () => app.removeRoom(id, false) }, 'Só tirar a marcação'),
        h('button', { type: 'button', class: 'btn danger', 'data-k': 'rdel', title: 'Leva junto as divisórias que só serviam a ela', onclick: () => app.removeRoom(id, true) }, icon('trash-2'), 'Apagar sala')));
  }

  // ------------------------------------------------------------ móveis

  private ensureThumbs(): void {
    const p = this.app.doc.style.palette, key = JSON.stringify(p);
    // Sem placa de vídeo sairia tudo em branco: tenta de novo quando o desenho voltar.
    if (key === this.thumbKey || this.app.stage.lost) return;
    this.thumbKey = key; this.thumbs = this.app.stage.thumbnails(SHOP.map((d) => d.id), p);
  }
  private grid(): HTMLElement {
    const { app } = this, norm = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), q = norm(this.query.trim());
    const list = SHOP.filter((d) => (this.cat === 'todos' || q ? true : d.cat === this.cat) && (!q || norm(`${d.name} ${CATEGORIES.find((c) => c.id === d.cat)!.name}`).includes(q)));
    if (!list.length) return h('p', { class: 'hint' }, `Nada com "${this.query}". Tente "mesa", "planta" ou "luz".`);
    const cur = app.tool?.type === 'add' || app.tool?.type === 'hang' ? app.tool.item.catalogId : '';
    return h('div', { class: 'shop' }, list.map((d) => h('button', {
      type: 'button', class: 'item', 'data-k': `it${d.id}`, 'aria-pressed': String(cur === d.id),
      onpointerdown: (e: PointerEvent) => this.startShopDrag(e, d.id),
      onclick: (e: MouseEvent) => { if (this.dragged) { this.dragged = false; return; } if (cur === d.id) { app.cancel(); return; } app.pickFromShop(d.id, e.detail === 0 || (e as PointerEvent).pointerType === 'touch'); },
    }, h('img', { src: this.thumbs.get(d.id), alt: '', width: 80, height: 80, draggable: 'false' }), h('span', {}, d.name))));
  }
  private dragged = false;
  private startShopDrag(e: PointerEvent, id: string): void {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const { app } = this, x = e.clientX, y = e.clientY;
    const inside = (ev: PointerEvent): boolean => document.elementFromPoint(ev.clientX, ev.clientY) === app.stage.renderer.domElement;
    let on = false;
    const move = (ev: PointerEvent): void => {
      if (!on && Math.hypot(ev.clientX - x, ev.clientY - y) > 8) { on = true; this.dragged = true; app.pickFromShop(id, false); app.shopDrag = true; app.root.classList.add('grabbing'); }
      if (on && inside(ev)) app.moveShop(ev.clientX, ev.clientY);
    };
    const up = (ev: PointerEvent): void => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); app.root.classList.remove('grabbing');
      if (!on) return;
      app.shopDrag = false;
      if (inside(ev)) { app.moveShop(ev.clientX, ev.clientY); app.dropTool(false); if (app.tool) app.cancel(); } else app.cancel();
      setTimeout(() => { this.dragged = false; }, 0);
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  }
  private moveis(): HTMLElement[] {
    this.ensureThumbs();
    const box = h('div', { 'data-scroll': 'shop' }, this.grid());
    const search = h('input', { type: 'search', placeholder: 'Buscar móvel', 'aria-label': 'Buscar móvel', value: this.query, 'data-k': 'search', oninput: () => { this.query = search.value; box.replaceChildren(this.grid()); } });
    const chip = (id: Category | 'todos', name: string): HTMLElement => h('button', { type: 'button', class: 'chipbtn', 'data-k': `ct${id}`, 'aria-pressed': String(this.cat === id && !this.query), onclick: () => { this.cat = id; this.query = ''; this.app.onChange('all'); } }, name);
    return [
      this.head('Móveis', matchMedia('(pointer: coarse)').matches ? 'Toque para colocar. Toque no móvel e arraste para mover.' : 'Arraste para a sala, ou clique aqui e depois no chão. Shift repete.'),
      h('div', { class: 'search' }, icon('search'), search),
      h('div', { class: 'chips' }, chip('todos', 'Tudo'), CATEGORIES.map((c) => chip(c.id, c.name))),
      box,
    ];
  }

  // ------------------------------------------------------------ paredes e piso

  private pintura(): HTMLElement[] {
    const { app } = this, d = app.doc, sel = app.sel;
    const wall = sel?.kind === 'wall' ? d.walls.find((w) => w.id === sel.id) : undefined;
    const all = !wall || this.allWalls, paint = wall?.paint ?? d.walls[0].paint, target = (id: string): boolean => (all ? true : id === wall!.id);
    const setWall = (p: Partial<WallPaint>, key = '', soft = false): void => app.commit({ ...app.doc, walls: app.doc.walls.map((w) => (target(w.id) ? { ...w, paint: clean({ ...(all && !wall ? w.paint : paint), ...p }) } : w)) }, key, soft);
    const name = wall ? SHELL_NAMES[wall.id] ?? 'Divisória' : 'Todas as paredes';
    const patch = sel?.kind === 'patch' ? d.patches.find((p) => p.id === sel.id) : undefined;
    const tool = app.tool?.type === 'area', floor = patch?.floor ?? (tool ? app.areaPaint : d.floor);
    const setFloor = (p: Partial<FloorPaint>, key = '', soft = false): void => {
      const now = app.sel?.kind === 'patch' ? app.doc.patches.find((q) => q.id === app.sel!.id)!.floor : app.tool?.type === 'area' ? app.areaPaint : app.doc.floor, f = clean({ ...now, ...p });
      if (patch) app.commit({ ...app.doc, patches: app.doc.patches.map((q) => (q.id === patch.id ? { ...q, floor: f } : q)) }, key, soft);
      else if (tool) { app.areaPaint = f; if (!soft) app.onChange('all'); } else app.commit({ ...app.doc, floor: f }, key, soft);
    };
    const look = (f: FloorFinish): FloorPaint => (f === floor.finish && !tileOf(floor.tile) ? floor : { finish: f, color: FLOOR_START[f][0], color2: FLOOR_START[f][1] });
    const wallTile = tileOf(paint.tile), floorTile = tileOf(floor.tile), one = !wallTile && !['lisa'].includes(paint.finish);
    // A cor média vai junto: rodapé e letreiros combinam, e quem abrir sem a textura vê a mesma tonalidade.
    const wear = (t: Tile): { tile: string; color: string; color2: string } => ({ tile: t.id, color: t.color, color2: mixHex(t.color, -0.12) });
    const tiles = (kind: 'wall' | 'floor', now: Tile | undefined, set: (t: Tile) => void): HTMLElement | null => {
      const list = tilesFor(kind);
      return list.length ? h('div', { class: 'finishes', role: 'group', 'aria-label': kind === 'wall' ? 'Texturas de parede' : 'Texturas de piso' }, list.map((t) => h('button', { type: 'button', class: 'finish', 'data-k': `tx${t.id}`, 'aria-pressed': String(t === now), onclick: () => set(t) }, this.surface(kind, { finish: 'lisa', ...wear(t) }), h('span', {}, t.name)))) : null;
    };
    return [
      this.head('Paredes e piso', wall ? '' : 'Clique numa parede da sala para pintar só ela.'),
      this.section(name,
        wall ? this.seg('tg', 'Onde pintar', [{ id: 'one', name: 'Só esta' }, { id: 'all', name: 'Copiar para todas' }], all ? 'all' : 'one', (v) => { this.allWalls = v === 'all'; if (this.allWalls) app.commit({ ...app.doc, walls: app.doc.walls.map((w) => ({ ...w, paint })) }); else app.onChange('all'); }) : null,
        h('div', { class: 'finishes' }, WALL_FINISHES.map((f) => h('button', { type: 'button', class: 'finish', 'data-k': `wf${f}`, 'aria-pressed': String(!wallTile && f === paint.finish), onclick: () => setWall({ finish: f, ...shaded(f, paint.color), tile: undefined }) }, this.surface('wall', { finish: f, color: paint.color, color2: paint.color2 }), h('span', {}, WALL_NAMES[f])))),
        tiles('wall', wallTile, (t) => setWall({ finish: 'lisa', ...wear(t) })),
        wallTile ? null : this.color('wc', 'Cor da parede', paint.color, (v, s) => setWall({ color: v, ...shaded(paint.finish, v) }, `wc${wall?.id}${all}`, s)),
        one ? this.color('wc2', paint.finish === 'tijolo' ? 'Cor do rejunte' : paint.finish === 'faixa' ? 'Cor de baixo' : 'Segunda cor', paint.color2, (v, s) => setWall({ color2: v }, `wc2${wall?.id}${all}`, s), false) : null,
        h('label', { class: 'row' }, h('span', {}, 'Fita de LED no topo'), h('input', { type: 'checkbox', class: 'switch', 'data-k': 'led', ...(paint.led ? { checked: true } : {}), onchange: (e: Event) => setWall({ led: (e.target as HTMLInputElement).checked ? d.style.palette.accent : undefined }) })),
        paint.led ? this.color('ledc', 'Cor do LED', paint.led, (v, s) => setWall({ led: v }, 'ledc', s), false) : null,
        wall && !wall.shell ? h('div', {}, h('button', { type: 'button', class: 'btn danger', onclick: () => app.remove() }, icon('trash-2'), 'Apagar divisória')) : null),
      this.section(patch ? 'Área de piso' : 'Piso',
        patch ? null : this.seg('fl', 'Onde aplicar', [{ id: 'all', name: 'Piso todo' }, { id: 'area', name: 'Marcar área' }], tool ? 'area' : 'all', (v) => app.startTool(v === 'area' ? { type: 'area' } : null)),
        tool ? h('p', { class: 'hint' }, 'Escolha o piso, clique no chão e arraste para marcar a área.') : null,
        h('div', { class: 'finishes' }, FLOOR_FINISHES.map((f) => h('button', { type: 'button', class: 'finish', 'data-k': `ff${f}`, 'aria-pressed': String(!floorTile && f === floor.finish), onclick: () => setFloor({ ...look(f), tile: undefined }) }, this.surface('floor', look(f)), h('span', {}, FLOOR_NAMES[f])))),
        tiles('floor', floorTile, (t) => setFloor({ finish: 'cimento', ...wear(t) })),
        ...(floorTile ? [] : [this.color('fc', 'Cor do piso', floor.color, (v, s) => setFloor({ color: v, ...shaded(floor.finish, v) }, `fc${patch?.id}`, s)), this.color('fc2', 'Segunda cor', floor.color2, (v, s) => setFloor({ color2: v }, `fc2${patch?.id}`, s), false)]),
        patch ? h('button', { type: 'button', class: 'btn danger', onclick: () => app.remove() }, icon('trash-2'), 'Apagar área') : null),
    ];
  }

  // ------------------------------------------------------------ logo

  async upload(file: File): Promise<void> {
    const { app } = this;
    this.busy = file.name; app.onChange('all');
    try {
      const a = await importImage(file), id = uid('logo');
      const i = new Image(); i.src = a.dataUrl; await i.decode();
      const c = document.createElement('canvas'); c.width = a.w; c.height = a.h; c.getContext('2d')!.drawImage(i, 0, 0);
      const flat = hasFlatBackground(c), old = app.hung;
      const base: SignProps = old?.sign ? { ...old.sign } : { finish: 'relevo', width: 2.4 };
      const aspect = a.h / a.w, width = Math.min(base.width, Math.max(0.4, Math.round((1.7 / aspect) * 10) / 10));
      const sign: SignProps = clean({ finish: base.finish, width, assetId: id, removeBg: flat || undefined });
      const doc: OfficeScene = { ...app.doc, assets: { ...app.doc.assets, [id]: a }, brandId: id };
      // Quem está com um letreiro selecionado quer trocar a arte dele, não ganhar outro.
      this.busy = '';
      if (old?.sign) { const it = app.fitOnWall({ ...old, sign }) ?? { ...old, sign }; app.commit({ ...doc, wallItems: doc.wallItems.map((w) => (w.id === old.id ? it : w)) }); } else app.addSign(sign, doc);
      app.toast(flat ? 'Logo na parede. O fundo liso já saiu.' : 'Logo na parede. Arraste para mudar de lugar.');
    } catch (e) { app.toast(e instanceof Error ? e.message : 'Não consegui abrir essa imagem.', 'erro'); }
    this.busy = ''; app.onChange('all');
  }
  private logo(): HTMLElement[] {
    const { app } = this, d = app.doc, cur = app.hung?.sign ? app.hung : undefined, s = cur?.sign ?? this.signDraft;
    const set = (p: Partial<SignProps>, key = '', soft = false): void => {
      const live = app.hung;
      if (!live?.sign) { this.signDraft = clean({ ...this.signDraft, ...p }); if (!soft) app.onChange('all'); return; }
      if (!app.patchHung(live.id, { sign: clean({ ...live.sign, ...p }) }, key, soft) && !soft) { app.toast(NO_FIT, 'erro'); app.onChange('all'); }
    };
    const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', class: 'sr', 'aria-label': 'Escolher imagem da logo', 'data-k': 'file', onchange: () => { const f = input.files?.[0]; if (f) void this.upload(f); } });
    const drop = h('label', { class: 'drop', ondragover: (e: DragEvent) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: (e: DragEvent) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer?.files[0]; if (f) void this.upload(f); } },
      input, icon('image-plus'), h('strong', {}, this.busy ? 'Abrindo a imagem' : cur?.sign?.assetId ? 'Trocar a imagem' : 'Enviar minha logo'), h('span', { class: 'hint' }, 'PNG, SVG, JPG ou WebP. Fica só neste computador.'));
    let fits = true;
    // Campo vazio não apaga o letreiro: ele fica com o texto que tinha.
    const type = (v: string): void => { if (cur) fits = app.writeSign(cur, v.trim() ? v : s.text ?? 'MEU TIME'); else set({ text: v }, 'txt', true); };
    const text = h('input', { type: 'text', maxlength: 24, value: s.text ?? '', 'aria-label': 'Texto do letreiro', 'data-k': 'txt', onkeydown: leave, oninput: () => type(text.value), onchange: () => { if (!text.value.trim()) { text.value = s.text ?? 'MEU TIME'; type(text.value); } else if (!fits) app.toast(NO_FIT, 'erro'); } });
    const assets = Object.entries(d.assets), isText = !s.assetId, tint = s.tint;
    const look = [
      h('div', { class: 'seg four', role: 'group', 'aria-label': 'Acabamento' }, SIGN_FINISH.map((f) => h('button', { type: 'button', 'data-k': `sf${f.id}`, 'aria-pressed': String(f.id === s.finish), onclick: () => set({ finish: f.id }) }, f.name))),
      this.range('sw', 'Largura', s.width, 0.6, 7, 0.1, 'm', (v, soft) => set({ width: v }, 'sw', soft)),
      isText ? this.color('sc', 'Cor do letreiro', tint ?? signTint(d.style), (v, soft) => set({ tint: v }, 'sc', soft))
        : h('div', { class: 'stack' },
          h('label', { class: 'row' }, h('span', {}, 'Tirar fundo liso'), h('input', { type: 'checkbox', class: 'switch', 'data-k': 'rb', ...(s.removeBg ? { checked: true } : {}), onchange: (e: Event) => set({ removeBg: (e.target as HTMLInputElement).checked || undefined }) })),
          h('label', { class: 'row' }, h('span', {}, 'Usar uma cor só'), h('input', { type: 'checkbox', class: 'switch', 'data-k': 'tn', ...(tint ? { checked: true } : {}), onchange: (e: Event) => set({ tint: (e.target as HTMLInputElement).checked ? '#ffffff' : undefined }) })),
          tint ? this.color('sc', 'Cor da logo', tint, (v, soft) => set({ tint: v }, 'sc', soft)) : ''),
    ];
    const textBlock = [h('label', { class: 'field' }, h('span', {}, 'Texto'), text), this.seg('sfnt', 'Letra', (Object.keys(FONTS) as (keyof typeof FONTS)[]).map((f) => ({ id: f, name: FONTS[f].name })), s.font ?? 'forte', (v) => set({ font: v }))];
    const out: (HTMLElement | false)[] = [this.head('Logo e letreiro', cur ? 'Você está mexendo no letreiro selecionado.' : 'Envie a imagem ou escreva um letreiro.'), drop];
    if (assets.length && !cur) out.push(this.section('Imagens enviadas', h('div', { class: 'assets' }, assets.map(([id, a]) => h('button', { type: 'button', class: 'asset', 'data-k': `as${id}`, title: a.name, 'aria-label': `Pôr ${a.name} na parede`, onclick: () => app.addSign({ finish: 'relevo', width: Math.min(2.4, Math.round((1.7 / (a.h / a.w)) * 10) / 10), assetId: id }) }, h('img', { src: a.dataUrl, alt: '' }))))));
    if (cur) out.push(this.section(isText ? 'Letreiro' : 'Acabamento', ...(isText ? textBlock : []), ...look, h('button', { type: 'button', class: 'btn', onclick: () => app.select(null) }, 'Pronto')));
    else { this.signDraft.assetId = undefined; out.push(this.section('Escrever um letreiro', ...textBlock, ...look, h('button', { type: 'button', class: 'btn primary', 'data-k': 'addsign', onclick: () => app.addSign(clean({ ...this.signDraft, tint: this.signDraft.tint ?? signTint(d.style) })) }, 'Colocar na parede'))); }
    out.push(this.section('Marca em outros lugares', h('div', { class: 'tiles two' }, h('button', { type: 'button', class: 'tile', 'data-k': 'rugl', onclick: () => app.autoPlace('rug_logo') }, icon('plus'), 'Tapete'), h('button', { type: 'button', class: 'tile', 'data-k': 'tvl', onclick: () => app.autoHang(app.newHung('tv_dashboard', { variant: 'logo', at: 3 })) }, icon('plus'), 'TV')), h('p', { class: 'hint' }, d.brandId ? 'Usam a última logo enviada.' : 'Sem logo enviada, usam a marca do AIOffice.')));
    return out.filter(Boolean) as HTMLElement[];
  }

  // ------------------------------------------------------------ escrever nas placas

  /** Campos de texto da peça de parede escolhida; null quando ela não tem o que escrever. */
  private writing(w: WallItem): HTMLElement | null {
    const { app } = this;
    const field = (k: string, label: string, value: string, placeholder: string, max: number, set: (v: string) => void, done?: (i: HTMLInputElement) => void): HTMLElement => {
      const i = h('input', { type: 'text', maxlength: max, value, placeholder, 'data-k': k, 'aria-label': label, onkeydown: leave, oninput: () => set(i.value), onchange: () => done?.(i) });
      return i;
    };
    if (w.catalogId === 'room_nameplate') {
      const room = plateRoom(app.doc, w);
      const use = h('button', { type: 'button', class: 'btn', 'data-k': 'puse', title: 'A sala, as outras placas e as listas passam a usar este nome', onclick: () => {
        const text = app.hung?.text?.trim();
        if (room && text) { app.nameRoomFrom(w.id, room.id, text); app.toast(`A sala agora se chama "${text}".`); }
      } }, 'Usar como nome da sala');
      const show = (): void => { const now = app.hung, text = now?.text?.trim(); use.hidden = !room || !text || text === app.doc.rooms?.find((r) => r.id === room.id)?.name; };
      show();
      return h('div', { class: 'write' }, h('label', { class: 'field' }, h('span', {}, 'Nome na placa'), field('ptxt', 'Nome na placa', w.text ?? '', app.stage.autoPlate(w), ROOM_NAME_MAX, (v) => { app.writeOn(w.id, { text: v }); show(); })), use);
    }
    if (w.catalogId === 'floor_directory') return h('div', { class: 'write' }, h('label', { class: 'field' }, h('span', {}, 'Nome deste andar'),
      field('ptxt', 'Nome deste andar', app.doc.name, 'Meu escritório', NAME_MAX, (v) => { if (v.trim()) app.commit({ ...app.doc, name: v.trim() }, 'name', true); }, (i) => { if (!i.value.trim()) i.value = app.doc.name; })),
      h('p', { class: 'hint' }, 'Os outros andares aparecem com o nome de cada um.'));
    if (w.catalogId === 'corridor_sign') {
      const auto = autoRows(app.doc, w);
      const put = (i: number, p: WayLine): void => { const rows = [0, 1, 2].map((k): WayLine => ({ ...app.hung?.rows?.[k], ...(k === i ? p : {}) })); app.writeOn(w.id, { rows: rows.map(clean) }); };
      return h('div', { class: 'write' }, [0, 1, 2].map((i) => {
        const own = w.rows?.[i], n = `Linha ${i + 1}`;
        return h('div', { class: 'way' },
          h('select', { 'data-k': `pway${i}`, 'aria-label': `${n}: seta`, onchange: (e: Event) => put(i, { way: ((e.target as HTMLSelectElement).value || undefined) as WayLine['way'] }) }, WAY_NAMES.map(([v, name]) => h('option', { value: v, ...((own?.way ?? '') === v ? { selected: true } : {}) }, name))),
          field(`ptxt${i}`, `${n}: texto`, own?.text ?? '', auto[i]?.text ?? 'Linha vazia', ROOM_NAME_MAX, (v) => put(i, { text: v.trim() ? v : undefined })));
      }));
    }
    if (w.sign && !w.sign.assetId) return h('div', { class: app.tab === 'logo' ? 'write phone' : 'write' }, h('label', { class: 'field' }, h('span', {}, 'Texto'),
      field('ptxt', 'Texto do letreiro', w.sign.text ?? '', '', 24, (v) => { app.writeSign(w, v.trim() ? v : w.sign!.text ?? 'MEU TIME'); }, (i) => { if (!i.value.trim()) i.value = w.sign!.text ?? 'MEU TIME'; })));
    return null;
  }

  // ------------------------------------------------------------ barra do item selecionado

  bar(): HTMLElement | null {
    const { app } = this, it = app.item, w = app.hung, t = app.tool;
    if (t) {
      const name = t.type === 'add' || t.type === 'hang' ? CATALOG[t.item.catalogId].name : t.type === 'wall' ? 'Puxando divisória' : t.type === 'room' ? 'Desenhando sala' : 'Marcando área';
      return h('div', { class: 'bar', role: 'toolbar', 'aria-label': 'Ferramenta' }, h('strong', {}, name), t.type === 'add' ? h('button', { type: 'button', class: 'btn', onclick: () => app.rotate() }, icon('rotate-cw'), 'Girar', h('kbd', {}, 'R')) : null, h('button', { type: 'button', class: 'btn', onclick: () => app.cancel() }, icon('x'), 'Parar', h('kbd', {}, 'Esc')));
    }
    const o = it ?? w;
    if (!o) return null;
    const def = CATALOG[o.catalogId], patch = (p: { color?: string; variant?: string }, key = '', soft = false): void => { if (it) app.patchItem(it.id, p, key, soft); else app.patchHung(w!.id, p, key, soft); };
    const slotColor = o.color ?? app.doc.style.palette[def.slot];
    const input = h('input', { type: 'color', value: slotColor, 'data-k': 'barc', 'aria-label': `Cor: ${def.name}`, oninput: () => { chip.style.background = input.value; patch({ color: input.value }, `c${o.id}`, true); }, onchange: () => patch({ color: input.value }, `c${o.id}`) });
    const chip = h('span', { class: 'chip', style: { background: slotColor } }, input), noColor = !!o.catalogId.match(/^(sign|tv_dashboard|whiteboard_wall|plant_tall)$/);
    return h('div', { class: 'bar', role: 'toolbar', 'aria-label': `Opções de ${def.name}` }, h('strong', {}, def.name), w ? this.writing(w) : null,
      def.variants ? h('select', { 'data-k': 'barv', 'aria-label': 'Versão', onchange: (e: Event) => patch({ variant: (e.target as HTMLSelectElement).value }) }, def.variants.map((v) => h('option', { value: v.id, ...((o.variant ?? def.variants![0].id) === v.id ? { selected: true } : {}) }, v.name))) : null,
      noColor ? null : h('label', { class: 'btn' }, chip, 'Cor'),
      o.color ? h('button', { type: 'button', class: 'btn', onclick: () => { if (it) app.commit({ ...app.doc, items: app.doc.items.map((i) => (i.id === it.id ? clean({ ...i, color: undefined }) : i)) }); else app.commit({ ...app.doc, wallItems: app.doc.wallItems.map((i) => (i.id === w!.id ? clean({ ...i, color: undefined }) : i)) }); } }, 'Cor do estilo') : null,
      it ? h('button', { type: 'button', class: 'btn', 'data-k': 'rot', onclick: () => app.rotate() }, icon('rotate-cw'), 'Girar', h('kbd', {}, 'R')) : null,
      h('button', { type: 'button', class: 'btn', 'data-k': 'dup', onclick: () => app.duplicate() }, icon('copy'), 'Duplicar'),
      h('button', { type: 'button', class: 'btn danger', 'data-k': 'del', onclick: () => app.remove() }, icon('trash-2'), 'Apagar'));
  }
}
/** Enter termina de escrever, e os atalhos do editor voltam a valer. */
const leave = (e: KeyboardEvent): void => { if (e.key === 'Enter' && !e.isComposing) (e.target as HTMLElement).blur(); };
const NO_FIT = 'Não cabe nesse tamanho aqui. Diminua ou mude de parede.';
const WAY_NAMES = [['', 'Seta automática'], ['left', '← Esquerda'], ['right', '→ Direita'], ['up', '↑ Em frente'], ['down', '↓ Atrás'], ['none', 'Sem seta'], ['off', 'Tirar linha']] as const;
function clean<T extends object>(o: T): T { return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T; }
export const TIME_NAMES: Record<TimeOfDay, string> = { day: 'Dia', dusk: 'Fim de tarde', night: 'Noite' };
