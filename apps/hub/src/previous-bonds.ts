import { closeSync, openSync, readSync } from 'node:fs';
import { nameKey, parseSeed } from '../../../packages/pixel-art/shared/appearance.ts';
import { library, MB } from './history/files.ts';
import { isObject } from './http.ts';
import { projectOf } from './agents/project.ts';
import type { SourceAgent } from './agents/types.ts';

// No Claude o PID da 2.x mudava. Um quadro completo ainda pode identificar o personagem.
// Lê no máximo o último MiB de cada uma das sete gravações mais recentes, só uma vez.
export function previousBonds(dir: string, people: Map<string, string>) {
  const seen = new Set<string>(), repeated = new Set<string>();
  for (const name of people.values()) {
    const key = nameKey(name);
    if (seen.has(key)) repeated.add(key);
    seen.add(key);
  }
  const seeds = new Map<string, number | null>();
  const key = (account: string, roomId: string, name: string) => JSON.stringify([account, roomId, nameKey(name)]);
  let loaded = false;
  function collect(a: unknown) {
    if (!isObject(a) || a.kind !== 'main' || a.demo || a.parentId || (a.provider && a.provider !== 'claude') ||
        typeof a.name !== 'string' || !seen.has(nameKey(a.name)) || typeof a.roomId !== 'string' ||
        typeof a.account !== 'string' || typeof a.id !== 'string' || !a.id.startsWith(a.account + ':')) return;
    const room = projectOf(a.roomId.startsWith('//') ? a.roomId.replaceAll('/', '\\') : a.roomId);
    const seed = parseSeed(a.seed);
    if (seed === null || !room) return;
    const k = key(a.account, room.roomId, a.name);
    seeds.set(k, seeds.has(k) && seeds.get(k) !== seed ? null : seed);
  }
  function load() {
    loaded = true;
    const timeline = library(dir, 'timeline', true);
    for (const day of timeline.days().slice(0, 7)) {
      try {
        const file = timeline.file(day);
        if (!file?.size) continue;
        const buf = Buffer.alloc(Math.min(MB, file.size));
        const fd = openSync(file.path, 'r');
        let size: number;
        try { size = readSync(fd, buf, 0, buf.length, file.size - buf.length); }
        finally { closeSync(fd); }
        const lines = buf.toString('utf8', 0, size).split('\n');
        if (file.size > buf.length) lines.shift();
        for (const line of lines) {
          if (!line.includes('"seed"')) continue;
          try {
            const frame = JSON.parse(line);
            if (!Array.isArray(frame?.agents)) continue;
            if (frame.t === 'k' && frame.v === 1) frame.agents.forEach(collect);
            if (frame.t === 'd') for (const entry of frame.agents) if (Array.isArray(entry)) collect(entry[1]);
          } catch { /* quadro incompleto */ }
        }
      } catch { /* arquivo inacessível ou substituído */ }
    }
  }
  return (a: SourceAgent, name: string) => {
    if (!a.legacyAccount || !a.roomId || repeated.has(nameKey(name))) return;
    if (!loaded) {
      try { load(); } catch { return; }
    }
    return seeds.get(key(a.legacyAccount, a.roomId, name)) ?? undefined;
  };
}
