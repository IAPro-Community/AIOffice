// Os agentes reais dentro da cena 3D: bonecos em pixel art, sempre virados para a câmera.
// A lista chega inteira a cada 2 s; aqui só muda o que mudou. Texto de agente entra como texto puro.
import * as THREE from 'three';
import { iconSprite, type HeldItem, type IconName, type Pose } from '@aioffice/client/src/art/index.ts';
import type { AgentTalk, EditorAgent } from '../../app/contracts.ts';
import { assignSeats, breakSpots, dutyOf, entriesOf, leisureSpots, seatsOf, standingCells, talkSpots, WalkMap, type Duty, type Entry, type Leisure, type Seat } from '../model/crew.ts';
import { DROWSY, elapsed, HABITS, LINGER, waitOf, waitShown, type Habits, type Wait } from '../model/habits.ts';
import { HALF, roomAt, type OfficeScene, type Room } from '../model/scene.ts';
import { bondBetween, personaFor } from '../../social/persona.ts';
import { betFor, keenness, playRps, rivalScore, type Beat, type Side } from '../../social/rps.ts';
import type { Season } from '../model/season.ts';
import { SoundCues, type Cue, type Scene as Heard } from '../model/sound.ts';
import { Figure, lookOf, looksKey, Wardrobe } from './figure.ts';
import { freeSheets, sheetOf } from './sheets.ts';
import type { Stage } from './stage.ts';

const SPEED = 1.15, RUSH = 2.2, GAP = 0.95;
/** Chance de quem está livre ir para um sofá, café ou jogo, pelo uso da sala. */
const PAUSE: Partial<Record<Room['role'], number>> = { cafe: 0.8, lounge: 0.8, reception: 0.55, meeting: 0.95 };
/** Segundos para passar pela porta, e distância em que o elevador já abre para quem vai embora. */
const PASS = 0.35, CALL = 1.4;
const STATUS: Record<EditorAgent['status'], string> = { working: 'trabalhando', waiting_user: 'precisa de você', idle: 'livre', shell: 'rodando um comando', done: 'terminou', offline: 'desligado' };

/** Chegando ou saindo por uma entrada. `gone`: já entrou, falta a porta fechar. */
interface Gate { entry: Entry; out: boolean; gone: boolean; t: number }
interface Actor {
  id: string; info: EditorAgent; duty: Duty; fig: Figure; label: HTMLButtonElement; nameEl: HTMLElement;
  x: number; z: number; face: [number, number]; pose: Pose; held: HeldItem;
  /** Assento reservado; `sitting` só depois de chegar nele. */
  seat: Seat | null; sitting: boolean; spot: Leisure | null;
  /** Sala onde a casca mandou ficar; `null` = qualquer lugar do andar. */
  room: Room | null;
  /** Saiu da lista: anda até a saída e some. */
  leaving: boolean;
  /** Segundos antes de aparecer na entrada: quem chega junto não sai um em cima do outro. */
  delay: number; speed: number;
  gate: Gate | null;
  /** Quanto do corpo já passou pela porta, de 0 a 1. */
  show: number;
  /** Você clicou nele no meio do caminho: para onde está até perder o destaque. */
  stopped: boolean;
  path: [number, number][]; wait: number; t: number;
  /** Quando entrou no estado atual, pelo relógio deste aparelho. */
  since: number;
  /** Rodando um comando, sentado: em que ponto da espera está, e quanto falta para a próxima giradinha na cadeira. */
  waiting: Wait | null; spin: number;
  /** Balão curto acima do nome e enfeite ao lado da cabeça, como estão na tela agora. */
  bubble: string; mark: string;
}
/** Dois livres jogando jokenpô. Sem `beats`: ainda estão indo um até o outro. */
interface Duel { two: [Actor, Actor]; spots: [Leisure, Leisure]; beats: Beat[] | null; i: number; left: number; bet: number; again: boolean; rematch: boolean }
/** Segundos até o primeiro jokenpô, entre um e outro, e o tempo para os dois se encontrarem. */
const DUEL_FIRST = 20, DUEL_GAP = 35, DUEL_MEET = 25, COIN_MS = 1900;
/** Segundos sem ninguém até a sala apagar a luz, e de quanto em quanto tempo se olha isso. */
const LIGHTS_OFF = 3, LOOK_EVERY = 0.4, SPIN = 0.8;

export class Agents {
  onPick: (id: string) => void = () => {};
  /** Avisa quando a quantidade de bonecos muda. */
  onCount: () => void = () => {};
  /** Som que a cena sugere agora. `null`: som desligado, nem se faz a conta. */
  onCue: ((c: Cue) => void) | null = null;
  /** Moedas de um agente, e o fim de uma partida: a casca cuida da carteira e devolve quanto mudou de mãos. */
  coinsOf: (id: string) => number = () => 0;
  onMatch: (winner: string, loser: string, bet: number) => number = () => 0;
  private duel: Duel | null = null;
  private nextDuel = DUEL_FIRST;
  private readonly cues = new SoundCues();
  /** Já recebeu ao menos uma lista: antes disso não dá para dizer que não há ninguém. */
  known = false;
  /** Já houve gente neste andar, ou ele está aberto e vazio há um tempo. */
  private met = false;
  private opened = performance.now();

