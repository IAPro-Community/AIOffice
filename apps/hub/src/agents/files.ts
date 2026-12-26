/** Acha os arquivos de sessão mexidos há pouco tempo, sem varrer o disco a cada consulta. */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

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
export function sessionFinder(root: string, depth: number): Finder {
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
      for (const file of candidates) {
        try {
          const stat = statSync(file);
          if (stat.mtimeMs >= since) found.push({ file, mtime: Math.round(stat.mtimeMs), size: stat.size });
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
