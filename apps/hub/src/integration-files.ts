import { createHash, randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { isObject } from './http.ts';

export const digest = (s: string) => createHash('sha256').update(s).digest('hex');
export const json = (data: unknown) => JSON.stringify(data, null, 2) + '\n';
export function check(ok: unknown): asserts ok {
  if (!ok) throw new Error('Conflito de configuração.');
}

// Rejeita também links quebrados. Não seguir uma extensão ou perfil redirecionado a uma sessão.
export function safe(file: string) {
  check(isAbsolute(file) && !resolve(file).split(sep).some(s => /^(projects|sessions|archived_sessions)$/i.test(s)));
  for (let path = file; dirname(path) !== path; path = dirname(path)) {
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (stat) check(path === file ? stat.isFile() && stat.nlink === 1 && stat.size <= 4_194_304 : stat.isDirectory());
  }
}
export function read(file: string) {
  safe(file);
  return lstatSync(file, { throwIfNoEntry: false }) ? readFileSync(file, 'utf8') : undefined;
}
export function change(file: string, before: string | undefined, after?: string) {
  check(read(file) === before);
  if (before === after) return;
  if (after === undefined) return unlinkSync(file);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + '.' + randomUUID();
  writeFileSync(tmp, after, { mode: 0o600, flag: 'wx' });
  try {
    check(read(file) === before);
    renameSync(tmp, file);
  } catch (e) { unlinkSync(tmp); throw e; }
}

export interface Hooks {
  file: string;
  created: boolean;
  createdHooks: boolean;
  createdEvents: string[];
  agy: boolean;
  entries: Record<string, unknown>;
}

function config(file: string, agy: boolean) {
  const raw = read(file);
  const root: unknown = raw === undefined ? {} : JSON.parse(raw);
  check(isObject(root));
  const createdHooks = !agy && !Object.hasOwn(root, 'hooks');
  if (createdHooks) root.hooks = {};
  const table = agy ? root : root.hooks;
  check(isObject(table));
  return { raw, root, table, createdHooks };
}

export function hooks(file: string, command: string, agy: boolean) {
  const { raw, root, table, createdHooks } = config(file, agy);
  const entries: Record<string, unknown> = {};
  const createdEvents: string[] = [];
  if (agy) {
    check(!Object.hasOwn(root, 'AiOffice3'));
    const definition: Record<string, unknown> = { description: 'AiOffice 3' };
    for (const event of ['SessionStart','PreInvocation','PreToolUse','PostToolUse','PostInvocation','Stop']) {
      const handler = { type: 'command', command: command + ' --event ' + event, timeout: 5 };
      definition[event] = event.endsWith('ToolUse') ? [{ matcher: '*', hooks: [handler] }] : [handler];
    }
    table.AiOffice3 = entries.AiOffice3 = definition;
  } else {
    // O restante da atividade vem do leitor de sessões. Não tocar na confiança em config.toml.
    for (const [event, timeout] of [['SessionEnd', 3], ['PermissionRequest', 35]] as const) {
      if (!Object.hasOwn(table, event)) { createdEvents.push(event); table[event] = []; }
      const list = table[event];
      check(Array.isArray(list));
      const group = { hooks: [{ type: 'command', command, timeout }] };
      list.push(group);
      entries[event] = group;
    }
  }
  return { record: { file, created: raw === undefined, createdHooks, createdEvents, agy, entries }, raw, next: json(root) };
}

export function inspect(record: Hooks, remove = false) {
  const { file, agy, entries } = record;
  const { raw, table, root } = config(file, agy);
  if (raw === undefined) return false;
  let intact = true, edited = false;
  for (const [key, entry] of Object.entries(entries)) {
    const group = table[key];
    if (agy) {
      if (!isDeepStrictEqual(group, entry)) { intact = false; continue; }
      delete table[key];
    } else {
      const i = Array.isArray(group) ? group.findIndex(v => isDeepStrictEqual(v, entry)) : -1;
      if (!Array.isArray(group) || i < 0) { intact = false; continue; }
      group.splice(i, 1);
      if (!group.length && record.createdEvents.includes(key)) delete table[key];
    }
    edited = true;
  }
  if (record.createdHooks && Object.keys(table).length === 0) delete root.hooks;
  if (remove && edited) change(file, raw, record.created && !Object.keys(root).length ? undefined : json(root));
  return intact;
}

export function runner(dir: string, put: (path: string, content: string) => void) {
  const hook = join(dir, 'hook.mjs');
  const exe = process.execPath;
  check(!/[\r\n\0]/.test(exe + hook));
  if (process.platform === 'win32') {
    check(!/["%!]/.test(exe + hook));
    const path = join(dir, 'runner.cmd');
    put(path, '@echo off\r\nset "ELECTRON_RUN_AS_NODE=1"\r\n"' + exe + '" "' + hook + '" %*\r\n');
    return '"' + path + '"';
  }
  const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
  return 'ELECTRON_RUN_AS_NODE=1 ' + quote(exe) + ' ' + quote(hook);
}
