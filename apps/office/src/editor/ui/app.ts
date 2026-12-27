// Estado do editor: uma cena, uma seleção, uma ferramenta. Toda mudança passa por `commit`.
import type { EditorAgent, RoomInfo, RoomRole, RoomTag } from '../../app/contracts.ts';
import { planOf, roomId, Wing, withAnnex, type Plan } from '../model/annex.ts';
import { untouched } from '../model/presets.ts';
import { CATALOG } from '../model/catalog.ts';
import { hourOf, readHabits, timeAt, type Habits } from '../model/habits.ts';
import { History } from '../model/history.ts';
import { addRoom, deleteRoom, findRoomSpot, patchRoom, roomColor, roomProblem, type Partition, type RoomProblem } from '../model/rooms.ts';
import {
  addWall, applyStyle, canHang, canPlace, childrenOf, fitOnWall, heightOf, isStyle, nearestFree, nearestHang, rectOf, removeById, roomAt, rotateWithChildren, signWithText, smartRot, uid, wallFrame, wallItemSize,
  type FloorItem, type FloorPaint, type OfficeScene, type OfficeStyle, type Rect, type Room, type Rot, type SignProps, type WallItem, type WallKind,
} from '../model/scene.ts';
import { momentOf, seasonAt, type Season } from '../model/season.ts';
import { StatusBell } from '../model/sound.ts';
import { isPast, PastRooms, type ReplayHow } from '../model/replay.ts';
import { Agents } from '../view/agents.ts';
import { RoomPlates } from '../view/rooms.ts';
import { SoundBoard } from '../view/sound.ts';
import { Stage, type Selection } from '../view/stage.ts';

export type Tab = 'planta' | 'salas' | 'moveis' | 'pintura' | 'logo' | 'estilo';
export type Tool =
  | { type: 'add'; item: FloorItem; manual: boolean }
  | { type: 'hang'; item: WallItem }
  | { type: 'wall'; kind: WallKind }
  | { type: 'area' }
  | { type: 'room' };
export type Sel = Selection | { kind: 'patch'; id: string } | { kind: 'room'; id: string };

const ROOM_WORDS: Record<RoomProblem, string> = {
  limite: 'O andar já tem 24 salas, que é o máximo.', fora: 'A sala precisa ficar dentro do andar.', sobrepoe: 'Já tem uma sala nesse pedaço.',
  pequena: 'Ficou pequena. Uma sala precisa de pelo menos 1,5 m de cada lado.', movel: 'Tem móvel no caminho das paredes. Afaste ele ou crie sem paredes.',
};
/** Porta, vão e elevador ficam sempre no chão. */
const grounded = (it: WallItem): number | null => { const def = CATALOG[it.catalogId]; return def.pass || def.lift ? def.hang ?? null : null; };

const KEY_STYLES = 'aioffice-editor3d/estilos', KEY_HABITS = 'aioffice-editor3d/cena', KEY_WING = 'aioffice-editor3d/ala';
/** Quanto a sala vazia espera antes de virar jardim: ao vivo dá tempo de a luz apagar; no replay o dia corre. */
const CLOSE_LIVE = 6000, CLOSE_PAST = 800;
/** Só os estilos salvos e o jeito da cena ficam no navegador. O escritório quem grava é a casca. */
const store = {
  get(k: string): unknown { try { return JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { return null; } },
  set(k: string, v: unknown): boolean { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } },
};

export interface AppOptions {
  scene: OfficeScene;
  mode: 'edit' | 'live';
  /** Cada mudança confirmada do documento. */
  onDoc(doc: OfficeScene): void;
  /** Encerra os ouvintes globais. */
  signal: AbortSignal;
}

export class App {
  readonly stage: Stage;
  readonly agents: Agents;
  readonly plates: RoomPlates;
  readonly board = new SoundBoard();
  private readonly bell = new StatusBell();
  /** Jeito da cena neste navegador. */
  habits: Habits;
  /** Projetos que a casca conhece, para escolher o dono de uma sala. */
  projects: { id: string; name: string }[] = [];
  /** Como nasce a próxima sala. */
  newRoom: { role: RoomRole; walls: Partition } = { role: 'project', walls: 'solid' };
  onLift: () => void = () => {};
  onQuota: () => void = () => {};
  private history: History<OfficeScene>;
  mode: 'edit' | 'live';
  tab: Tab = 'estilo';
  sel: Sel = null;
  side: 1 | -1 = 1;
  tool: Tool | null = null;
  areaPaint: FloorPaint;
  myStyles: OfficeStyle[];
  onChange: (what: 'all' | 'soft') => void = () => {};
  toast: (msg: string, kind?: 'ok' | 'erro') => void = () => {};
  private soonTimer = 0;
  /** Última versão entregue para gravar. */
  private sent: OfficeScene;
  private pointer: { x: number; y: number } | null = null;

  constructor(readonly root: HTMLElement, host: HTMLElement, private readonly opts: AppOptions) {
    this.stage = new Stage(host);
    this.history = new History(opts.scene);
    this.sent = opts.scene;
    this.mode = opts.mode;
    this.habits = readHabits(store.get(KEY_HABITS));
    this.live = this.recall();
    // Nomes e falas por cima das etiquetas de sala.
    this.plates = new RoomPlates(this.stage, this.doc);
    this.agents = new Agents(this.stage, this.doc);
    this.plates.onPick = (id) => { if (this.mode === 'edit') { this.tab = 'salas'; this.select({ kind: 'room', id }); } else this.focusRoom(id); };
    const mine = store.get(KEY_STYLES);
    this.myStyles = Array.isArray(mine) ? mine.filter(isStyle) : [];
    this.areaPaint = { finish: 'xadrez', color: '#ece9e1', color2: this.doc.style.palette.fabric };
    this.dress();
    this.stage.sync(this.scene);
    this.agents.setDoc(this.scene); this.agents.setHabits(this.habits); this.tune();
    this.stage.setGrid(this.mode === 'edit');
    this.plates.setDoc(this.scene); this.plates.sync();
    this.stage.frame(true);
    this.agents.setVisible(this.mode === 'live');
    this.showPlates();
    this.bindPointer(host);
    const { signal } = opts;
    addEventListener('keydown', (e) => this.key(e), { signal });
    addEventListener('pagehide', () => this.flush(), { signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.flush(); else this.tickClock(); }, { signal });
    const clock = setInterval(() => this.tickClock(), 20_000);
    const close = setInterval(() => this.settle(), 1000);
    signal.addEventListener('abort', () => { clearInterval(clock); clearInterval(close); this.board.dispose(); });
    // Navegador só solta som depois de um toque na página.
    for (const e of ['pointerdown', 'keydown'] as const) addEventListener(e, () => { if (this.habits.sound) void this.board.unlock(); }, { signal, capture: true });
  }

