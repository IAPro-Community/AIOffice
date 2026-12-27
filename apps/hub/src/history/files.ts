/** Só a pasta própria recebe escritas. O perfil 2.x é uma segunda biblioteca, sempre de leitura. */
import { lstatSync, mkdirSync, readdirSync, unlinkSync, renameSync, writeFileSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { parseDayKey, parseDayFile, type DayData } from './daystats.ts';
import { HttpError } from '../http.ts';
import { oneLine, redact } from '../redact.ts';

export const MB = 1024 * 1024;
export function safeLabel(name: string) {
  const label = oneLine(redact(name).text).split(/[\\/]/).pop()?.slice(0, 64);
  return label && !label.includes('@') ? label : 'Projeto';
}

export function library(root: string, kind: 'stats' | 'timeline', legacy = false) {
  const dir = join(root, kind);
  const ext = kind === 'stats' ? '.json' : '.jsonl';
  function ready(write = false) {
    if (legacy && write) throw new Error('Perfil anterior somente para leitura');
    if (legacy && !lstatSync(root, { throwIfNoEntry: false })?.isDirectory()) return false;
    if (write) mkdirSync(dir, { recursive: true, mode: 0o700 });
    return !!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory();
  }
  function file(day: string, write = false) {
    if (!parseDayKey(day) || !ready(write)) {
      if (write) throw new Error('Pasta indisponível');
      return;
    }
    const path = join(dir, day + ext);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new HttpError(409, 'Arquivo de histórico inválido.');
    if (!stat && !write) return;
    return { path, size: stat?.size ?? 0 };
  }
  function days() {
    if (!ready()) return [];
    return readdirSync(dir, { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith(ext))
      .map(e => e.name.slice(0, -ext.length)).filter(key => parseDayKey(key)).sort().reverse();
  }
  function prune(first: string) {
    if (legacy) return;
    for (const day of days()) if (day < first) {
      const f = file(day);
      if (f) unlinkSync(f.path);
    }
  }
  function read(day: string) {
    const f = file(day);
    if (!f) return null;
    if (f.size <= 8 * MB) {
      try {
        const data = JSON.parse(readFileSync(f.path, 'utf8'));
        const parsed = data?.day === day && parseDayFile(data, day);
        if (parsed) return parsed;
      } catch { /* Preservar inclusive um arquivo truncado. */ }
    }
    throw new HttpError(409, 'Resumo do dia inválido ou grande demais. O original foi preservado.');
  }
  function save(day: DayData) {
    const out = file(day.key, true)!;
    const temp = out.path + '.' + randomUUID();
    const json = JSON.stringify(day.toFile());
    if (Buffer.byteLength(json) > 8 * MB) throw new Error('Resumo do dia grande demais');
    writeFileSync(temp, json, { flag: 'wx', mode: 0o600 });
    renameSync(temp, out.path);
    day.dirty = false;
  }
  return { file, days, prune, read, save };
}
