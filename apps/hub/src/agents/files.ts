/** Acha os arquivos de sessão mexidos há pouco tempo, sem varrer o disco a cada consulta. */
import { readdirSync, realpathSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface SessionFile {
  file: string;
  mtime: number;
  size: number;
}

export interface Finder {
  /** Os `max` arquivos mais recentes mexidos depois de `since`. */
  recent(now: number, since: number, max: number): SessionFile[];
}

const SCAN_EVERY_MS = 10_000;

/**
 * `depth` é quantos níveis de pasta existem entre `root` e os arquivos `.jsonl`
 * (Claude Code: 1, pasta do projeto; Codex: 3, ano/mês/dia).
 */
export function sessionFinder(root: string, depth: number, pattern?: readonly (string | RegExp)[]): Finder {
  // Uma regra por componente, inclusive o arquivo. Evita entrar em pastas alheias ao formato.
  const matches = (name: string, level: number) => {
    const rule = pattern?.[level];
    return !rule || (typeof rule === 'string' ? name === rule : rule.test(name));
  };
  let scannedAt = -Infinity;
  let known: string[] = [];

  const walk = (dir: string, level: number, out: string[]): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!matches(entry.name, level)) continue;
      if (level < depth) {
        if (entry.isDirectory()) walk(join(dir, entry.name), level + 1, out);
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        out.push(join(dir, entry.name));
      }
    }
  };

  return {
    recent(now, since, max) {
      const full = now - scannedAt >= SCAN_EVERY_MS;
      let candidates = known;
      if (full) {
        candidates = [];
        walk(root, 0, candidates);
        scannedAt = now;
      }
      const found: SessionFile[] = [];
      let rootPath: string | undefined;
      for (const file of candidates) {
        try {
          // Entre duas varreduras uma pasta do cache pode ter virado um link.
          const stat = statSync(file);
          if (!stat.isFile() || stat.mtimeMs < since) continue;
          if (pattern && relative(rootPath ??= realpathSync(root), realpathSync(file)) !== relative(root, file)) continue;
          found.push({ file, mtime: Math.round(stat.mtimeMs), size: stat.size });
        } catch {
          // Arquivo apagado entre a listagem e a leitura.
        }
      }
      found.sort((a, b) => b.mtime - a.mtime);
      // Entre duas varreduras completas, só os arquivos recentes são conferidos de novo.
      if (full) known = found.map((f) => f.file);
      return found.slice(0, max);
    },
  };
}