  get doc(): OfficeScene { return this.history.present; }
  /** A cena que se vê: o documento com a luz da hora e, em Ver, com a ala automática. O gravado nunca muda por nenhum dos dois. */
  get scene(): OfficeScene {
    const { time, doc } = this, wing = this.wing, key = wing?.key ?? '-';
    if (time === doc.time && !wing) return doc;
    if (this.lit?.of !== doc || this.lit.key !== key) {
      // Mudou só o nome ou a hora: a ala é a mesma, e ninguém precisa sair do lugar.
      const old = this.lit, same = !!old && old.key === key && (['items', 'walls', 'wallItems', 'patches', 'rooms', 'size', 'floor', 'style'] as const).every((k) => old.of[k] === doc[k]);
      const made = !wing ? doc : same ? { ...doc, ...(({ items, walls, wallItems, patches, rooms, size }) => ({ items, walls, wallItems, patches, rooms, size }))(old.scene) } : withAnnex(doc, this.plan!, wing.slots);
      this.lit = { of: doc, key, scene: made };
    }
    if (this.lit.scene.time !== time) this.lit = { ...this.lit, scene: { ...this.lit.scene, time } };
    return this.lit.scene;
  }
  private lit: { of: OfficeScene; key: string; scene: OfficeScene } | null = null;
  /** Luz em vigor: a da hora, ou a escolhida no andar. */
  get time(): OfficeScene['time'] { return this.habits.clock ? timeAt(hourOf(this.agents?.replayAt ? new Date(this.agents.replayAt) : new Date(), location.search)) : this.doc.time; }

  // ------------------------------------------------------------ ala automática

  /** Vagas de agora, e as do replay enquanto ele está na tela: uma coisa nunca mexe na outra. */
  private live = new Wing();
  private then: { rooms: PastRooms; wing: Wing } | null = null;
  /** Sala de cada projeto neste andar, como estava ao vivo: o quadro gravado só diz o projeto. */
  private homes = new Map<string, string>();
  private last: { list: readonly EditorAgent[]; how?: ReplayHow; placed: readonly EditorAgent[] } | null = null;
  private planned: { doc: OfficeScene; mode: Habits['wing']; plan: Plan | null } | null = null;
  private empty = new Map<number, number>();
  /** Onde a ala encosta. `null`: desligada, sem lugar, ou andar que a pessoa mudou. */
  private get plan(): Plan | null {
    const { doc } = this, mode = this.habits.wing;
    if (this.planned?.doc !== doc || this.planned.mode !== mode) this.planned = { doc, mode, plan: mode === 'off' || (mode === 'new' && !untouched(doc)) ? null : planOf(doc) };
    return this.planned.plan;
  }
  /** A ala à vista. Montando, o andar aparece como está gravado. */
  private get wing(): Wing | null { const w = this.then?.wing ?? this.live; return this.mode === 'live' && w.used && this.plan ? w : null; }
  private get baseRooms(): readonly RoomInfo[] { return this.doc.rooms ?? []; }
  /** As vagas que este navegador lembra para este andar. */
  private recall(): Wing {
    const kept = store.get(KEY_WING), mine = kept && typeof kept === 'object' ? (kept as Record<string, unknown>)[this.doc.id] : null;
    return Array.isArray(mine) && mine.length && this.plan ? Wing.read(mine, this.plan.slots) : new Wing();
  }
  /** O andar ou a escolha mudou: as vagas seguem o lugar que existe agora. */
  private revive(): void {
    if (!this.live.used) this.live = this.recall();
    else if (this.plan && this.plan.slots !== this.live.slots.length) this.live = Wing.read(this.live.save(), this.plan.slots);
  }
  private keep(): void {
    const kept = store.get(KEY_WING), id = this.doc.id, mine = this.live.save();
    if (this.live.used && this.plan) store.set(KEY_WING, { ...(kept && typeof kept === 'object' ? kept : {}), [id]: mine });
  }
  /** A ala cresceu, abriu sala ou virou jardim. */
  private regrow(): void {
    const { w, d } = this.stage.floorSize, s = this.scene;
    this.stage.sync(s); this.shown = this.time; this.agents.grow(s); this.plates.setDoc(s); this.tagged = '';
    if (w !== s.size.w || d !== s.size.d) this.stage.frame();
  }
  /** Sala de projeto que foi embora: depois de vazia e apagada, vira jardim. */
  private settle(): void {
    const wing = this.then?.wing ?? this.live, now = performance.now(), wait = this.then ? CLOSE_PAST : CLOSE_LIVE, going = wing.closing;
    for (const i of this.empty.keys()) if (!going.includes(i)) this.empty.delete(i);
    let changed = false;
    for (const i of going) {
      if (this.mode === 'live' && !this.agents.vacant(roomId(i))) { this.empty.delete(i); continue; }
      const at = this.empty.get(i) ?? now; this.empty.set(i, at);
      if (now - at >= wait) { wing.clear(i); this.empty.delete(i); changed = true; }
    }
    if (!changed) return;
    if (this.mode === 'live') this.regrow();
    this.drawTags();
  }

