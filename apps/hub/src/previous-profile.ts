/** Compatibilidade com o perfil 2.x somente para leitura. */
import { previousBonds } from './previous-bonds.ts';
import { lstatSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { BuildingRecord } from '@aioffice3/protocol';
import { nameKey, parseAppearanceParts, parseCharacterName, parseSeed } from '../../../packages/pixel-art/shared/appearance.ts';
import { isObject } from './http.ts';
import { redact } from './redact.ts';
import { projectOf } from './agents/project.ts';
import { hash32, type SourceAgent } from './agents/types.ts';

export interface PreviousProfile {
  identify(agents: SourceAgent[]): SourceAgent[];
  draft(): BuildingRecord | null;
}

function read(dir: string, file: 'rooms.json' | 'names.json'): Record<string, unknown> {
  try {
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return {};
    const path = join(dir, file);
    const stat = lstatSync(path, { throwIfNoEntry: false });
    if (!stat?.isFile() || stat.nlink !== 1 || stat.size > 4 * 1024 * 1024) return {};
    const value: unknown = JSON.parse(readFileSync(path, 'utf8'));
    if (isObject(value) && value.version === 1) return value;
  } catch { /* Um arquivo anterior ilegível não impede a abertura da 3.x. */ }
  return {};
}

function label(raw: unknown) {
  if (typeof raw !== 'string' || /[\\/@\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(raw) || redact(raw).redacted) return;
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

// Na 2.x os caminhos UNC já estão gravados com barras normais.
function room(path: string) {
  if (!/^(?:[a-z]:[\\/]|\/|\\\\)/i.test(path) || path.length > 4096) return;
  return projectOf(path.startsWith('//') ? path.replaceAll('/', '\\') : path);
}

function character(path: string, raw: unknown) {
  const project = room(path);
  if (!project || !isObject(raw) || (raw.look !== 'm' && raw.look !== 'f')) return;
  const name = parseCharacterName(raw.name), seed = parseSeed(raw.seed);
  const parts = raw.parts === undefined ? {} : parseAppearanceParts(raw.parts);
  if (!name || !label(name) || seed === null || !parts) return;
  const at = Number.isSafeInteger(raw.at) ? Number(raw.at) : 0;
  const owner = typeof raw.owner === 'string' && raw.owner.length <= 200 ? raw.owner : '';
  return { project, owner, name, seed, parts, at };
}

export function previousProfile(dataDir: string): PreviousProfile | undefined {
  if (basename(dataDir) !== 'office3') return;
  const dir = join(dirname(dataDir), 'habblaud');
  const { aliases } = read(dir, 'rooms.json');
  const { names, rooms } = read(dir, 'names.json');
  const labels = new Map<string, string>();
  for (const [path, value] of Object.entries(isObject(aliases) ? aliases : {})) {
    const key = room(path)?.aliasId, name = label(value);
    if (key && name) labels.set(key, labels.has(key) && labels.get(key) !== name ? '' : name);
  }
  const people = new Map<string, string>();
  for (const [session, value] of Object.entries(isObject(names) ? names : {})) {
    if (!isObject(value) || (value.look !== 'm' && value.look !== 'f')) continue;
    const name = parseCharacterName(value.name);
    if (session && name && label(name)) people.set(session, name);
  }
  const characters = Object.entries(isObject(rooms) ? rooms : {}).map(([path, value]) => character(path, value))
    .filter(c => c !== undefined).sort((a, b) => b.at - a.at);
  if (!labels.size && !people.size && !characters.length) return;

  // A 2.x ignorava a caixa para apelidos até no Linux. Não escolher entre pastas distintas.
  const projects = new Map<string, string>();
  const observe = (key: string, project: string) => {
    if (!labels.has(key)) return;
    if (!projects.has(key)) projects.set(key, project);
    else if (projects.get(key) !== project) projects.set(key, '');
  };
  for (const c of characters) observe(c.project.aliasId, c.project.roomId);
  const session = (a: SourceAgent) => a.legacySession ?? a.key.session;
  const fromReplay = previousBonds(dir, people);
  let mains: SourceAgent[] = [];
  return {
    identify(agents) {
      mains = agents.filter(a => !a.parentId && !a.continues && !a.demo);
      const counts = new Map<string, number>();
      for (const a of mains) {
        if (a.aliasId && a.roomId) observe(a.aliasId, a.roomId);
        counts.set(session(a), (counts.get(session(a)) ?? 0) + 1);
      }
      const aliasesByProject = new Map<string, string>();
      for (const a of mains) {
        const alias = a.aliasId && projects.get(a.aliasId) && labels.get(a.aliasId);
        if (alias && a.projectId) aliasesByProject.set(a.projectId, alias);
      }
      return agents.map(a => {
        const alias = a.projectId && aliasesByProject.get(a.projectId);
        const name = !a.parentId && !a.continues && counts.get(session(a)) === 1 && people.get(session(a));
        // A 2.x calculava os vínculos a partir das sementes. No Claude, procurar a semente do replay.
        const seed = a.legacySession && (a.provider === 'omp' || a.provider === 'antigravity')
          ? hash32(a.provider + ':' + a.legacySession) : name && a.provider === 'claude-code' ? fromReplay(a, name) : a.legacySeed;
        return { ...a, ...(name && seed !== undefined ? { appearanceSeed: seed } : {}), ...(alias ? { projectName: alias } : {}), ...(name ? { name } : {}) };
      });
    },
    draft() {
      const list = [];
      const used = new Set<string>(), ids = new Set<string>();
      for (const { project, owner, name, seed, parts, at } of characters) {
        const candidates = mains.filter(a => a.roomId === project.roomId);
        const exact = candidates.filter(a => session(a) === owner);
        if (exact.length > 1 || new Set(candidates.map(a => a.projectId)).size > 1) continue;
        // Tal como na 2.x, uma sessão que já tem nome próprio não toma o lugar de outro dono.
        const eligible = candidates.filter(a => !owner || !people.has(session(a)));
        const agent = exact[0] ?? (eligible.length === 1 ? eligible[0] : undefined);
        if (!agent && candidates.length) continue;
        const id = 'v2_' + project.roomId;
        if (ids.has(id) || used.has(nameKey(name))) continue;
        ids.add(id);
        used.add(nameKey(name));
        // Sem sessão aberta, a regra normal do prédio entrega o personagem ao próximo agente do projeto.
        list.push({ id, project: agent?.projectId ?? project.projectId, owner: agent?.id ?? id,
          name, seed, ...(Object.keys(parts).length ? { parts } : {}), at });
        if (list.length === 200) break;
      }
      if (!list.length) return null;
      return { revision: 0, updatedAt: 0, doc: { schemaVersion: 1, name: 'Meu prédio', floors: [],
        pins: {}, waitInReception: true, characters: list } };
    },
  };
}
