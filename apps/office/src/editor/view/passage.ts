// Troca de andar no sentido da viagem: o andar antigo sai como imagem parada, o novo entra atrás dele.
import type { Stage } from './stage.ts';

const MS = 320, EASE = 'cubic-bezier(.3,.7,.2,1)';
let stop: (() => void) | null = null;

/** `swap` troca o documento. Com "reduzir movimento" ligado, só troca. */
export function passFloor(stage: Stage, travel: 'up' | 'down' | undefined, swap: () => void): void {
  stop?.();
  if (!travel || stage.lost || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { swap(); return; }
  const live = stage.renderer.domElement, old = document.createElement('canvas');
  // O desenho só existe no canvas 3D logo depois de pintado: pinta e copia na mesma hora.
  stage.draw(); old.width = live.width; old.height = live.height; old.getContext('2d')!.drawImage(live, 0, 0);
  old.className = 'leaving'; old.setAttribute('aria-hidden', 'true');
  // A imagem é do andar que ficou para trás: os bonecos dele saem com ele e nunca aparecem no novo.
  swap(); stage.frame(true); stage.draw();
  const to = travel === 'up' ? 1 : -1, moving = [...stage.host.children] as HTMLElement[], opts: KeyframeAnimationOptions = { duration: MS, easing: EASE };
  stage.host.append(old);
  const runs = [...moving.map((m) => m.animate([{ transform: `translateY(${-100 * to}%)` }, { transform: 'none' }], opts)), old.animate([{ transform: 'none' }, { transform: `translateY(${100 * to}%)` }], { ...opts, fill: 'forwards' })];
  // O relógio garante o fim mesmo se a aba parar de desenhar.
  const timer = window.setTimeout(() => stop?.(), MS + 60);
  const end = (): void => { if (stop !== end) return; stop = null; clearTimeout(timer); for (const r of runs) r.cancel(); old.remove(); };
  stop = end; runs[0].onfinish = end;
}