  private shown: OfficeScene['time'] | null = null;
  private tickClock(): void {
    if (this.time === this.shown && this.season === this.worn) return;
    this.relight(); this.onChange('all');
  }
  /** O cenário que o calendário e a escolha da pessoa pedem agora. */
  get due(): Season { return seasonAt(momentOf(new Date(), location.search), this.habits.season, this.habits.holidays, this.habits.slots); }
  /** O que está na tela: montando, sem fantasia, para ver o móvel e a cor como são. */
  get season(): Season { return this.mode === 'edit' ? 'none' : this.due; }
  private worn: Season = 'none';
  private dress(): void { this.worn = this.season; this.stage.setSeason(this.worn); this.agents.setSeason(this.worn); }
  /** Som ligado, volume e grupos. Desligado, a cena nem procura o que tocar. */
  private tune(): void {
    const { sound, sounds } = this.habits;
    this.board.configure(sound, sounds);
    this.agents.onCue = sound ? (c) => { this.board.play(c.kind, c); } : null;
  }
  /** Todos os agentes, de todos os andares: o sino toca mesmo para quem está em outro. */
  hear(list: Parameters<StatusBell['next']>[0]): void { const k = this.bell.next(list); if (k) this.board.play(k); }
  private relight(): void { this.shown = this.time; this.dress(); this.stage.sync(this.scene); this.agents.setDoc(this.scene); }
  setHabits(patch: Partial<Habits>): void {
    this.habits = { ...this.habits, ...patch };
    if (!store.set(KEY_HABITS, this.habits)) this.toast('Não consegui guardar essa escolha neste navegador.', 'erro');
    this.relight(); this.agents.setHabits(this.habits); this.tune();
    if (patch.wing) { this.revive(); this.reshow(true); }
    this.onChange('all');
  }
  /** Horário escolhido na mão: o relógio desliga e a escolha fica no andar. */
  pickTime(time: OfficeScene['time']): void {
    if (this.habits.clock) this.setHabits({ clock: false });
    this.commit({ ...this.doc, time });
  }

  get canUndo(): boolean { return this.history.canUndo; }
  get canRedo(): boolean { return this.history.canRedo; }

  /** `soft` não refaz os painéis: usado enquanto o dedo ainda está no controle. */
  commit(next: OfficeScene, key = '', soft = false): void {
    if (next === this.doc) return;
    this.history.commit(next, key);
    this.after(soft);
  }
  private after(soft = false): void {
    const d = this.doc, s = this.sel;
    if (s && !(s.kind === 'item' ? d.items : s.kind === 'wallItem' ? d.wallItems : s.kind === 'wall' ? d.walls : s.kind === 'room' ? d.rooms ?? [] : d.patches).some((o) => o.id === s.id)) this.sel = null;
    this.stage.sync(this.scene); this.shown = this.time;
    this.showSel();
    this.agents.setDoc(this.scene);
    this.plates.setDoc(this.scene);
    if (this.then) this.reshow();
    clearTimeout(this.soonTimer);
    // Arrastando um controle, espera assentar. Ação concluída vai para gravar na hora.
    if (soft) this.soonTimer = window.setTimeout(() => this.flush(), 400);
    else this.flush();
    this.onChange(soft ? 'soft' : 'all');
  }
  /** Entrega para gravar o que ainda não foi entregue. */
  flush(): void {
    clearTimeout(this.soonTimer);
    if (this.sent === this.doc) return;
    this.sent = this.doc;
    this.opts.onDoc(this.doc);
  }
  /** Troca o escritório por um que já está gravado: não volta para gravar, e desfazer começa do zero. */
  load(scene: OfficeScene): void {
    this.cancel();
    clearTimeout(this.soonTimer);
    this.sel = null; this.history = new History(scene); this.sent = scene;
    this.last = this.then = null; this.homes.clear(); this.empty.clear(); this.live = this.recall();
    this.after();
    this.stage.frame();
  }
  undo(): void { this.travel(() => this.history.undo()); }
  redo(): void { this.travel(() => this.history.redo()); }
  private travel(go: () => unknown): void {
    this.cancel();
    const { w, d } = this.doc.size;
    if (!go()) return;
    this.after();
    if (w !== this.doc.size.w || d !== this.doc.size.d) this.stage.frame();
  }

  setMode(m: 'edit' | 'live'): void {
    const had = !!this.wing;
    this.cancel(); this.mode = m; this.select(null);
    this.stage.setGrid(m === 'edit'); this.dress();
    // A ala só existe em Ver: montando, volta o andar como está gravado.
    if (m === 'live') this.revive();
    this.reshow(had || !!this.wing);
    this.agents.setVisible(m === 'live');
    this.showPlates(); this.showSel();
    this.onChange('all');
  }
  setTab(t: Tab): void { this.cancel(); this.tab = t; if (t !== 'salas' && this.sel?.kind === 'room') this.sel = null; this.showPlates(); this.showSel(); this.onChange('all'); }
  /** Letreiros das salas: sempre no modo Ver; montando, só na aba Salas. */
  private showPlates(): void { this.plates.setVisible(this.mode === 'live' || this.tab === 'salas'); }
  setTags(tags: readonly RoomTag[]): void { this.tags = tags; this.drawTags(); }
  private tags: readonly RoomTag[] = [];
  private tagged = '';
  /** No replay, as placas dizem quem estava em cada sala naquela hora, e em qual projeto. */
  private drawTags(): void {
    const base = this.then ? this.then.rooms.tags : this.tags, tags = this.wing && this.last ? this.wing.tags(base, this.last.placed, this.baseRooms) : base, key = JSON.stringify(tags);
    if (key === this.tagged) return;
    this.tagged = key; this.stage.setTags(tags); this.plates.setTags(tags);
  }
  /** Agentes de agora, ou os de um quadro do replay: a luz e as placas acompanham. */
  showAgents(list: readonly EditorAgent[], how?: ReplayHow): void {
    const was = this.agents.replayAt, first = !this.last, past = how?.replay ?? (list.length ? list.some((a) => isPast(a.id)) : was !== null), look = this.wing?.key ?? '-';
    if (past && !this.then) { this.then = { rooms: new PastRooms(), wing: this.live.used && this.plan ? Wing.read(this.live.save(), this.plan.slots) : new Wing() }; this.empty.clear(); }
    if (!past && this.then) { this.then = null; this.empty.clear(); }
    const rooms = this.baseRooms;
    let placed = list;
    if (this.then) { const r = this.then.rooms; r.place(rooms, list, this.homes); placed = list.map((a) => ({ ...a, roomId: r.of(a.id) })); }
    else for (const a of list) if (a.projectId && a.roomId && rooms.some((r) => r.id === a.roomId && r.role === 'project')) this.homes.set(a.projectId, a.roomId);
    this.last = { list, how, placed };
    const wing = this.then?.wing ?? this.live, had = new Set(wing.slots.flatMap((s) => (s.room ? [s.project] : [])));
    if (this.mode === 'live' && rooms.length && wing.next(placed, rooms, () => this.plan?.slots ?? 0) && !past) {
      this.keep();
      const born = wing.slots.filter((s) => s.room && !had.has(s.project));
      if (born.length && !first) this.toast(born.length === 1 ? `Abri uma sala para ${born[0].name}.` : `Abri ${born.length} salas para projetos novos.`);
    }
    const w = this.wing;
    if ((w?.key ?? '-') !== look) this.regrow();
    this.agents.setAgents(w ? placed.map((a) => ({ ...a, roomId: w.roomOf(a, rooms) })) : placed, { ...how, replay: past });
    if (was !== null || past) this.tickClock();
    this.drawTags();
  }
  /** Mesma lista, cena diferente. `hard`: o andar trocou de tamanho, então cada um já aparece no lugar. */
  private reshow(hard = false): void {
    if (this.last) this.showAgents(this.last.list, this.last.how);
    if (!hard) return;
    const s = this.scene; this.stage.sync(s); this.agents.setDoc(s); this.plates.setDoc(s); this.stage.frame();
  }
  /** Enquadra a sala, ou o andar inteiro com `null`. */
  focusRoom(id: string | null): void { const r = this.scene.rooms?.find((k) => k.id === id); if (r || id === null) this.stage.frame(false, r); }

