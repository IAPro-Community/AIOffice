// Medida de ritmo: quantos quadros por segundo a cena aguenta. Só em desenvolvimento.
import type { EditorAgent } from '../../app/contracts.ts';
import { STARTERS, STYLES } from '../model/presets.ts';
import type { TimeOfDay } from '../model/scene.ts';
import { Agents } from '../view/agents.ts';
import type { Stage } from '../view/stage.ts';

const STATUS: EditorAgent['status'][] = ['working', 'working', 'idle', 'waiting_user', 'working', 'done'];

let last: Agents | undefined;

/** Andar completo com `count` agentes, no horário pedido. */
export function crowd(stage: Stage, count: number, time: TimeOfDay, character?: string): Agents {
  const doc = { ...STARTERS.find((s) => s.id === 'salas')!.build(STYLES[0]), id: 'prova', time };
  // Só a turma em cena: o que sobrou da prova ou da turma anterior sai.
  stage.scene.getObjectByName('prova')?.removeFromParent(); last?.dispose();
  stage.sync(doc); stage.frame(true);
  const agents = new Agents(stage, doc), rooms = doc.rooms!.filter((r) => r.role !== 'corridor');
  agents.setVisible(true);
  agents.setAgents(Array.from({ length: count }, (_, i): EditorAgent => ({ id: `a${i}`, name: `Agente ${i + 1}`, seed: i * 101 + 7, status: STATUS[i % STATUS.length], activity: '', projectName: '', demo: true, roomId: rooms[i % rooms.length].id, ...(character ? { character } : {}) })));
  return (last = agents);
}

export interface Pace { /** Quadro inteiro, preparado e pintado. */ ms: number; fps: number; /** Só o processador preparando. */ cpu: number; /** Só a placa pintando; `null` se o navegador não conta. */ gpu: number | null; calls: number; triangles: number; pixels: string; card: string }

const mid = (l: number[]): number => +l.sort((a, b) => a - b)[Math.floor(l.length / 2)].toFixed(2);

/** Desenha `n` quadros seguidos, sem esperar o monitor, lendo um pixel para a placa terminar cada um. Valores do meio da lista. */
export async function pace(stage: Stage, n = 180): Promise<Pace> {
  const { renderer } = stage, gl = renderer.getContext() as WebGL2RenderingContext, px = new Uint8Array(4), took: number[] = [], cpu: number[] = [], gpu: number[] = [];
  const dbg = gl.getExtension('WEBGL_debug_renderer_info'), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number } | null, asked: WebGLQuery[] = [];
  renderer.info.autoReset = false;
  for (let i = -20; i < n; i++) {
    renderer.info.reset();
    const q = timer && i >= 0 ? gl.createQuery() : null;
    if (q) gl.beginQuery(timer!.TIME_ELAPSED_EXT, q);
    const t = performance.now();
    stage.onFrame?.(1 / 60, 0); stage.draw();
    const half = performance.now();
    if (q) { gl.endQuery(timer!.TIME_ELAPSED_EXT); asked.push(q); }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    if (i >= 0) { took.push(performance.now() - t); cpu.push(half - t); }
    if (i % 60 === 59) await new Promise((ok) => setTimeout(ok, 0));
  }
  const { calls, triangles } = renderer.info.render, c = renderer.domElement;
  renderer.info.autoReset = true;
  await new Promise((ok) => setTimeout(ok, 200));
  for (const q of asked) { if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
  const ms = mid(took);
  return { ms, fps: Math.round(1000 / ms), cpu: mid(cpu), gpu: gpu.length ? mid(gpu) : null, calls, triangles, pixels: `${c.width}×${c.height}`, card: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '' };
}

/** Quantas chamadas de desenho sai de cada grupo da cena. */
export function census(stage: Stage): Record<string, number> {
  const out: Record<string, number> = {}, { renderer, scene, camera } = stage;
  const roots = scene.children.filter((o) => o.children.length);
  for (const r of roots) { const was = roots.map((o) => o.visible); roots.forEach((o) => { o.visible = o === r; }); renderer.render(scene, camera); out[`grupo ${roots.indexOf(r)} (${r.children.length})`] = renderer.info.render.calls; roots.forEach((o, i) => { o.visible = was[i]; }); }
  return out;
}
