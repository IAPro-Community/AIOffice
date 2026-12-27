import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { check, safe } from './integration-files.ts';
import { isObject } from './http.ts';

const run = promisify(execFile);
export const plugins = ['messages', 'permissions', 'usage'];
export const market = 'aioffice-v3';
export interface Subscription { root: string; ids: string[]; added: boolean }

// Só a CLI altera o registro de plugins. Não reconstruir settings.json a partir de uma cópia antiga.
export function catalog(binary: string, env: NodeJS.ProcessEnv, root: string, folder: string) {
  safe(join(root, 'settings.json'));
  safe(join(root, 'plugins', 'known_marketplaces.json'));
  safe(join(root, 'plugins', 'installed_plugins.json'));
  const cli = async (...args: string[]) => (await run(binary, ['plugin', ...args], {
    env: { ...env, CLAUDE_CONFIG_DIR: root }, cwd: folder, windowsHide: true, timeout: 30000, maxBuffer: 2_000_000,
  })).stdout;
  async function state() {
    const markets: unknown = JSON.parse(await cli('marketplace','list','--json'));
    const list: unknown = JSON.parse(await cli('list','--json'));
    const items = isObject(list) ? list.installed : list;
    check(Array.isArray(markets) && Array.isArray(items));
    const found = markets.find(m => m.name === market);
    if (found) check(resolve(found.path ?? found.installLocation) === resolve(folder));
    return { found, ours: items.filter(i => typeof i.id === 'string' && i.id.endsWith('@' + market)) };
  }
  return {
    async install(record: Subscription, save: () => void) {
      const { found, ours } = await state();
      check(!found && !ours.length);
      await cli('marketplace', 'add', folder);
      record.added = true;
      save();
      for (const name of plugins) {
        const id = 'aioffice-' + name + '@' + market;
        await cli('install', id, '--scope', 'user');
        record.ids.push(id);
        save();
      }
      const after = await state();
      check(after.found && record.ids.every(id => after.ours.some(i => i.id === id && i.enabled !== false && !i.errors?.length)));
    },
    async remove(record: Subscription) {
      if (!record.added) return;
      const { found, ours } = await state();
      check(ours.every(i => record.ids.includes(i.id) && (!i.scope || i.scope === 'user')));
      for (const item of ours) await cli('uninstall', item.id, '--scope', 'user');
      if (found) await cli('marketplace', 'remove', market);
      const after = await state();
      check(!after.found && !after.ours.length);
      record.added = false;
    },
  };
}