  select(s: Sel, side: 1 | -1 = 1): void { this.sel = s; this.side = side; this.showPlates(); this.showSel(); this.onChange('all'); }
  private showSel(): void {
    const s = this.sel;
    this.stage.setZones(this.mode === 'edit' && this.tab === 'salas' ? (this.doc.rooms ?? []).map((r) => ({ x: r.x, z: r.z, w: r.w, d: r.d, color: roomColor(r), on: s?.kind === 'room' && s.id === r.id })) : []);
    if (s?.kind === 'room') this.stage.setSelection(null);
    else if (s?.kind === 'patch') { const p = this.doc.patches.find((q) => q.id === s.id)!; this.stage.setSelection(null); this.stage.setDraft({ type: 'area', a: [p.x, p.z], b: [p.x + p.w, p.z + p.d], ok: true }); }
    else this.stage.setSelection(s, this.side);
  }
  get room(): Room | undefined { return this.sel?.kind === 'room' ? this.doc.rooms?.find((r) => r.id === this.sel!.id) : undefined; }
  get item(): FloorItem | undefined { return this.sel?.kind === 'item' ? this.doc.items.find((i) => i.id === this.sel!.id) : undefined; }
  get hung(): WallItem | undefined { return this.sel?.kind === 'wallItem' ? this.doc.wallItems.find((i) => i.id === this.sel!.id) : undefined; }

  // ------------------------------------------------------------ ações

  replaceScene(s: OfficeScene, msg: string): void { this.sel = null; this.commit(s); this.stage.frame(); this.toast(msg); }
  useStyle(s: OfficeStyle): void { this.commit(applyStyle(this.doc, s)); }
  saveStyles(list: OfficeStyle[]): void { this.myStyles = list; if (!store.set(KEY_STYLES, list)) this.toast('Não consegui salvar o estilo neste navegador.', 'erro'); this.onChange('all'); }

  patchItem(id: string, p: Partial<FloorItem>, key = '', soft = false): void { this.commit({ ...this.doc, items: this.doc.items.map((i) => (i.id === id ? { ...i, ...p } : i)) }, key, soft); }
  patchHung(id: string, p: Partial<WallItem>, key = '', soft = false): boolean {
    const old = this.doc.wallItems.find((i) => i.id === id)!;
    let next: WallItem = { ...old, ...p };
    if (!canHang(this.doc, next)) {
      const fit = this.fitOnWall(next);
      if (!fit || !canHang(this.doc, fit)) return false;
      next = fit;
    }
    this.commit({ ...this.doc, wallItems: this.doc.wallItems.map((i) => (i.id === id ? next : i)) }, key, soft);
    return true;
  }
  /** O que a pessoa escreve numa placa. Grava enquanto digita, sem refazer o painel; campo vazio volta ao automático. */
  writeOn(id: string, p: Pick<WallItem, 'text' | 'rows'>): void {
    this.commit({ ...this.doc, wallItems: this.doc.wallItems.map((i) => {
      if (i.id !== id) return i;
      const next = { ...i, ...p };
      if (!next.text?.trim()) delete next.text;
      if (!next.rows?.some((r) => r.text?.trim() || r.way)) delete next.rows;
      return next;
    }) }, `w${id}`, true);
  }
  /** O texto da placa vira o nome da sala. A placa deixa de ter texto próprio, para acompanhar a sala se ela mudar de nome depois. */
  nameRoomFrom(plate: string, room: string, name: string): void {
    const doc = patchRoom(this.doc, room, { name, named: true });
    this.commit({ ...doc, wallItems: doc.wallItems.map((i) => { if (i.id !== plate) return i; const { text: _own, ...rest } = i; return rest; }) });
  }
  /** Texto do letreiro; `from` é ele como estava antes de digitar. `false`: não coube nem no menor tamanho. */
  writeSign(from: WallItem, text: string): boolean {
    const now = this.doc.wallItems.find((i) => i.id === from.id), next = now?.sign && signWithText(this.doc, { ...now, at: from.at, y: from.y, sign: { ...now.sign, width: from.sign!.width } }, text);
    if (!next) return false;
    this.commit({ ...this.doc, wallItems: this.doc.wallItems.map((i) => (i.id === from.id ? next : i)) }, `txt${from.id}`, true);
    return true;
  }
  fitOnWall(it: WallItem): WallItem | null { return fitOnWall(this.doc, it); }

  remove(): void {
    const s = this.sel;
    if (!s) return;
    if (s.kind === 'wall' && this.doc.walls.find((w) => w.id === s.id)?.shell) { this.toast('As quatro paredes de fora não saem. Mude o tamanho em Planta.', 'erro'); return; }
    if (s.kind === 'room') { this.removeRoom(s.id, true); return; }
    this.sel = null; this.commit(removeById(this.doc, s.id));
  }
  // ------------------------------------------------------------ salas

