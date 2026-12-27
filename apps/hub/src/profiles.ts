import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { hash32 } from './agents/types.ts';
import { basename, isAbsolute, join, resolve } from 'node:path';
import type { Adapter } from './agents/types.ts';

export interface Profile {
  provider: 'claude-code' | 'codex';
  root: string;
  dir: string;
  account: string;
  primary: boolean;
  bot: boolean;
  claudeJson?: string;
}

export function registered(root: string): { dir: string; provider: string }[] {
  try {
    const path = join(root, 'openbot-provider-accounts-v1.json');
    if (statSync(path).size > 256 * 1024) return [];
    const accounts = JSON.parse(readFileSync(path, 'utf8'))?.accounts;
    if (!Array.isArray(accounts)) return [];
    return accounts.slice(0, 32).flatMap(a =>
      typeof a?.id === 'string' && /^[a-zA-Z0-9_-]{1,80}$/.test(a.id) && ['claude', 'codex'].includes(a.provider)
        ? [{ dir: join(root, 'provider-accounts', a.id), provider: String(a.provider) }] : []);
  } catch { return []; }
}

const canonical = (path: string) => {
  try { return realpathSync(path); } catch { return resolve(path); }
};

export function discoverProfiles(env: NodeJS.ProcessEnv, home: string, openbot: string): Profile[] {
  const result: Profile[] = [];
  const bots = openbot === 'off' ? [] : registered(openbot);
  const paths = (s?: string) => (s ?? '').split(',').map(p => p.trim().replace(/^~[/\\]/, home + '/')).filter(p => isAbsolute(p));
  for (const provider of ['claude-code', 'codex'] as const) {
    const claude = provider === 'claude-code';
    const key = claude ? 'CLAUDE' : 'CODEX';
    const single = env['AIOFFICE_V3_' + key + '_DIR'];
    if (single === 'off') continue;
    const folder = claude ? 'projects' : 'sessions';
    const prefix = claude ? '.claude' : '.codex';
    const active = paths(claude ? env.CLAUDE_CONFIG_DIR : env.CODEX_HOME);
    const main = canonical(active[0] ?? join(home, prefix));
    const seen = new Set<string>();
    const add = (path: string, bot = false) => {
      const root = canonical(path);
      const dir = canonical(single && !bot ? single : join(root, folder));
      if (seen.has(dir) || seen.size >= 32) return;
      seen.add(dir);
      const primary = root === main && !bot;
      const suffix = createHash('sha256').update(dir).digest('hex').slice(0, 12);
      const claudeJson = claude && root === canonical(join(home, '.claude')) ? join(home, '.claude.json') : undefined;
      result.push({ provider, root, dir, primary, bot, claudeJson, account: (claude ? 'Claude' : 'Codex') + (primary ? '' : '-' + suffix) });
    };
    const overrides = paths(env['HABBLAUD_' + key + '_DIRS']);
    if (single) add(resolve(single, '..'));
    else if (overrides.length) overrides.forEach(p => add(p));
    else {
      add(main);
      active.forEach(p => add(p));
      try {
        for (const name of readdirSync(home).sort()) {
          if (name.startsWith(prefix) && existsSync(join(home, name, folder))) add(join(home, name));
        }
      } catch { /* Sem permissão para enumerar a pasta pessoal. */ }
      for (const bot of bots) if (bot.provider === key.toLowerCase()) add(bot.dir, true);
    }
  }
  return result;
}

// IDs antigos da conta principal permanecem válidos. Nenhuma cópia ou terminal
// de uma conta adicional pode usar o processo autenticado na conta principal.
export function scoped(source: Adapter, profile: Profile): Adapter {
  const suffix = profile.primary ? '' : '_' + profile.account.split('-')[1];
  const id = (raw: string) => raw + suffix;
  return {
    name: source.name, available: source.available,
    ...(profile.primary && source.locate ? { locate: source.locate } : {}),
    poll(now, emit) {
      return source.poll(now, (raw, event) => emit(id(raw), event)).map(agent => ({
        ...agent, id: id(agent.id),
        ...(profile.provider === 'claude-code' && !profile.bot ? { legacyAccount: basename(profile.root) } : {}),
        ...(profile.provider === 'codex' && !profile.bot ? { legacySeed: hash32(basename(profile.root) + ':' + agent.key.session) } : {}),
        ...(agent.parentId ? { parentId: id(agent.parentId) } : {}),
        key: { ...agent.key, account: profile.account },
      }));
    },
  };
}
