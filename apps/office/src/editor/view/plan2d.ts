// Desenha as formas de `planShapes` num canvas comum: nenhuma cena 3D envolvida.
import { planShapes, type Line } from '../model/plan2d.ts';
import type { OfficeScene } from '../model/scene.ts';

const FILL = { rug: 'rgba(255,255,255,.10)', table: '#7cc8ff', seat: '#93a1bf', plant: '#62ab63', lift: '#ffc145', other: '#b9c4dc' } as const;

export function drawPlan(doc: OfficeScene, width: number, height: number): HTMLCanvasElement | null {
  const s = planShapes(doc, width, height);
  if (!s) return null;
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1)), c = document.createElement('canvas'), g = c.getContext('2d');
  if (!g) return null;
  c.width = Math.round(width * dpr); c.height = Math.round(height * dpr); c.style.width = `${width}px`; c.style.height = `${height}px`;
  c.setAttribute('aria-hidden', 'true');
  g.scale(dpr, dpr);
  const { floor } = s, thick = Math.max(1, Math.min(3, s.k * 0.4)), stroke = (l: Line, color: string, w: number): void => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(l.x1, l.y1); g.lineTo(l.x2, l.y2); g.stroke(); };
  g.fillStyle = '#3a4256'; g.fillRect(floor.x, floor.y, floor.w, floor.h);
  if (!s.rooms.length) for (const p of s.patches) { g.fillStyle = '#475069'; g.fillRect(p.x, p.y, p.w, p.h); }
  for (const r of s.rooms) { g.globalAlpha = 0.55; g.fillStyle = r.color; g.fillRect(r.x, r.y, r.w, r.h); }
  g.globalAlpha = 1;
  for (const i of s.items) { g.fillStyle = FILL[i.kind]; g.beginPath(); g.roundRect(i.x, i.y, i.w, i.h, Math.min(i.w, i.h) * (i.kind === 'plant' ? 0.5 : 0.18)); g.fill(); }
  g.lineCap = 'square';
  for (const w of s.walls) if (!w.shell) stroke(w, w.kind === 'glass' ? '#a9dcff' : '#e8ecf5', w.kind === 'half' ? thick * 0.6 : thick);
  g.strokeStyle = '#e8ecf5'; g.lineWidth = thick * 1.3; g.strokeRect(floor.x, floor.y, floor.w, floor.h);
  g.lineCap = 'butt';
  for (const p of s.gaps) stroke(p, p.lift ? '#ffc145' : '#262c3a', thick * (p.lift ? 2 : 1.5));
  return c;
}