  /** Cria a sala no pedaço marcado. Sem divisória fechada não nasce porta. */
  makeRoom(rect: Rect): boolean {
    const made = addRoom(this.doc, rect, { role: this.newRoom.role }, this.newRoom.walls);
    if (typeof made === 'string') { this.toast(ROOM_WORDS[made], 'erro'); return false; }
    this.tool = null; this.sel = { kind: 'room', id: made.room.id };
    this.commit(made.scene);
    return true;
  }
  /** Tamanho pronto: acha sozinho um lugar livre perto do centro da vista. */
  makeRoomSized(w: number, d: number): void {
    this.cancel();
    const c = this.stage.controls.target, spot = findRoomSpot(this.doc, w, d, { x: c.x * 2, z: c.z * 2 }, this.newRoom.walls);
    if (spot) this.makeRoom(spot); else this.toast('Não achei espaço livre desse tamanho. Tente um menor ou aumente o andar em Planta.', 'erro');
  }
  patchRoom(id: string, p: Partial<Room>, key = '', soft = false): void { this.commit(patchRoom(this.doc, id, p), key, soft); }
  /** Os móveis ficam. Com `walls`, saem também as divisórias que só serviam a esta sala. */
  removeRoom(id: string, walls: boolean): void { this.sel = null; this.commit(deleteRoom(this.doc, id, walls)); this.toast(walls ? 'Sala apagada. Os móveis ficaram no lugar.' : 'A marcação saiu. Paredes e móveis ficaram.'); }

  rotate(): void {
    if (this.tool?.type === 'add') { const t = this.tool; t.item = { ...t.item, rot: ((t.item.rot + 1) % 4) as Rot }; t.manual = true; this.refreshGhost(); return; }
    const it = this.item;
    if (!it) return;
    const kids = childrenOf(this.doc.items, it), skip = new Set(kids.map((k) => k.id));
    // Testa as próximas voltas: um móvel comprido pode caber só de um lado.
    let cur = [it, ...kids];
    for (let n = 1; n <= 3; n++) {
      cur = rotateWithChildren(cur[0], cur.slice(1));
      if (canPlace(this.doc, cur[0], skip)) { this.putItems(cur); return; }
    }
    this.toast('Não cabe girado aqui. Afaste um pouco da parede ou dos vizinhos.', 'erro');
  }
  private putItems(list: FloorItem[]): void { const m = new Map(list.map((i) => [i.id, i])); this.commit({ ...this.doc, items: this.doc.items.map((i) => m.get(i.id) ?? i) }); }
  nudge(dx: number, dz: number): void {
    const it = this.item;
    if (it) {
      const kids = childrenOf(this.doc.items, it), cand = { ...it, x: it.x + dx, z: it.z + dz };
      if (canPlace(this.doc, cand, new Set(kids.map((k) => k.id)))) this.putItems([cand, ...kids.map((k) => ({ ...k, x: k.x + dx, z: k.z + dz }))]);
      return;
    }
    const w = this.hung;
    if (w) { const next = { ...w, at: w.at + dx * 0.1, y: grounded(w) ?? w.y - dz * 0.1 }; if (canHang(this.doc, next)) this.commit({ ...this.doc, wallItems: this.doc.wallItems.map((i) => (i.id === w.id ? next : i)) }, `n${w.id}`); }
  }
  duplicate(): void {
    const it = this.item, w = this.hung;
    if (it) {
      const kids = childrenOf(this.doc.items, it), r = rectOf(it), spot = nearestFree(this.doc, { ...it, id: uid('m'), x: it.x + r.w });
      if (!spot) { this.toast('Não achei espaço livre para a cópia.', 'erro'); return; }
      const copies = kids.map((k) => ({ ...k, id: uid('m'), x: k.x + spot.x - it.x, z: k.z + spot.z - it.z }));
      this.sel = { kind: 'item', id: spot.id };
      this.commit({ ...this.doc, items: [...this.doc.items, spot, ...copies] });
    } else if (w) {
      const spot = nearestHang(this.doc, { ...w, id: uid('p'), at: w.at + wallItemSize(this.doc, w).w + 0.1 });
      if (!spot) { this.toast('Não achei parede livre para a cópia.', 'erro'); return; }
      this.sel = { kind: 'wallItem', id: spot.id };
      this.commit({ ...this.doc, wallItems: [...this.doc.wallItems, spot] });
    }
  }

  // ------------------------------------------------------------ colocar coisas novas