  private readonly actors = new Map<string, Actor>();
  private readonly group = new THREE.Group();
  private readonly wardrobe = new Wardrobe();
  private readonly labels = document.createElement('div');
  private readonly ring: THREE.Mesh;
  private readonly shadow = { geo: new THREE.CircleGeometry(0.3, 18).rotateX(-Math.PI / 2), mat: new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }) };
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');
  private habits: Habits = { ...HABITS };
  /** Quanto falta para olhar de novo quem está em cada sala, e desde quando cada uma está vazia. */
  private rounds = 0;
  private readonly left = new Map<string, number>();
  private doc: OfficeScene;
  private map: WalkMap;
  private seats: Seat[];
  private spots: Leisure[] = [];
  private entries: Entry[] = [];
  private readonly cells = new Map<string, number[]>();
  /** Onde dá para ficar parado, e as mesmas células como conjunto. */
  private standing: number[] = [];
  private still = new Set<number>();
  /** Relógio comum: numa conversa, fala um de cada vez. */
  private clock = 0;
  private visible = false;
  private focused: string | null = null;
  private over: string | null = null;
  /** Balões, por agente: também de quem ainda não chegou a este andar. */
  private readonly talks = new Map<string, AgentTalk>();
  private pendingFly = false;
  /** Onde o destacado estava no quadro anterior, para a câmera ir junto. */
  private seen: { id: string; x: number; z: number } | null = null;

  constructor(private readonly stage: Stage, doc: OfficeScene) {
    this.doc = doc; this.map = new WalkMap(doc); this.seats = seatsOf(doc); this.survey();
    this.labels.className = 'labels';
    this.labels.hidden = true;
    stage.host.append(this.labels);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#7cc8ff', transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }));
    this.ring.visible = false; this.ring.renderOrder = 4;
    this.group.visible = false; this.group.add(this.ring);
    stage.scene.add(this.group);
  }

  get count(): number { let n = 0; for (const a of this.actors.values()) if (!a.leaving) n++; return n; }

  /** Lugares de pausa e entradas do andar aberto. */
  private survey(): void {
    const { doc, map } = this, halls = new Set((doc.rooms ?? []).filter((r) => r.role === 'corridor').map((r) => r.id));
    this.entries = entriesOf(doc, map); this.cells.clear();
    this.standing = standingCells(doc, map, this.entries); this.still = new Set(this.standing);
    // Corredor é só passagem: bebedouro ou banco nele não segura ninguém.
    const spots = [...breakSpots(doc, map), ...leisureSpots(doc, map)].filter((s) => !s.room || !halls.has(s.room));
    this.spots = [...spots, ...talkSpots(doc, map, [...spots, ...spots.flatMap((s) => (s.sit ? [{ ...s.sit, face: s.face }] : []))], this.still)];
  }

  // ------------------------------------------------------------ entradas

  setHabits(h: Habits): void {
    this.habits = h; this.labels.classList.toggle('mute', !h.names);
    for (const a of this.actors.values()) this.write(a);
    this.left.clear(); this.rounds = 0; this.wake();
  }
  setSeason(s: Season): void {
    if (s === this.wardrobe.season) return;
    this.wardrobe.season = s;
    // O quadro novo entra antes de soltar os antigos.
    const old = new Set([...this.actors.values()].map((a) => looksKey(a.info.seed, a.info.parts)));
    for (const id of old) this.wardrobe.drop(id);
    this.wake();
  }
  /** Quem está fazendo barulho, e de que lado da tela. */
  private listen(): void {
    if (!this.onCue) return;
    const { stage } = this, cam = stage.camera.position, far = cam.distanceTo(stage.controls.target), s = { lifts: [], typing: [], rallies: [], arcades: [], near: THREE.MathUtils.clamp(14 / Math.max(1, far), 0.45, 1) } as { lifts: Heard['lifts'][number][]; typing: Heard['typing'][number][]; rallies: Heard['rallies'][number][]; arcades: Heard['arcades'][number][]; near: number };
    for (const l of stage.openLifts()) { const x = stage.across(l.x, l.y, l.z); s.lifts.push({ id: l.id, x: x ?? 0, seen: x !== null }); }
    const tables = new Map<string, number>();
    for (const a of this.actors.values()) {
      if (a.path.length || a.gate || a.leaving || a.delay > 0) continue;
      const typing = a.duty === 'work' && a.info.status === 'working' && a.sitting && a.pose === 'type', play = a.duty === 'roam' && a.spot?.kind === 'play' && (a.pose === 'play' || a.pose === 'use');
      if (!typing && !play) continue;
      const x = stage.across(a.x, 0.9, a.z);
      if (x === null) continue;
      if (typing) s.typing.push({ x });
      else if (a.pose === 'use') s.arcades.push({ x });
      else { const id = a.spot!.id.split(':')[0]; tables.set(id, x); }
    }
    for (const [id, x] of tables) s.rallies.push({ id, x });
    for (const c of this.cues.next(performance.now(), s)) this.onCue(c);
  }
  /** Sala sem ninguém apaga a luz; quem entra acende. Montando, ou antes de saber quem está aqui, tudo aceso. */
  private lights(): void {
    const { rooms = [] } = this.doc;
    if (!this.visible || !this.habits.dim || !this.known) { this.left.clear(); this.stage.setEmpty([]); return; }
    const used = new Set([...this.actors.values()].filter((a) => a.delay <= 0).flatMap((a) => roomAt(this.doc, a.x, a.z)?.id ?? [])), off: string[] = [];
    for (const r of rooms) {
      if (r.role === 'corridor') continue;
      if (used.has(r.id)) { this.left.delete(r.id); continue; }
      // Na primeira olhada a sala vazia já aparece apagada; depois, espera um pouco quem só saiu.
      const at = this.left.get(r.id) ?? (this.clock > 1 ? this.clock : -LIGHTS_OFF);
      this.left.set(r.id, at);
      if (!this.actors.size || this.clock - at >= LIGHTS_OFF) off.push(r.id);
    }
    this.stage.setEmpty(off);
  }

  setVisible(on: boolean): void {
    this.visible = on; this.group.visible = on; this.labels.hidden = !on;
    if (!on) for (const a of [...this.actors.values()]) { a.delay = 0; this.through(a); if (a.leaving) this.removeActor(a); }
    this.wake();
  }

  setDoc(doc: OfficeScene): void {
    const old = this.doc;
    this.doc = doc;
    // Outro andar: os bonecos deste não atravessam para lá. A próxima lista já chega posicionada.
    if (old.id !== doc.id) { for (const a of [...this.actors.values()]) this.removeActor(a); this.known = this.met = false; this.opened = performance.now(); this.left.clear(); this.clock = 0; }
    // Cor, luz e nome não mexem em quem está onde.
    const shape = (d: OfficeScene) => JSON.stringify(d.rooms?.map((r) => [r.id, r.role, r.x, r.z, r.w, r.d]) ?? []);
    if (old.items === doc.items && old.walls === doc.walls && old.wallItems === doc.wallItems && old.size === doc.size && (old.rooms === doc.rooms || shape(old) === shape(doc))) return;
    this.map = new WalkMap(doc); this.seats = seatsOf(doc); this.survey();
    for (const a of [...this.actors.values()]) { if (a.leaving) this.removeActor(a); else { a.delay = 0; this.through(a); a.room = this.roomFor(a.info); } }
    const seats = this.assign();
    for (const a of this.actors.values()) {
      const s = seats.get(a.id) ?? null;
      if (a.sitting && s && a.seat && s.id === a.seat.id && s.x === a.seat.x && s.z === a.seat.z) { a.seat = s; a.face = s.face; continue; }
      this.leave(a); a.seat = s; this.plan(a, true);
    }
    this.wake();
  }

  setAgents(list: readonly EditorAgent[]): void {
    // Ao abrir, a casca pode mandar uma lista vazia antes da de verdade: quem já estava no andar não chega de elevador.
    const early = performance.now() - this.opened < 3000, first = !this.met && (early || !this.known), before = this.count, seen = new Set<string>(), changed: Actor[] = [], fresh: Actor[] = [];
    this.known = true; this.met = !first || list.length > 0;
    for (const info of list) {
      const duty = dutyOf(info.status);
      if (!duty || seen.has(info.id)) continue;
      seen.add(info.id);
      const a = this.actors.get(info.id);
      if (!a) { fresh.push(this.create(info, duty)); continue; }
      const old = looksKey(a.info.seed, a.info.parts);
      if (old !== looksKey(info.seed, info.parts)) { a.fig.dress(info.seed, info.parts); a.info = { ...a.info, seed: info.seed, parts: info.parts }; this.dropTextures(old); }
      a.fig.character = this.sheetFor(info);
      const room = this.roomFor(info);
      if (a.duty !== duty || a.room?.id !== room?.id || a.leaving) { a.duty = duty; if (a.leaving) { a.leaving = false; this.through(a); a.label.classList.remove('bye'); } changed.push(a); }
      a.room = room;
      const same = a.info.name === info.name && a.info.status === info.status && a.info.activity === info.activity;
      if (a.info.status !== info.status || a.info.since !== info.since) a.since = info.since ?? (a.info.status === info.status ? a.since : Date.now());
      a.info = info;
      if (!same) this.write(a);
    }
    const instant = !this.visible || this.calm.matches;
    for (const a of [...this.actors.values()]) if (!seen.has(a.id) && !a.leaving) this.sendOff(a, instant || first);
    if (changed.length || fresh.length || before !== this.count) {
      const seats = this.assign();
      // Chegando muita gente junto, o intervalo encurta: ninguém espera mais de uns 6 s para aparecer.
      let queue = 0; const gap = Math.min(0.9, 6 / Math.max(1, fresh.length));
      for (const a of this.actors.values()) {
        if (a.leaving) continue;
        const s = seats.get(a.id) ?? null, isNew = fresh.includes(a);
        if (!isNew && !changed.includes(a) && s?.id === a.seat?.id) continue;
        if (isNew && !first) { const e = this.entryFor(a), p = e ?? this.freeSpot(a); a.x = p.x; a.z = p.z; if (e && !instant) { a.face = e.face; a.delay = queue++ * gap; a.gate = { entry: e, out: false, gone: false, t: 0 }; a.show = 0; if (e.top) { a.x = e.top.x; a.z = e.top.z; } } }
        a.seat = s; this.plan(a, instant || (isNew && first));
      }
    }
    if (first || before !== this.count) this.onCount();
    if (this.pendingFly) this.fly();
    this.wake();
  }

  focus(id: string | null): void {
    this.focused = id; this.pendingFly = id !== null;
    for (const a of this.actors.values()) { a.label.classList.toggle('on', a.id === id); a.stopped = a.id === id && a.duty === 'roam' && a.path.length > 0 && !a.gate && !a.leaving; }
    this.fly(); this.wake();
  }

  /** Mouse em cima do boneco: a etiqueta avisa o que o clique faz. */
  hover(id: string | null): void {
    if (id === this.over) return;
    if (this.over !== null) this.actors.get(this.over)?.label.classList.remove('over');
    this.over = id;
    if (id !== null) this.actors.get(id)?.label.classList.add('over');
  }

  setTalk(id: string, talk: AgentTalk | null): void {
    if (talk) this.talks.set(id, talk); else this.talks.delete(id);
    const a = this.actors.get(id);
    if (a) { this.say(a); this.wake(); }
  }

  /** Moedas que entraram ou saíram, subindo ao lado do nome. */
  showCoins(id: string, delta: number): void {
    const a = this.actors.get(id);
    if (!a || !delta || !this.visible || a.leaving) return;
    a.label.querySelector('.coin')?.remove();
    const s = document.createElement('span'); s.className = delta > 0 ? 'coin' : 'coin less';
    s.append(this.icon('coin'), `${delta > 0 ? '+' : '−'}${Math.abs(delta)}`);
    a.label.append(s); setTimeout(() => s.remove(), COIN_MS);
  }

  /** Boneco sob o ponteiro, ignorando a parte vazia do desenho. */
  pick(cx: number, cy: number): string | null {
    if (!this.visible) return null;
    for (const h of this.stage.hits(cx, cy, [...this.actors.values()].filter((a) => a.fig.mesh.visible && !a.leaving).map((a) => a.fig.mesh))) if (h.uv && Math.abs(h.uv.x - 0.5) < 0.4) return h.object.userData.agent as string;
    return null;
  }

  dispose(): void {
    for (const a of [...this.actors.values()]) this.removeActor(a);
    this.stage.scene.remove(this.group); this.labels.remove();
    this.shadow.geo.dispose(); this.shadow.mat.dispose(); freeSheets(); this.ring.geometry.dispose(); (this.ring.material as THREE.Material).dispose();
  }

  // ------------------------------------------------------------ entra e sai

  private create(info: EditorAgent, duty: Duty): Actor {
    const fig = new Figure(this.group, this.wardrobe, this.shadow, info.seed, this.sheetFor(info), info.parts);
    fig.mesh.userData.agent = info.id;
    const label = document.createElement('button'), nameEl = document.createElement('span');
    label.type = 'button'; nameEl.className = 'who'; label.append(nameEl);
    label.addEventListener('click', () => this.onPick(info.id));
    // A roda do mouse em cima do nome continua aproximando a câmera.
    label.addEventListener('wheel', (e) => { e.preventDefault(); this.stage.renderer.domElement.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
    this.labels.append(label);
    const mid = { x: (this.doc.size.w * HALF) / 2, z: (this.doc.size.d * HALF) / 2 };
    const a: Actor = { id: info.id, info, duty, fig, label, nameEl, ...mid, face: [0, 1], pose: 'stand', held: 'none', seat: null, sitting: false, spot: null, room: this.roomFor(info), leaving: false, gate: null, show: 1, delay: 0, speed: SPEED, stopped: false, path: [], wait: 1 + Math.random() * 3, t: Math.random() * 2, since: info.since ?? Date.now(), waiting: null, spin: 6 + Math.random() * 10, bubble: '', mark: '' };
    label.classList.toggle('on', this.focused === info.id);
    this.actors.set(info.id, a); this.write(a); this.say(a);
    return a;
  }
  /** Saiu da lista: vai embora pela porta ou pelo elevador. Sem saída no caminho, some na hora. */
  private sendOff(a: Actor, instant: boolean): void {
    const exit = this.entries.find((e) => this.map.path(a, e) !== null);
    if (instant || !exit || a.delay > 0 || (a.gate && !a.gate.out && a.show < 0.5)) { this.removeActor(a); return; }
    this.leave(a); a.seat = null; a.leaving = true; a.label.classList.add('bye'); a.label.querySelector('.call')?.remove(); this.bubble(a, ''); this.mark(a, '');
    a.show = 1; a.gate = { entry: exit, out: true, gone: false, t: 0 };
    this.go(a, exit, false);
    if (exit.top) a.path.push([exit.top.x, exit.top.z]);
  }
  /** Fora de qualquer porta: corpo inteiro à vista. */
  private through(a: Actor): void {
    // Largado no meio da escada: volta para o pé dela.
    if (a.gate?.entry.top && this.rise(a) > 0) { a.x = a.gate.entry.x; a.z = a.gate.entry.z; }
    a.gate = null; a.show = 1; a.fig.clip(1);
  }
  /** Altura na escada, pelo tanto já subido. */
  private rise(a: Actor): number {
    const e = a.gate?.entry;
    if (!e?.top) return 0;
    const dx = e.top.x - e.x, dz = e.top.z - e.z, k = ((a.x - e.x) * dx + (a.z - e.z) * dz) / (dx * dx + dz * dz);
    return THREE.MathUtils.clamp(k, 0, 1) * e.top.y;
  }
  /** Passa pela porta. Devolve `true` enquanto o boneco espera parado nela; pode tirar o ator do mapa. */
  private atGate(a: Actor, dt: number, hold: Set<string>): boolean {
    const g = a.gate;
    if (!g) return false;
    const { entry: e } = g, lift = e.kind === 'elevator', open = lift ? this.stage.liftOpen(e.id) : 1;
    if (!g.out) {
      if (lift) hold.add(e.id);
      if (a.show < 1) {
        if (open > 0.15) a.show = Math.min(1, a.show + dt / PASS);
        a.fig.clip(Math.min(a.show, open));
        if (a.show < 1 || open < 0.98) { a.show = Math.min(a.show, 0.999); return true; }
      }
      a.fig.clip(1);
      if (Math.hypot(a.x - e.x, a.z - e.z) > 0.8 && this.rise(a) === 0 || !a.path.length) a.gate = null;
      return false;
    }
    if (a.path.length) { const [x, z] = a.path.at(-1)!; if (lift && Math.hypot(a.x - x, a.z - z) < CALL) hold.add(e.id); return false; }
    a.face = [-e.face[0] || 0, -e.face[1] || 0]; a.pose = 'stand'; a.held = 'none'; g.t += dt;
    if (!g.gone) { if (lift) hold.add(e.id); if (open < 0.98) return true; g.gone = true; g.t = 0; }
    // Quem segura a porta para outro faz a cabine levar este antes de ela fechar.
    if (!lift || g.t > 0.7) a.show = Math.max(0, a.show - dt / PASS);
    a.fig.clip(Math.min(a.show, open));
    if (lift ? open < 0.02 || g.t > 6 : a.show <= 0) this.removeActor(a);
    return true;
  }
  private removeActor(a: Actor): void {
    this.actors.delete(a.id); a.fig.dispose(); a.label.remove();
    this.dropTextures(looksKey(a.info.seed, a.info.parts));
  }
  private dropTextures(id: string): void {
    if (![...this.actors.values()].some((a) => looksKey(a.info.seed, a.info.parts) === id)) this.wardrobe.drop(id);
  }
  /** Pede a folha já; enquanto ela não chega, o boneco aparece pelo gerador. */
  private sheetFor(info: EditorAgent): string | undefined {
    const id = info.character;
    if (id) sheetOf(id, () => this.stage.invalidate());
    return id;
  }
  private write(a: Actor): void {
    const { name, status, activity } = a.info, word = STATUS[status];
    a.nameEl.textContent = name;
    a.label.dataset.status = status;
    a.label.title = activity ? `${name}: ${word}. ${activity}` : `${name}: ${word}`;
    a.label.setAttribute('aria-label', a.label.title);
    const old = a.label.querySelector('.call');
    const call = a.duty === 'help' && this.habits.bubbles !== 'none';
    if (call && !old) { const s = document.createElement('span'); s.className = 'call'; s.textContent = 'Precisa de você'; a.label.prepend(s); }
    else if (!call) old?.remove();
  }
  /** Desenho pequeno em pixel art, para o balão e para o enfeite. */
  private icon(name: IconName): HTMLCanvasElement {
    const src = iconSprite(name).canvas, c = document.createElement('canvas');
    c.width = src.width; c.height = src.height; c.getContext('2d')!.drawImage(src, 0, 0);
    c.style.width = `${src.width * 2}px`; c.style.height = `${src.height * 2}px`;
    return c;
  }
  /** Balão curto acima do nome: o que está fazendo, ou o comando que espera e há quanto tempo. */
  private bubble(a: Actor, text: string, icon?: IconName): void {
    const key = text && `${icon ?? ''}|${text}`;
    if (a.bubble === key) return;
    const was = a.bubble.split('|', 1)[0]; a.bubble = key;
    let b = a.label.querySelector<HTMLElement>('.does');
    if (!text) { b?.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'does'; b.append(document.createElement('span')); a.label.insertBefore(b, a.nameEl); }
    b.querySelector('span')!.textContent = text;
    if (was !== (icon ?? '') || !b.querySelector('canvas')) { b.querySelector('canvas')?.remove(); if (icon) b.prepend(this.icon(icon)); }
  }
  /** Enfeite ao lado da cabeça: teia de quem espera há muito tempo, ou o sono. */
  private mark(a: Actor, name: IconName | ''): void {
    if (a.mark === name) return;
    a.mark = name; a.label.querySelector('.mark')?.remove();
    if (name) { const m = document.createElement('span'); m.className = `mark ${name}`; m.append(this.icon(name)); a.label.append(m); }
  }
  /** Quem roda um comando na cadeira: pipoca, depois braços cruzados e voltinhas, teia e, por fim, sono. */
  private hold(a: Actor, ms: number, dt: number): { pose: Pose; held: HeldItem; face: [number, number] } | null {
    a.waiting = a.info.status === 'shell' && a.duty === 'work' && !a.path.length && a.sitting && !a.gate ? waitOf(ms) : null;
    if (!a.waiting) return null;
    if (a.waiting === 'nap') return { pose: 'sleep', held: 'none', face: a.face };
    if (a.waiting === 'popcorn') return { pose: 'wait', held: 'popcorn', face: a.face };
    let face = a.face;
    if (a.waiting === 'restless' && !this.calm.matches) {
      a.spin -= dt;
      if (a.spin <= -SPIN) a.spin = 15 + Math.random() * 10;
      else if (a.spin < 0) { const r = Math.atan2(a.face[0], a.face[1]) + (-a.spin / SPIN) * Math.PI * 2; face = [Math.sin(r), Math.cos(r)]; }
    }
    return { pose: 'wait', held: 'none', face };
  }
  /** Balão e enfeite deste instante, conforme o que se escolheu ver. */
  private tell(a: Actor, ms: number, asleep: boolean): void {
    const near = a.id === this.focused || a.id === this.over, mode = this.habits.bubbles, busy = a.duty === 'work' && !a.leaving && !this.talks.has(a.id), turn = this.turn(a);
    this.mark(a, a.waiting === 'cobweb' ? 'cobweb' : a.waiting === 'nap' || asleep ? 'zzz' : '');
    if (turn?.say && mode !== 'none') { this.bubble(a, turn.say, turn.icon); return; }
    const does = (a.info.activity ?? '').trim();
    if (busy && a.info.status === 'shell' && waitOf(ms) && mode !== 'none' && (mode === 'all' || near || waitShown(ms))) {
      this.bubble(a, `${does || 'Comando'} · ${elapsed(ms)}`, !this.calm.matches && Math.floor(ms / 1200) % 2 ? 'hourglass_flip' : 'hourglass');
    } else this.bubble(a, busy && mode === 'all' ? does : '');
  }
  /** Balão da conversa, acima do nome: seu pedido, a resposta e em que pé está. */
  private say(a: Actor): void {
    const t = this.talks.get(a.id);
    a.label.querySelector('.talk')?.remove(); a.label.classList.toggle('talking', !!t);
    if (!t) return;
    const line = (cls: string, text: string): HTMLElement => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
    const box = line('talk', ''); box.dataset.tone = t.tone;
    box.append(line('you', `Você: ${t.said}`), ...(t.reply ? [line('reply', t.reply)] : []), line('state', t.state));
    a.label.prepend(box);
  }
  /** Dando atenção a você: vira para a câmera, anota o pedido e fala a resposta. Quem trabalha segue na mesa. */
  private attend(a: Actor): { pose: Pose; held: HeldItem } | null {
    const t = this.talks.get(a.id);
    if (a.leaving || a.gate || a.duty === 'work' || (a.path.length && !a.stopped) || (!t && (a.id !== this.focused || a.duty === 'help'))) return null;
    if (a.sitting) return { pose: 'sit', held: a.held === 'coffee' ? 'coffee' : 'none' };
    return t?.reply ? { pose: 'talk', held: 'none' } : t?.tone === 'open' ? { pose: 'read', held: 'papers' } : { pose: 'stand', held: 'none' };
  }

  // ------------------------------------------------------------ quem vai para onde

  /** Corredor não é lugar de ficar: quem for mandado para lá usa o resto do andar. */
  private roomFor(info: EditorAgent): Room | null { return this.doc.rooms?.find((r) => r.id === info.roomId && r.role !== 'corridor') ?? null; }
  private assign(): Map<string, Seat> {
    const workers = [...this.actors.values()].filter((a) => a.duty === 'work' && !a.leaving);
    return assignSeats(workers.map((a) => a.id), this.seats, new Map(workers.flatMap((a) => (a.seat ? [[a.id, a.seat.id] as [string, string]] : []))), (id) => this.actors.get(id)?.room?.id);
  }
  /** Chão onde o boneco pode ficar em pé. */
  private ground(a: Actor): number[] {
    if (!a.room) return this.standing;
    let c = this.cells.get(a.room.id);
    if (!c) {
      const r = a.room;
      c = this.map.inside(r);
      const calm = c.filter((k) => this.still.has(k)); if (calm.length) c = calm;
      if (!c.length) c = this.map.open.filter((k) => { const p = this.map.at(k); return roomAt(this.doc, p.x, p.z) === r; });
      if (!c.length) { const k = this.map.nearest((r.x + r.w / 2) * HALF, (r.z + r.d / 2) * HALF); c = k === null ? [] : [k]; }
      this.cells.set(r.id, c);
    }
    return c;
  }
  /** Entrada de onde dá para chegar a pé no lugar do agente. */
  private entryFor(a: Actor): Entry | undefined {
    const want = new Set(a.seat ? [] : this.ground(a).map((c) => this.map.region(c)));
    return this.entries.find((e) => !want.size || want.has(this.map.region(e.cell)));
  }
  private goalOf(a: Actor): { x: number; z: number } { const l = a.path.at(-1); return l ? { x: l[0], z: l[1] } : a; }
  private roomy(a: Actor) { return (p: { x: number; z: number }): boolean => { for (const o of this.actors.values()) { if (o === a || o.leaving) continue; const g = this.goalOf(o); if (Math.hypot(g.x - p.x, g.z - p.z) < GAP) return false; } return true; }; }
  private freeSpot(a: Actor): { x: number; z: number } {
    const open = this.ground(a), ok = this.roomy(a);
    let p: { x: number; z: number } = a;
    for (let i = 0; i < 24 && open.length; i++) { p = this.map.at(open[Math.floor(Math.random() * open.length)]); if (ok(p)) break; }
    return p;
  }
  /** Lugar de pausa que ninguém reservou. Fora de sala, só o café, como sempre foi. */
  private pause(a: Actor, only?: Leisure['kind']): Leisure | null {
    const taken = new Set<string>(), ok = this.roomy(a);
    for (const o of this.actors.values()) if (o !== a) { if (o.spot) taken.add(o.spot.id); if (o.seat) taken.add(o.seat.id); }
    // Na fila entra-se pelo fim; numa conversa, ao lado de quem já está lá.
    const inLine = (s: Leisure): boolean => s.kind !== 'coffee' || !s.group || Array.from({ length: s.n ?? 0 }, (_, i) => `${s.group}:${i}`).every((k) => taken.has(k)) && ![1, 2].some((i) => i > (s.n ?? 0) && taken.has(`${s.group}:${i}`));
    const list = this.spots.filter((s) => (a.room ? s.room === a.room.id : s.kind === 'coffee') && (!only || s.kind === only) && !taken.has(s.id) && inLine(s) && (s.sit || s.kind === 'talk' || s.group || ok(s)));
    const company = list.filter((s) => s.kind === 'talk' && this.mates(s).some((k) => taken.has(k.id)));
    if (company.length && Math.random() < 0.6) return company[0];
    // Livre há muito tempo: procura onde encostar para um cochilo.
    const soft = only || !this.drowsy(a) ? [] : list.filter((s) => s.kind === 'rest');
    if (soft.length && Math.random() < 0.6) return soft[Math.floor(Math.random() * soft.length)];
    // Primeiro o tipo, depois o lugar: três sofás não escondem o jogo nem a conversa.
    const kinds = [...new Set(list.map((s) => s.kind))], kind = kinds[Math.floor(Math.random() * kinds.length)], some = list.filter((s) => s.kind === kind);
    return some.length ? some[Math.floor(Math.random() * some.length)] : null;
  }
  /** Os outros lugares da mesma conversa: um na dupla, três na roda. */
  private mates(s: Leisure): Leisure[] { return this.spots.filter((k) => k.kind === 'talk' && k.group === s.group && k.id !== s.id); }
  private drowsy(a: Actor): boolean { return a.duty === 'roam' && Date.now() - a.since >= DROWSY; }
  /** Quem já chegou no lugar. */
  private at(id: string): Actor | undefined { for (const o of this.actors.values()) if (o.spot?.id === id && !o.path.length && !o.leaving) return o; return undefined; }
  /** Levanta: sai da cadeira e solta o lugar de pausa. */
  private leave(a: Actor): void { a.sitting = a.stopped = false; a.spot = null; a.path = []; a.held = 'none'; }

  private plan(a: Actor, instant: boolean): void {
    this.leave(a);
    // A cadeira é de quem trabalha: quem descansava nela levanta.
    if (a.duty === 'work' && a.seat) for (const o of this.actors.values()) if (o !== a && o.spot?.id === a.seat.id) { this.leave(o); this.roam(o, instant); }
    if (a.duty === 'work' && a.seat) { this.go(a, a.seat, instant); return; }
    if (a.duty === 'roam') { this.roam(a, instant); return; }
    // Pedindo ajuda na recepção: em pé ou no banco.
    if (a.duty === 'help' && a.room?.role === 'reception' && Math.random() < 0.6 && (a.spot = this.pause(a, 'rest'))) { this.go(a, a.spot, instant); return; }
    // Na reunião, quem pede ajuda ou ficou sem cadeira de trabalho também senta em volta da mesa.
    if (a.room?.role === 'meeting' && (a.spot = this.pause(a, 'meet'))) { this.go(a, a.spot, instant); return; }
    // Pedindo ajuda, ou sem mesa livre: em pé, no lugar vago mais perto. Vindo de outra sala, entra de vez nela.
    if (a.room && roomAt(this.doc, a.x, a.z) !== a.room) { this.go(a, this.freeSpot(a), instant); return; }
    const ok = this.roomy(a), here = new Set(this.ground(a).map((k) => { const p = this.map.at(k); return `${p.x},${p.z}`; })), mine = (p: { x: number; z: number }): boolean => here.has(`${p.x},${p.z}`);
    const c = this.map.nearest(a.x, a.z, (p) => mine(p) && ok(p)) ?? this.map.nearest(a.x, a.z, mine);
    this.go(a, c === null ? a : this.map.at(c), instant);
  }
  private roam(a: Actor, instant: boolean, cup = false): void {
    // Com o café na mão, primeiro a mesa da copa.
    a.spot = (cup && this.pause(a, 'rest')) || (Math.random() < ((a.room && PAUSE[a.room.role]) ?? 0.4) ? this.pause(a) : null);
    this.go(a, a.spot ?? this.freeSpot(a), instant);
    if (cup) { a.held = 'coffee'; if (a.sitting) a.pose = 'sit'; }
  }
  private go(a: Actor, to: { x: number; z: number }, instant: boolean): void {
    // Chegando pela escada: primeiro desce até o pé dela.
    const foot = a.gate?.entry.top && this.rise(a) > 0 ? a.gate.entry : null, path = instant ? null : this.map.path(foot ?? a, to), sit = a.spot?.sit, end = sit ?? to;
    if (path && sit) path.push([sit.x, sit.z]);
    if (path && foot) path.unshift([foot.x, foot.z]);
    // Sem caminho (sala fechada): aparece lá em vez de atravessar parede.
    if (!path?.length) { if (a.gate && !a.leaving) this.through(a); a.x = end.x; a.z = end.z; this.arrive(a); return; }
    // Trajeto longo, entre salas: aperta o passo.
    let l = 0, x = a.x, z = a.z;
    for (const [px, pz] of path) { l += Math.hypot(px - x, pz - z); x = px; z = pz; }
    a.path = path; a.speed = THREE.MathUtils.clamp(l / 7, SPEED, RUSH); a.pose = 'walk'; a.held = 'none';
  }
  private arrive(a: Actor): void {
    a.path = [];
    // O sumiço fica com `atGate`, depois que a porta fecha.
    if (a.leaving) { a.pose = 'stand'; if (!a.gate) this.removeActor(a); return; }
    if (a.duty === 'work') {
      if (!a.seat && a.spot?.sit) { a.sitting = true; a.face = a.spot.face; a.pose = 'read'; a.held = 'papers'; return; }
      a.sitting = !!a.seat; a.face = a.seat?.face ?? [0, 1];
      const meet = a.room?.role === 'meeting' && !!a.seat && !a.seat.computer;
      a.pose = a.seat && !meet ? 'type' : 'read'; a.held = meet ? 'papers' : a.seat ? 'none' : 'laptop';
    } else if (a.duty === 'help') { a.sitting = !!a.spot?.sit; if (a.spot) a.face = a.spot.face; a.pose = 'raise_hand'; a.held = 'none'; }
    else {
      const k = Math.random(), cup = a.held === 'coffee';
      a.wait = 4 + Math.random() * 7;
      if (a.spot?.kind === 'meet') { a.sitting = true; a.face = a.spot.face; a.wait += 10; a.pose = k < 0.45 ? 'sit' : k < 0.85 ? 'read' : 'laugh'; a.held = a.pose === 'read' ? 'papers' : 'none'; }
      else if (a.spot?.kind === 'talk') { a.face = a.spot.face; a.wait += 6; a.pose = 'stand'; a.held = 'none'; }
      else if (a.spot?.kind === 'rest' && cup) { a.sitting = true; a.face = a.spot.face; a.wait += 6; a.pose = 'sit'; }
      else if (a.spot?.kind === 'rest' && this.drowsy(a) && k < 0.55) { a.sitting = true; a.face = a.spot.face; a.wait += 20; a.pose = 'sleep'; a.held = 'none'; }
      // De frente para a TV: videogame ou só assistir.
      else if (a.spot?.kind === 'rest' && a.spot.screen && Math.random() < 0.7) { const game = Math.random() < 0.5; a.sitting = true; a.face = a.spot.face; a.wait += 10; a.pose = game ? 'game' : 'sit'; a.held = game ? 'controller' : 'none'; }
      else if (a.spot?.kind === 'rest') { a.sitting = true; a.face = a.spot.face; a.wait += 6; a.pose = k < 0.35 ? 'sit' : 'read'; a.held = k < 0.35 ? 'none' : k < 0.7 ? 'phone' : 'papers'; }
      else if (a.spot?.kind === 'play') { const ping = a.spot.id.includes(':'); a.face = a.spot.face; a.wait += 5; a.pose = ping ? 'play' : 'use'; a.held = ping ? 'paddle' : 'none'; }
      else if (a.spot) { const line = !!a.spot.n; a.face = a.spot.face; a.pose = line ? 'stand' : 'drink'; a.held = line ? 'none' : 'coffee'; if (a.spot.group && !line) a.wait = 4 + k * 3; }
      else { const read = k < 0.35; a.pose = read ? 'read' : 'stand'; a.held = read ? 'papers' : 'none'; }
      a.wait *= LINGER[this.habits.liveliness];
    }
  }
  private fly(): void {
    const a = this.focused === null ? undefined : this.actors.get(this.focused);
    if (!a || !this.visible) return;
    this.pendingFly = false; this.stage.lookAt(a.x, a.z);
  }

  // ------------------------------------------------------------ jokenpô

  private inDuel(a: Actor): boolean { return !!this.duel?.two.includes(a); }
  /** O gesto e a fala deste agente agora, se está jogando. */
  private turn(a: Actor): Side | null {
    const d = this.duel, k = d ? d.two.indexOf(a) : -1;
    return d?.beats && k >= 0 ? d.beats[d.i]?.who[k] ?? null : null;
  }
  /** Livre de verdade: parado, acordado, sem conversa e sem ninguém falando com ele. */
  private idle(a: Actor): boolean { return a.duty === 'roam' && !a.leaving && !a.gate && a.delay <= 0 && !a.path.length && a.id !== this.focused && !this.talks.has(a.id) && a.spot?.kind !== 'talk' && a.pose !== 'sleep'; }
  private duels(dt: number): void {
    const d = this.duel;
    if (!d) {
      if ((this.nextDuel -= dt) > 0) return;
      this.nextDuel = this.challenge() ? (DUEL_GAP + Math.random() * 45) * LINGER[this.habits.liveliness] : 8;
      return;
    }
    const [a, b] = d.two;
    // Um dos dois foi trabalhar, saiu, ou você o chamou: a partida acaba ali, sem valer nada.
    if (d.two.some((o, k) => this.actors.get(o.id) !== o || o.leaving || o.duty !== 'roam' || o.spot !== d.spots[k] || o.id === this.focused || this.talks.has(o.id))) { this.endDuel(); return; }
    d.left -= dt;
    if (!d.beats) {
      if (!a.path.length && !b.path.length) this.deal(d); else if (d.left <= 0) this.endDuel();
      return;
    }
    if (d.left > 0) return;
    if (++d.i < d.beats.length) { this.beat(d); return; }
    if (d.rematch) { d.again = true; this.deal(d); } else this.endDuel();
  }
  /** Os dois frente a frente: combina a aposta pelo que cada um tem agora e começa. */
  private deal(d: Duel): void {
    const [a, b] = d.two, p = personaFor(a.info.seed), q = personaFor(b.info.seed);
    d.bet = betFor(p, q, this.coinsOf(a.id), this.coinsOf(b.id));
    const s = playRps(Math.random, p, q, d.bet, d.again);
    d.beats = s.beats; d.rematch = s.rematch; d.i = 0; this.beat(d);
  }
  private beat(d: Duel): void {
    const b = d.beats![d.i];
    d.left = b.for; for (const o of d.two) o.t = 0;
    if (b.won === undefined) return;
    const win = d.two[b.won].id, lose = d.two[1 - b.won].id, paid = this.onMatch(win, lose, d.bet);
    this.showCoins(win, paid); this.showCoins(lose, -paid);
  }
  private endDuel(): void {
    const d = this.duel; this.duel = null;
    d?.two.forEach((o, k) => { if (o.spot === d.spots[k]) { o.wait = 1 + k; if (!o.path.length) { o.pose = 'stand'; o.held = 'none'; } } });
  }
  /** Alguém livre chama um colega da mesma sala. Devolve se deu jogo. */
  private challenge(): boolean {
    const free = [...this.actors.values()].filter((a) => this.idle(a)), rivals = (a: Actor): Actor[] => free.filter((b) => b !== a && b.room?.id === a.room?.id);
    const hosts = free.filter((a) => rivals(a).length).map((a) => ({ a, w: keenness(personaFor(a.info.seed)) }));
    let k = Math.random() * hosts.reduce((s, h) => s + h.w, 0);
    const host = hosts.find((h) => (k -= h.w) <= 0)?.a ?? hosts[0]?.a;
    if (!host) return false;
    const score = (b: Actor): number => rivalScore(personaFor(b.info.seed), bondBetween(host.info.seed, b.info.seed), Math.random);
    const mate = rivals(host).map((b) => ({ b, s: score(b) })).sort((x, y) => y.s - x.s)[0].b, spots = this.arena(host, mate);
    if (!spots) return false;
    this.duel = { two: [host, mate], spots, beats: null, i: 0, left: DUEL_MEET, bet: 0, again: false, rematch: false };
    for (const [o, s] of [[host, spots[0]], [mate, spots[1]]] as const) { this.leave(o); o.spot = s; this.go(o, s, false); }
    return true;
  }
  /** Dois lugares livres, um de frente para o outro a um metro, aonde os dois chegam a pé. */
  private arena(a: Actor, b: Actor): [Leisure, Leisure] | null {
    const cells = this.ground(a).map((c) => this.map.at(c)), key = (x: number, z: number): string => `${x.toFixed(2)},${z.toFixed(2)}`, set = new Set(cells.map((p) => key(p.x, p.z)));
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, others = [...this.actors.values()].filter((o) => o !== a && o !== b && !o.leaving).map((o) => this.goalOf(o));
    const ok = (x: number, z: number): boolean => set.has(key(x, z)) && others.every((o) => Math.hypot(o.x - x, o.z - z) >= GAP) && this.spots.every((s) => s.kind === 'talk' || Math.hypot(s.x - x, s.z - z) >= 0.7);
    let tries = 0;
    for (const p of cells.sort((p, q) => Math.hypot(p.x - mx, p.z - mz) - Math.hypot(q.x - mx, q.z - mz))) {
      if (!ok(p.x, p.z)) continue;
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        const q = { x: p.x + dx, z: p.z + dz };
        if (!ok(q.x, q.z)) continue;
        // Cada um vai para o lado de onde vem.
        const swap = (a.x - b.x) * dx + (a.z - b.z) * dz > 0, [s, t] = swap ? [q, p] : [p, q], way = swap ? -1 : 1;
        if (this.map.path(a, s) && this.map.path(b, t)) {
          const spot = (at: { x: number; z: number }, n: number, w: number): Leisure => ({ id: `duelo:${n}`, kind: 'talk', group: 'duelo', n, x: at.x, z: at.z, face: [dx * w || 0, dz * w || 0], room: a.room?.id });
          return [spot(s, 0, way), spot(t, 1, -way)];
        }
        if (++tries > 6) return null;
      }
    }
    return null;
  }

  // ------------------------------------------------------------ quadro

  private wake(): void {
    this.lights();
    const on = this.visible && this.actors.size > 0;
    this.stage.live = on; this.stage.onFrame = on ? (dt) => this.step(dt) : null;
    if (!on) this.stage.holdLifts(new Set());
    if (on) this.step(0);
    this.stage.invalidate();
  }
  private follow(a: Actor): void {
    const was = this.seen; this.seen = { id: a.id, x: a.x, z: a.z };
    if (was?.id !== a.id || (was.x === a.x && was.z === a.z)) return;
    // Pulo (sem animação, ou de volta de outra aba) pede viagem; passo, só acompanhar.
    if (Math.hypot(a.x - was.x, a.z - was.z) > 1) this.fly(); else this.stage.carry(was.x, was.z, a.x, a.z);
  }
  private step(dt: number): void {
    const cam = this.stage.camera, view = lookOf(this.stage, this.doc.time), calm = this.calm.matches;
    const hold = new Set<string>();
    this.ring.visible = false; this.clock += dt; this.rounds -= dt;
    if (this.rounds <= 0) { this.rounds = LOOK_EVERY; this.lights(); }
    if (!calm && dt > 0) this.duels(dt);
    for (const a of [...this.actors.values()]) {
      // Trajeto longo é mais rápido: as pernas acompanham.
      if (!calm) a.t += dt * (a.pose === 'walk' ? a.speed / SPEED : 1);
      const waiting = a.delay > 0;
      a.delay = Math.max(0, a.delay - dt); a.fig.mesh.visible = a.fig.blob.visible = !waiting;
      if (waiting) { a.label.style.visibility = 'hidden'; continue; }
      const still = this.atGate(a, dt, hold);
      if (!this.actors.has(a.id)) continue;
      if (still) { /* espera a porta */ }
      else if (a.stopped) { /* parou para falar com você */ }
      else if (a.path.length) {
        let left = a.speed * dt;
        while (a.path.length && left > 0) {
          const [px, pz] = a.path[0], dx = px - a.x, dz = pz - a.z, l = Math.hypot(dx, dz);
          if (l > 0.001) a.face = [dx / l, dz / l];
          if (l <= left) { a.x = px; a.z = pz; left -= l; a.path.shift(); } else { a.x += (dx / l) * left; a.z += (dz / l) * left; left = 0; }
        }
        if (!a.path.length) this.arrive(a);
        if (!this.actors.has(a.id)) continue;
      } else if (a.duty === 'roam' && !calm) this.pass(a, dt);
      // A câmera acompanha o destacado: ele nunca sai da vista no meio da conversa.
      if (a.id === this.focused) this.follow(a);

      // Quem pede ajuda, ou está falando com você, olha para você, de qualquer lado que a câmera esteja.
      const ms = Date.now() - a.since, talk = this.attend(a), wait = talk ? null : this.hold(a, ms, dt), { pose, held } = talk ?? wait ?? a;
      this.tell(a, ms, pose === 'sleep');
      a.fig.show({ x: a.x, z: a.z, rise: this.rise(a), face: wait?.face ?? a.face, pose, held, seated: a.sitting, toYou: !!talk || (a.duty === 'help' && !a.path.length), t: a.t }, view);
      if (a.id === this.focused) { this.ring.visible = true; this.ring.position.set(a.x, 0.05, a.z); }
      const p = this.stage.project(a.x, a.fig.top + 0.1, a.z);
      a.label.style.visibility = p.front && a.fig.mask > 0.5 ? '' : 'hidden';
      // Quem está mais perto da câmera fica por cima; destaque e pedido de ajuda ganham de todos.
      a.label.style.zIndex = String(Math.round(1000 - Math.hypot(cam.position.x - a.x, cam.position.z - a.z) * 5) + (this.talks.has(a.id) ? 3000 : a.id === this.focused ? 2000 : a.duty === 'help' ? 1000 : 0));
      a.label.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    this.stage.holdLifts(hold); this.listen();
    if (!this.actors.size) this.wake();
  }
  /** Quem está livre e parado: a fila anda, a conversa alterna, e o tempo da pausa acaba. */
  private pass(a: Actor, dt: number): void {
    const s = a.spot, turn = this.turn(a);
    // Jogando, ou esperando o adversário chegar.
    if (turn) { a.pose = turn.pose; a.held = turn.held; }
    if (this.inDuel(a)) return;
    if (s?.kind === 'coffee' && s.n) {
      // Na fila ninguém desiste: espera a vez e dá um passo quando abre espaço.
      const ahead = `${s.group}:${s.n - 1}`;
      if ([...this.actors.values()].some((o) => o !== a && o.spot?.id === ahead)) return;
      const next = this.spots.find((k) => k.id === ahead);
      if (next) { this.leave(a); a.spot = next; this.go(a, next, false); return; }
    }
    if (s?.kind === 'talk') {
      const mates = this.mates(s), here = [s.n ?? 0, ...mates.filter((k) => this.at(k.id)).map((k) => k.n ?? 0)].sort((x, y) => x - y);
      const mine = here[Math.floor(this.clock / 2.6) % here.length] === s.n;
      a.pose = here.length > 1 ? (mine ? 'talk' : Math.floor(this.clock / 7.8) % 3 === 2 ? 'laugh' : 'stand') : 'stand';
      if (here.length < 2 && a.wait > 6 && ![...this.actors.values()].some((o) => mates.some((k) => k.id === o.spot?.id))) a.wait = 6;
    }
    // Quem você destacou, ou está no meio de uma conversa, não sai do lugar.
    if (a.id === this.focused || this.talks.has(a.id) || (a.wait -= dt) > 0) return;
    const cup = s?.kind === 'coffee' && a.held === 'coffee' && Math.random() < 0.7;
    this.leave(a); this.roam(a, false, cup);
  }
}
