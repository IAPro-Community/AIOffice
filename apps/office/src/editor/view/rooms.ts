// Letreiros das salas por cima da cena: nome ou projeto, quantos agentes e se alguém espera resposta.
// Ficam em cima da porta da sala; sala sem porta usa o meio do chão. Texto entra como texto puro.
import { roomTitle, type RoomTag } from '../../app/contracts.ts';
import { passagesOf, roleOf, roomColor } from '../model/rooms.ts';
import { HALF, type OfficeScene } from '../model/scene.ts';
import type { Stage } from './stage.ts';

interface Plate { el: HTMLButtonElement; name: HTMLElement; count: HTMLElement; x: number; y: number; z: number; /** Tamanho na tela, medido uma vez por texto. */ w: number; h: number }

export class RoomPlates {
  onPick: (id: string) => void = () => {};
  private readonly box = document.createElement('div');
  private readonly plates = new Map<string, Plate>();
  private tags = new Map<string, RoomTag>();
  private doc: OfficeScene;

  constructor(private readonly stage: Stage, doc: OfficeScene) {
    this.doc = doc;
    this.box.className = 'plates';
    stage.host.append(this.box);
    stage.onDraw = () => this.place();
  }
  setVisible(on: boolean): void { this.box.hidden = !on; if (on) this.place(); }
  setDoc(doc: OfficeScene): void {
    if (doc.rooms === this.doc.rooms && doc.wallItems === this.doc.wallItems && doc.walls === this.doc.walls && this.plates.size) return;
    this.doc = doc; this.sync();
  }
  setTags(tags: readonly RoomTag[]): void { this.tags = new Map(tags.map((t) => [t.roomId, t])); this.sync(); }

  sync(): void {
    const seen = new Set<string>();
    for (const r of this.doc.rooms ?? []) {
      seen.add(r.id);
      let p = this.plates.get(r.id);
      if (!p) {
        const el = document.createElement('button'), name = document.createElement('span'), count = document.createElement('b');
        el.type = 'button'; el.append(name, count);
        el.addEventListener('click', () => this.onPick(r.id));
        el.addEventListener('wheel', (e) => { e.preventDefault(); this.stage.renderer.domElement.dispatchEvent(new WheelEvent('wheel', e)); }, { passive: false });
        this.box.append(el);
        p = { el, name, count, x: 0, y: 0, z: 0, w: 0, h: 0 };
        this.plates.set(r.id, p);
      }
      const tag = this.tags.get(r.id), title = roomTitle(r, tag?.project), n = tag?.count ?? 0;
      p.w = 0; p.name.textContent = title; p.count.textContent = n ? String(n) : ''; p.count.hidden = !n;
      p.el.classList.toggle('wait', !!tag?.waiting);
      p.el.style.setProperty('--room', roomColor(r));
      const words = [title === r.name ? (tag?.project && tag.project !== title ? `${title} (${tag.project})` : title) : `${title} (${r.name})`, roleOf(r.role).name, n === 1 ? '1 agente' : n ? `${n} agentes` : '', tag?.waiting ? 'alguém espera você' : ''].filter(Boolean).join(', ');
      p.el.title = words; p.el.setAttribute('aria-label', `Ver sala: ${words}`);
      const doors = r.role === 'corridor' ? [] : passagesOf(this.doc, r), d = doors.find((k) => !k.other || k.other.role === 'corridor') ?? doors[0];
      Object.assign(p, d ? { x: d.x, y: d.top + 0.1, z: d.z } : { x: (r.x + r.w / 2) * HALF, y: 0.05, z: (r.z + r.d / 2) * HALF });
    }
    for (const [id, p] of this.plates) if (!seen.has(id)) { p.el.remove(); this.plates.delete(id); }
    this.stage.invalidate();
  }
  private place(): void {
    if (this.box.hidden) return;
    for (const p of this.plates.values()) if (!p.w) { p.w = p.el.offsetWidth; p.h = p.el.offsetHeight; }
    // De baixo para cima na tela: quem encosta no de baixo sobe um degrau, e nenhum nome tapa outro.
    const put: { x: number; y: number; w: number }[] = [];
    const list = [...this.plates.values()].map((p) => ({ p, q: this.stage.project(p.x, p.y, p.z) })).sort((a, b) => b.q.y - a.q.y);
    const wide = this.box.clientWidth;
    for (const { p, q } of list) {
      p.el.style.visibility = q.front ? '' : 'hidden';
      if (!q.front) continue;
      // A label whose door is in sight never gets cut by the side of the screen.
      const x = q.x > 0 && q.x < wide && p.w < wide - 8 ? Math.min(wide - p.w / 2 - 4, Math.max(p.w / 2 + 4, q.x)) : q.x;
      let y = q.y;
      for (let hit = 0; hit < 6; hit++) { const o = put.find((k) => Math.abs(k.x - x) < (k.w + p.w) / 2 + 2 && Math.abs(k.y - y) < p.h + 2); if (!o) break; y = o.y - p.h - 2; }
      // Pushed too far from its door, a label would point at the wrong room: hide it until there is space (zoom in, or the nav strip). An amber one always stays.
      if (q.y - y > p.h * 2.6 && !p.el.classList.contains('wait')) { p.el.style.visibility = 'hidden'; continue; }
      put.push({ x, y, w: p.w });
      p.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
  dispose(): void { this.stage.onDraw = null; this.box.remove(); this.plates.clear(); }
}