  newItem(catalogId: string): FloorItem { return { id: uid('m'), catalogId, x: 0, z: 0, rot: 0 }; }
  newHung(catalogId: string, extra: Partial<WallItem> = {}): WallItem { return { id: uid('p'), catalogId, wallId: this.sel?.kind === 'wall' ? this.sel.id : 'n', side: 1, at: 1, y: CATALOG[catalogId].hang ?? 1.8, ...extra }; }
  pickFromShop(catalogId: string, touch: boolean): void {
    this.cancel(); this.sel = null; this.showSel();
    const wall = CATALOG[catalogId].mount === 'wall';
    if (touch) { this.autoPlace(catalogId); return; }
    this.tool = wall ? { type: 'hang', item: this.newHung(catalogId) } : { type: 'add', item: this.newItem(catalogId), manual: false };
    this.onChange('all');
  }
  /** Toque e teclado: coloca sozinho no lugar livre mais perto do centro da vista. */
  autoPlace(catalogId: string): void {
    const def = CATALOG[catalogId], c = this.stage.controls.target;
    if (def.mount === 'wall') { this.autoHang(this.newHung(catalogId, { at: wallFrame(this.doc.walls[0]).length / 2 })); return; }
    const base = { ...this.newItem(catalogId), x: Math.round(c.x * 2 - def.size[0] / 2), z: Math.round(c.z * 2 - def.size[1] / 2) };
    const spot = nearestFree(this.doc, base);
    if (!spot) { this.toast(def.mount === 'top' ? 'Isso vai em cima de uma mesa ou bancada. Coloque uma primeiro.' : 'Não achei espaço livre. Tire algo ou aumente a sala.', 'erro'); return; }
    const turned = { ...spot, rot: smartRot(this.doc, spot) };
    const it = canPlace(this.doc, turned) ? turned : spot;
    this.sel = { kind: 'item', id: it.id };
    this.commit({ ...this.doc, items: [...this.doc.items, it] });
  }
  autoHang(it: WallItem, doc = this.doc): boolean {
    // Só paredes que estão aparecendo, para a pessoa ver onde foi parar.
    const vis = this.visibleWalls(), order = [...new Set([it.wallId, ...vis])].filter((id) => vis.includes(id));
    // Vão e placa de sala moram nas divisórias: começa pela mais perto do centro da vista, do lado que a câmera vê.
    const inner = CATALOG[it.catalogId]?.only === 'inner' || it.catalogId === 'room_nameplate' || it.catalogId === 'corridor_sign';
    if (inner && !doc.walls.some((w) => w.id === it.wallId && !w.shell)) {
      const t = this.stage.controls.target, cam = this.stage.camera.position;
      const near = doc.walls.filter((w) => !w.shell && w.kind !== 'half').map((w) => { const f = wallFrame(w), at = Math.min(f.length, Math.max(0, (t.x - f.ox) * f.ux + (t.z - f.oz) * f.uz)); return { w, f, at, far: Math.hypot(f.ox + f.ux * at - t.x, f.oz + f.uz * at - t.z) }; }).sort((a, b) => a.far - b.far);
      for (const { w, f, at } of near) {
        const side = (cam.x - f.ox) * f.nx + (cam.z - f.oz) * f.nz > 0 ? 1 : -1, spot = nearestHang({ ...doc, walls: [w] }, { ...it, wallId: w.id, side, at });
        if (spot) { this.sel = { kind: 'wallItem', id: spot.id }; this.commit({ ...doc, wallItems: [...doc.wallItems, spot] }); return true; }
      }
      if (CATALOG[it.catalogId].only === 'inner') { this.toast(near.length ? 'Não achei divisória livre desse tamanho.' : 'O vão abre passagem entre salas. Puxe uma divisória primeiro.', 'erro'); return false; }
    }
    for (const wallId of [...order, it.wallId]) {
      const wall = doc.walls.find((w) => w.id === wallId);
      if (!wall) continue;
      const only = { ...doc, walls: [wall] }, spot = nearestHang(only, { ...it, wallId, at: wallId === it.wallId ? it.at : wallFrame(wall).length / 2 });
      if (spot) { this.sel = { kind: 'wallItem', id: spot.id }; this.commit({ ...doc, wallItems: [...doc.wallItems, spot] }); return true; }
    }
    this.toast('Não achei parede livre desse tamanho. Diminua ou tire um quadro.', 'erro');
    return false;
  }
  private visibleWalls(): string[] {
    const c = this.stage.camera.position;
    return this.doc.walls.filter((w) => { const f = wallFrame(w); return w.shell && (c.x - f.ox) * f.nx + (c.z - f.oz) * f.nz > 0; }).map((w) => w.id);
  }
  addSign(sign: SignProps, doc = this.doc): void { this.cancel(); this.autoHang(this.newHung('sign', { sign, y: 1.95, at: 2.2 }), doc); }
  startTool(t: Tool | null): void { this.cancel(); if (t) { this.sel = null; this.showSel(); } this.tool = t; this.onChange('all'); }
  cancel(): void {
    this.drag = null; this.shopDrag = false;
    if (this.tool) { this.tool = null; this.onChange('all'); }
    this.stage.setHidden([]); this.stage.setGhost(null); this.showSel();
  }

  // ------------------------------------------------------------ mouse e toque

  private drag: { id: string; kind: 'item' | 'wallItem'; sx: number; sy: number; moved: boolean; ox: number; oz: number; next: FloorItem | WallItem | null; ok: boolean } | null = null;
  private line: { a: [number, number]; b: [number, number] } | null = null;
  shopDrag = false;

  private aimItem(it: FloorItem, cx: number, cy: number, manual: boolean, off?: { x: number; z: number }): { item: FloorItem; ok: boolean } | null {
    const def = CATALOG[it.catalogId], top = def.mount === 'top';
    const p = this.stage.floorPoint(cx, cy, top ? 0.75 : 0);
    if (!p) return null;
    const r = rectOf(it);
    let item: FloorItem = { ...it, x: Math.round(p.x - (off?.x ?? r.w / 2)), z: Math.round(p.z - (off?.z ?? r.d / 2)) };
    if (!top) { item.x = clamp(item.x, 0, this.doc.size.w - r.w); item.z = clamp(item.z, 0, this.doc.size.d - r.d); }
    const doc = this.drag ? { ...this.doc, items: this.doc.items.filter((i) => i.id !== it.id) } : this.doc;
    if (!manual) {
      const rot = smartRot(doc, item);
      if (rot !== item.rot) { const n = { ...item, rot }, q = rectOf(n); n.x = clamp(Math.round(p.x - q.w / 2), 0, this.doc.size.w - q.w); n.z = clamp(Math.round(p.z - q.d / 2), 0, this.doc.size.d - q.d); if (canPlace(doc, n)) item = n; }
    }
    return { item, ok: canPlace(doc, item, new Set(this.drag ? childrenOf(this.doc.items, this.doc.items.find((i) => i.id === this.drag!.id) ?? it).map((c) => c.id) : [])) };
  }
  private aimHang(it: WallItem, cx: number, cy: number, off = { x: 0, z: 0 }): { item: WallItem; ok: boolean } | null {
    const p = this.stage.wallPoint(cx, cy);
    if (!p) return null;
    const cand = { ...it, wallId: p.id, side: p.side, at: Math.round((p.at - off.x) * 20) / 20, y: grounded(it) ?? Math.round((p.y - off.z) * 20) / 20 };
    const item = this.fitOnWall(cand) ?? cand;
    return { item, ok: canHang(this.doc, item) };
  }
  private refreshGhost(): void {
    const t = this.tool, p = this.pointer;
    if (!t || !p) return;
    if (t.type === 'add') { const g = this.aimItem(t.item, p.x, p.y, t.manual); if (g) { t.item = g.item; this.stage.setGhost({ kind: 'floor', ...g }); } }
    if (t.type === 'hang') { const g = this.aimHang(t.item, p.x, p.y); if (g) t.item = g.item; this.stage.setGhost(g ? { kind: 'wall', ...g } : null); }
  }
  dropTool(keep: boolean): void {
    const t = this.tool;
    if (t?.type === 'add') {
      if (!canPlace(this.doc, t.item)) { this.toast(CATALOG[t.item.catalogId].mount === 'top' ? 'Isso vai em cima de uma mesa ou bancada.' : 'Aqui está ocupado. O chão fica verde onde cabe.', 'erro'); return; }
      this.finish({ ...this.doc, items: [...this.doc.items, t.item] }, { kind: 'item', id: t.item.id }, keep ? { ...t, item: { ...t.item, id: uid('m') } } : null);
    } else if (t?.type === 'hang') {
      if (!canHang(this.doc, t.item)) { this.toast('Aqui não cabe. Mire numa parte livre da parede.', 'erro'); return; }
      this.finish({ ...this.doc, wallItems: [...this.doc.wallItems, t.item] }, { kind: 'wallItem', id: t.item.id }, keep ? { ...t, item: { ...t.item, id: uid('p') } } : null);
    }
  }
  private finish(next: OfficeScene, sel: Sel, tool: Tool | null): void { this.tool = tool; this.stage.setGhost(null); this.sel = tool ? null : sel; this.commit(next); if (tool) this.refreshGhost(); }

  moveShop(cx: number, cy: number): void { this.pointer = { x: cx, y: cy }; this.refreshGhost(); }

  private bindPointer(host: HTMLElement): void {
    const cv = this.stage.renderer.domElement, controls = this.stage.controls;
    let down: { x: number; y: number; button: number; touch: boolean } | null = null;
    host.addEventListener('pointerdown', (e) => {
      if (e.target !== cv) return;
      down = { x: e.clientX, y: e.clientY, button: e.button, touch: e.pointerType === 'touch' };
      if (this.mode !== 'edit' || e.button !== 0 || !e.isPrimary) return;
      const t = this.tool;
      if (t?.type === 'wall' || t?.type === 'area' || t?.type === 'room') {
        const p = this.stage.floorPoint(e.clientX, e.clientY);
        if (!p) return;
        const c = this.snapCorner(p); this.line = { a: c, b: c };
        controls.enabled = false; cv.setPointerCapture(e.pointerId); return;
      }
      if (t) return;
      const hit = this.stage.pick(e.clientX, e.clientY);
      if (hit?.type !== 'item' && hit?.type !== 'wallItem') return;
      // No toque, o primeiro toque seleciona e o segundo arrasta: assim dá para passear pela sala com o dedo.
      if (down.touch && this.sel?.id !== hit.id) return;
      controls.enabled = false; cv.setPointerCapture(e.pointerId);
      const d = { id: hit.id, kind: hit.type, sx: e.clientX, sy: e.clientY, moved: false, ox: 0, oz: 0, next: null, ok: false };
      if (hit.type === 'item') {
        const it = this.doc.items.find((i) => i.id === hit.id)!, p = this.stage.floorPoint(e.clientX, e.clientY, CATALOG[it.catalogId].mount === 'top' ? 0.75 : 0);
        if (p) { d.ox = p.x - it.x; d.oz = p.z - it.z; }
      } else { const it = this.doc.wallItems.find((i) => i.id === hit.id)!, p = this.stage.wallPoint(e.clientX, e.clientY); if (p?.id === it.wallId) { d.ox = p.at - it.at; d.oz = p.y - it.y; } }
      this.drag = d;
    }, true);

    host.addEventListener('pointermove', (e) => {
      if (this.mode === 'live') {
        if (e.buttons || e.pointerType !== 'mouse') return;
        const over = e.target === cv ? this.agents.pick(e.clientX, e.clientY) : null;
        this.agents.hover(over);
        cv.style.cursor = over !== null || (e.target === cv && this.spotAt(e.clientX, e.clientY)) ? 'pointer' : '';
        return;
      }
      if (!e.isPrimary) return;
      this.pointer = { x: e.clientX, y: e.clientY };
      const t = this.tool;
      if (this.line && (t?.type === 'wall' || t?.type === 'area' || t?.type === 'room')) {
        const p = this.stage.floorPoint(e.clientX, e.clientY);
        if (!p) return;
        let b = this.snapCorner(p);
        const a = this.line.a;
        if (t.type === 'wall') b = Math.abs(p.x - a[0]) >= Math.abs(p.z - a[1]) ? [b[0], a[1]] : [a[0], b[1]];
        this.line.b = b;
        this.stage.setDraft({ type: t.type === 'wall' ? 'wall' : 'area', a, b, ok: t.type === 'area' ? a[0] !== b[0] && a[1] !== b[1] : t.type === 'room' ? !roomProblem(this.doc, spanRect(a, b), this.newRoom.walls) : !!addWall(this.doc, a, b, t.kind) });
        return;
      }
      if (t) { if (!e.buttons || this.shopDrag) this.refreshGhost(); return; }
      const d = this.drag;
      if (!d) { if (!e.buttons && e.pointerType === 'mouse') { const h = this.stage.pick(e.clientX, e.clientY); cv.style.cursor = h?.type === 'item' || h?.type === 'wallItem' ? 'grab' : h?.type === 'wall' ? 'pointer' : ''; } return; }
      if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 5) return;
      if (!d.moved) { d.moved = true; this.sel = { kind: d.kind, id: d.id }; this.onChange('all'); cv.style.cursor = 'grabbing'; }
      if (d.kind === 'item') {
        const it = this.doc.items.find((i) => i.id === d.id)!, kids = childrenOf(this.doc.items, it), def = CATALOG[it.catalogId];
        const g = this.aimItem(d.next as FloorItem ?? it, e.clientX, e.clientY, !def.seat, { x: d.ox, z: d.oz });
        if (!g) return;
        d.next = g.item; d.ok = g.ok;
        this.stage.setHidden([it.id, ...kids.map((k) => k.id)]);
        this.stage.setGhost({ kind: 'floor', ...g, extra: kids.map((k) => ({ ...k, x: k.x + g.item.x - it.x, z: k.z + g.item.z - it.z })) });
      } else {
        const it = this.doc.wallItems.find((i) => i.id === d.id)!, g = this.aimHang(it, e.clientX, e.clientY, { x: d.ox, z: d.oz });
        d.next = g?.item ?? null; d.ok = !!g?.ok;
        this.stage.setHidden([it.id]); this.stage.setGhost(g ? { kind: 'wall', ...g } : null);
      }
    });

    const up = (e: PointerEvent): void => {
      controls.enabled = true;
      const start = down; down = null;
      if (this.mode === 'live') {
        if (!start || !e.isPrimary || start.button !== 0 || Math.hypot(e.clientX - start.x, e.clientY - start.y) >= 6) return;
        const id = this.agents.pick(e.clientX, e.clientY);
        if (id !== null) { this.agents.onPick(id); return; }
        const spot = this.spotAt(e.clientX, e.clientY);
        if (spot === 'lift') this.onLift(); else if (spot && this.stage.face(spot.id)) this.onQuota();
        return;
      }
      if (this.mode !== 'edit' || !start || !e.isPrimary) return;
      const still = Math.hypot(e.clientX - start.x, e.clientY - start.y) < 6, t = this.tool;
      if (this.line && t) { const { a, b } = this.line; this.line = null; this.finishLine(a, b, t); return; }
      if (t) { if (still && start.button === 0) { this.pointer = { x: e.clientX, y: e.clientY }; this.refreshGhost(); this.dropTool(e.shiftKey); } return; }
      const d = this.drag; this.drag = null; cv.style.cursor = '';
      if (d?.moved) {
        this.stage.setHidden([]); this.stage.setGhost(null);
        if (d.next && d.ok) {
          if (d.kind === 'item') { const n = d.next as FloorItem, it = this.doc.items.find((i) => i.id === d.id)!; this.putItems([n, ...childrenOf(this.doc.items, it).map((k) => ({ ...k, x: k.x + n.x - it.x, z: k.z + n.z - it.z }))]); }
          else this.commit({ ...this.doc, wallItems: this.doc.wallItems.map((i) => (i.id === d.id ? (d.next as WallItem) : i)) });
        } else this.toast('Ali não cabe, então voltou para o lugar.', 'erro');
        this.showSel(); return;
      }
      if (!still || start.button !== 0) return;
      const hit = this.stage.pick(e.clientX, e.clientY);
      if (!hit) { this.select(null); return; }
      if (hit.type === 'floor') {
        if (this.tab === 'salas') { const r = roomAt(this.doc, hit.x / 2, hit.z / 2); this.select(r ? { kind: 'room', id: r.id } : null); return; }
        const p = [...this.doc.patches].reverse().find((q) => hit.x >= q.x && hit.z >= q.z && hit.x < q.x + q.w && hit.z < q.z + q.d);
        this.select(p && this.tab === 'pintura' ? { kind: 'patch', id: p.id } : null);
      } else if (hit.type === 'wall') { this.tab = this.tab === 'logo' ? 'logo' : 'pintura'; this.select({ kind: 'wall', id: hit.id }, hit.side); }
      else { if (hit.type === 'wallItem' && this.doc.wallItems.find((i) => i.id === hit.id)?.sign) this.tab = 'logo'; this.select({ kind: hit.type, id: hit.id }); }
    };
    host.addEventListener('pointerup', up);
    host.addEventListener('pointercancel', () => { down = null; if (this.line) { this.line = null; this.stage.setDraft(null); } controls.enabled = true; if (this.drag) { this.drag = null; this.stage.setHidden([]); this.stage.setGhost(null); this.showSel(); } });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  /** O que responde ao clique no modo Ver: elevador, escada ou painel de cotas. */
  private spotAt(cx: number, cy: number): 'lift' | { id: string } | null {
    const hit = this.stage.pick(cx, cy), it = hit?.type === 'wallItem' ? this.doc.wallItems.find((i) => i.id === hit.id) : hit?.type === 'item' ? this.doc.items.find((i) => i.id === hit.id) : undefined;
    return !it ? null : CATALOG[it.catalogId]?.lift ? 'lift' : it.catalogId === 'quota_wall' || it.catalogId === 'quota_board' ? { id: it.id } : null;
  }
  private snapCorner(p: { x: number; z: number }): [number, number] {
    return [clamp(Math.round(p.x), 0, this.doc.size.w), clamp(Math.round(p.z), 0, this.doc.size.d)];
  }
  private finishLine(a: [number, number], b: [number, number], t: Tool): void {
    this.stage.setDraft(null);
    if (t.type === 'wall') {
      if (a[0] === b[0] && a[1] === b[1]) { this.toast('Clique e arraste para puxar a parede.', 'erro'); return; }
      const next = addWall(this.doc, a, b, t.kind);
      if (next) this.commit(next); else this.toast('Tem móvel no caminho dessa parede.', 'erro');
    } else if (t.type === 'room') {
      if (a[0] === b[0] || a[1] === b[1]) this.toast('Clique e arraste para marcar a sala.', 'erro'); else this.makeRoom(spanRect(a, b));
    } else if (t.type === 'area') {
      const w = Math.abs(a[0] - b[0]), d = Math.abs(a[1] - b[1]);
      if (!w || !d) { this.toast('Clique e arraste para marcar a área.', 'erro'); return; }
      this.commit({ ...this.doc, patches: [...this.doc.patches, { id: uid('f'), x: Math.min(a[0], b[0]), z: Math.min(a[1], b[1]), w, d, floor: this.areaPaint }] });
    }
  }

  private key(e: KeyboardEvent): void {
    const el = e.target as HTMLElement, typing = el.matches?.('input:not([type=range]):not([type=color]):not([type=checkbox]), textarea, select');
    if (document.querySelector('dialog[open]')) return;
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    // Teclado de outro painel da tela não mexe no escritório.
    if (typing || e.defaultPrevented || (el !== document.body && !this.root.contains(el))) return;
    if (this.mode === 'live' || this.stage.lost) return;
    const run = (f: () => void): void => { e.preventDefault(); f(); };
    if (mod && k === 'z') return run(() => (e.shiftKey ? this.redo() : this.undo()));
    if (mod && k === 'y') return run(() => this.redo());
    if (mod && k === 'd') return run(() => this.duplicate());
    if (mod || e.altKey) return;
    if (k === 'r') return run(() => this.rotate());
    if (k === 'escape') return run(() => { if (this.tool || this.drag) this.cancel(); else this.select(null); });
    if ((k === 'delete' || k === 'backspace') && this.sel) return run(() => this.remove());
    const arrow = ({ arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] } as Record<string, [number, number]>)[k];
    if (arrow && (this.item || this.hung) && !el.matches?.('input, [role=radio]')) run(() => this.nudge(...arrow));
  }
}
const spanRect = (a: [number, number], b: [number, number]): Rect => ({ x: Math.min(a[0], b[0]), z: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), d: Math.abs(a[1] - b[1]) });
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
