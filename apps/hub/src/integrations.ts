import { randomUUID } from 'node:crypto';
import { accessSync, constants, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { basename, isAbsolute, join, resolve, sep } from 'node:path';
import { deliverBatch } from '../bridges/codex.ts';
import { HttpError } from './http.ts';
import { change, check, digest, hooks, inspect, json, read, runner, type Hooks } from './integration-files.ts';
import { catalog, plugins, type Subscription } from './integration-plugins.ts';
import type { Profile } from './profiles.ts';
import type { Original } from './original.ts';
import { readingFromLiveFile, type Reading } from './quotas.ts';
import { findProgram } from './talk.ts';

const definitions = [
  { id: 'claude-plugins', name: 'Plugins do Claude Code', provider: 'claude' },
  { id: 'codex-hooks', name: 'Integração do Codex', provider: 'codex' },
  { id: 'omp-bridge', name: 'Ponte do OMP', provider: 'omp' },
  { id: 'antigravity-hooks', name: 'Integração do Antigravity', provider: 'antigravity' },
] as const;
type Definition = typeof definitions[number];
type Provider = Definition['provider'];
type Integration = Definition & {
  state: 'missing' | 'installed' | 'outdated' | 'working' | 'unavailable' | 'error';
  installedVersion?: string; version?: string; message?: string; accounts?: string[];
  canInstall: boolean; canRemove: boolean;
};
interface Receipt {
  key: string; port: number; version: string; ready: boolean; roots: string[];
  runtime: string; files: Record<string, string>; configs: Hooks[]; subscriptions: Subscription[];
  previous?: string;
}
interface Options {
  env: NodeJS.ProcessEnv; home: string; dataDir: string; assets: string;
  profiles: Profile[]; claudeBin?: string; codexBin?: string; original?: Original;
  /** Liga sozinha, ao abrir, a integração de cada ferramenta presente, como a 2.x fazia. Só o aplicativo instalado pede. */
  auto?: boolean;
}

export function createIntegrations(opts: Options) {
  const { env, home, dataDir, profiles, assets } = opts;
  const dir = join(dataDir, 'integrations');
  const extension = join(home, '.omp', 'agent', 'extensions', 'aioffice-bridge.ts');
  const source = (name: string) => {
    check(isAbsolute(assets));
    return readFileSync(join(assets, name), 'utf8');
  };
  const usage = new Map<string, Reading>();
  const servers = new Map<Provider, Server>();
  const active = new Map<Provider, Receipt>();
  const failures = new Map<Provider, string>();
  const receipt = (p: Provider) => join(dir, p + '.json');
  // O que a pessoa removeu pelo botão não volta sozinho. Arquivo ilegível: nada liga sozinho.
  const offFile = join(dir, 'off.json');
  function removed(): Provider[] {
    const all = definitions.map(d => d.provider);
    try {
      const raw = read(offFile);
      const list: unknown = raw === undefined ? [] : JSON.parse(raw).providers;
      return Array.isArray(list) ? all.filter(p => list.includes(p)) : all;
    } catch { return all; }
  }
  function remember(p: Provider, off: boolean) {
    const old = read(offFile);
    const list = removed().filter(x => x !== p);
    if (off) list.push(p);
    if (old === undefined && !list.length) return;
    change(offFile, old, list.length ? json({ providers: list }) : undefined);
  }
  const folder = (r: Receipt) => join(dir, r.key);
  let port = 0, closed = false, busy: Provider | undefined, polling = false;
  let timer: NodeJS.Timeout | undefined;

  function executable(p: Provider) {
    const extra = [join(home, '.local', 'bin')];
    const bin = p === 'claude' ? opts.claudeBin : p === 'codex' ? opts.codexBin :
      p === 'omp' ? env.AIOFFICE_V3_OMP_BIN || findProgram('omp', env, extra) :
      env.AIOFFICE_V3_AGY || findProgram('agy', env, extra) || findProgram('antigravity', env, extra);
    try {
      if (bin && isAbsolute(bin) && statSync(bin).isFile()) { accessSync(bin, constants.X_OK); return bin; }
    } catch { /* ferramenta removida */ }
    return undefined;
  }
  const accounts = (p: Provider) => profiles.filter(a => !a.bot && a.provider === (p === 'claude' ? 'claude-code' : p));
  function load(p: Provider): Receipt | undefined {
    const raw = read(receipt(p));
    if (raw === undefined) return;
    const r: Receipt = JSON.parse(raw);
    check(/^[0-9a-f-]{36}$/.test(r.key) && Number.isInteger(r.port) && r.port > 0 && r.port <= 65535);
    // Um recibo inválido não pode redirecionar a remoção para outro arquivo.
    check(r.roots.every(root => isAbsolute(root) && resolve(root) === root));
    check(Object.keys(r.files).every(f => p === 'omp' ? f === extension :
      resolve(f) === f && f.startsWith(folder(r) + sep)));
    check(r.configs.every(c => p === 'codex' ? !c.agy && r.roots.some(root => c.file === join(root, 'hooks.json')) :
      p === 'antigravity' && c.agy && c.file === join(home, '.gemini', 'config', 'hooks.json')));
    check(r.subscriptions.every(sub => p === 'claude' && r.roots.includes(sub.root)));
    return r;
  }
  function save(p: Provider, r: Receipt) {
    const file = receipt(p);
    const old = read(file);
    check(old === undefined || JSON.parse(old).key === r.key);
    change(file, old, json(r));
  }
  function version() {
    const v = JSON.parse(source('manifest.json')).version;
    check(typeof v === 'string' && /^\d+\.\d+\.\d+$/.test(v));
    return v;
  }
  function disabled(p: Provider) {
    return env.AIOFFICE_V3_TALK === 'off' || ((p === 'claude' || p === 'codex') && !accounts(p).length) ||
      (p === 'omp' && env.AIOFFICE_V3_OMP_DIR === 'off') ||
      (p === 'antigravity' && env.AIOFFICE_V3_ANTIGRAVITY_DIR === 'off');
  }
  function status(def: Definition): Integration {
    const p = def.provider, rows = accounts(p);
    const item: Integration = { ...def, state: 'missing', canInstall: false, canRemove: false };
    if (rows.length) item.accounts = rows.map(a => a.account);
    if (busy === p) return { ...item, state: 'working', message: 'Alterando a integração…' };
    try {
      const r = load(p);
      const bin = executable(p);
      item.canRemove = !busy && !!r && (p !== 'claude' || !!bin);
      if (r?.ready) item.installedVersion = r.version;
      if (!bin || disabled(p)) {
        return { ...item, state: 'unavailable', message: 'Ferramenta ausente ou desligada. Instale ou habilite a ferramenta e reinicie a central.' };
      }
      item.version = version();
      item.canInstall = !busy && !!port && !closed;
      if (failures.has(p) || (r && !r.ready)) return { ...item, state: 'error', message: failures.get(p) ?? 'Instalação interrompida. Remova e tente novamente.' };
      if (!r) return item;
      if (r.version !== item.version || r.runtime !== process.execPath || !active.has(p) ||
        json(r.roots) !== json(rows.map(a => a.root)) || !r.configs.every(c => inspect(c)) ||
        !Object.entries(r.files).every(([file, hash]) => digest(read(file) ?? '') === hash)) {
        return { ...item, state: 'outdated', message: 'Reinstale para atualizar a integração.' };
      }
      return { ...item, canInstall: false, state: 'installed', message: p === 'codex' ?
        'Reabra o Codex e confira os ganchos em /hooks. A confiança é decidida no terminal.' : 'Reabra as sessões para carregar a integração.' };
    } catch { return { ...item, state: 'error', message: 'Confira os arquivos da integração e as permissões da pasta.' }; }
  }

  // Um endereço de descoberta por integração. Só revela a porta atual, sem receber pedidos de sessão.
  async function listen(p: Provider, r: Receipt) {
    const server = createServer((req, res) => {
      if (active.get(p) !== r || req.method !== 'GET' || req.url !== '/' + p ||
          req.headers.host !== '127.0.0.1:' + r.port || req.socket.remoteAddress !== '127.0.0.1' ||
          Object.keys(req.headers).some(k => /^(origin$|sec-fetch-site$|forwarded|x-forwarded-|cf-|x-real-ip)/.test(k))) {
        res.writeHead(403).end();
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ port, key: r.key }));
    });
    await new Promise<void>((ok, fail) => {
      server.once('error', fail);
      server.listen(r.port, '127.0.0.1', () => ok());
    });
    if (closed) { server.close(); throw new Error('Encerrada'); }
    r.port = (server.address() as AddressInfo).port;
    servers.set(p, server);
    server.unref();
  }

  function activate(p: Provider, r: Receipt) {
    if (closed) return;
    active.set(p, r);
    if (p !== 'codex') return;
    const roots = new Set(r.roots.filter(root => accounts(p).some(a => a.root === root)));
    opts.original?.codexProfiles(roots);
    timer = setInterval(async () => {
      const binary = executable(p);
      if (polling || !binary || !roots.size) return;
      polling = true;
      try { await deliverBatch(port, binary, roots, () => active.get(p) === r); }
      catch { /* não repetir uma mensagem em trânsito */ }
      finally { polling = false; }
    }, 1500);
    timer.unref();
  }
  function stop(p: Provider) {
    active.delete(p);
    servers.get(p)?.close();
    servers.get(p)?.closeAllConnections();
    servers.delete(p);
    if (p === 'claude') usage.clear();
    if (p === 'codex') clearInterval(timer);
    opts.original?.disconnect(p === 'claude' ? 'claude-code' : p);
  }

  async function remove(p: Provider, r: Receipt) {
    stop(p);
    const files = Object.entries(r.files);
    for (const [file, hash] of files) {
      const current = read(file);
      check(current === undefined || digest(current) === hash || (file === extension && current === r.previous));
    }
    for (const sub of r.subscriptions) {
      await catalog(executable(p)!, env, sub.root, folder(r)).remove(sub);
      save(p, r);
    }
    for (const c of r.configs) inspect(c, true);
    for (const [file, hash] of files) {
      const current = read(file);
      if (current !== undefined && digest(current) === hash) change(file, current, file === extension ? r.previous : undefined);
    }
    const raw = read(receipt(p));
    check(raw !== undefined && JSON.parse(raw).key === r.key);
    change(receipt(p), raw);
  }

  async function install(p: Provider) {
    const r: Receipt = { key: randomUUID(), port: 0, runtime: process.execPath, roots: accounts(p).map(a => a.root),
      version: version(), ready: false, files: {}, configs: [], subscriptions: [] };
    await listen(p, r);
    const render = (path: string) => source(path).replaceAll('__INSTANCE__', r.key)
      .replaceAll('__DISCOVERY__', 'http://127.0.0.1:' + r.port + '/' + p);
    const base = folder(r);
    const put = (file: string, text: string) => {
      const old = read(file);
      check(old === undefined || (file === extension && old === r.previous));
      r.files[file] = digest(text);
      save(p, r);
      change(file, old, text);
    };
    const add = (file: string, cmd: string, agy = false) => {
      const plan = hooks(file, cmd, agy);
      r.configs.push(plan.record);
      save(p, r);
      change(file, plan.raw, plan.next);
    };
    const endpoint = '\n' + render('endpoint.mjs');
    if (p === 'omp') {
      const old = read(extension);
      if (old !== undefined) {
        // Só a extensão exata da 2.4.7 com a porta normalizada. Repor os bytes ao remover.
        check(digest(old.replaceAll('\r\n','\n').replaceAll(/127\.0\.0\.1:\d+/g, '127.0.0.1:PORT')) ===
          '2ebff0f42c886d386d7dd0dad2a07f13f3397c8f3f01fd04f886f4474b57b459');
        r.previous = old;
      }
      put(extension, render('omp/aioffice-bridge.ts') + endpoint);
    } else {
      const cmd = runner(base, put);
      if (p === 'antigravity') {
        put(join(base, 'hook.mjs'), render('antigravity/hook.mjs') + endpoint);
        add(join(home, '.gemini', 'config', 'hooks.json'), cmd, true);
      } else {
        const prelude = render(p === 'codex' ? 'codex/hook.mjs' : 'claude/permissions/hooks/permission.mjs');
        put(join(base, 'hook.mjs'), prelude + endpoint + '\n' + render('permission.mjs'));
        if (p === 'codex') {
          for (const root of r.roots) add(join(root, 'hooks.json'), cmd);
        } else {
          const copy = (path: string) => put(join(base, path), render('claude/' + path).replace('"__RUNNER__"', () => JSON.stringify(cmd)));
          copy('.claude-plugin/marketplace.json');
          for (const name of plugins) {
            copy(name + '/.claude-plugin/plugin.json');
            copy(name + '/hooks/hooks.json');
            if (name !== 'permissions') {
              const path = name + '/hooks/register.ts';
              put(join(base, path), render('claude/module.ts') + '\n' + render('claude/' + path));
            }
          }
          for (const root of r.roots) {
            const sub: Subscription = { root, ids: [], added: false };
            r.subscriptions.push(sub);
            await catalog(executable(p)!, env, root, base).install(sub, () => save(p, r));
          }
        }
      }
    }
    r.ready = true;
    save(p, r);
    activate(p, r);
  }

  /** Um pedido por vez. `asked` marca a escolha da pessoa; a ligação automática não mexe nessa memória. */
  async function run(p: Provider, action: 'install' | 'remove', asked: boolean) {
    try {
      if (asked) remember(p, action === 'remove');
      const previous = load(p);
      if (previous) await remove(p, previous);
      if (action === 'install') await install(p);
    } catch {
      stop(p);
      try {
        const r = load(p);
        if (r && !r.ready) await remove(p, r);
      } catch { /* preservar o recibo para uma nova tentativa */ }
      failures.set(p, 'Não foi possível concluir. Confira a ferramenta e os arquivos existentes antes de tentar novamente.');
    } finally { busy = undefined; }
  }

  return {
    usage,
    report(body: Record<string, unknown>) {
      const match = accounts('claude').filter(a => basename(a.root) === body.account && active.get('claude')?.roots.includes(a.root));
      const reading = readingFromLiveFile({ five_hour: body.five_hour, seven_day: body.seven_day }, Date.now(), Date.now());
      if (match.length !== 1 || !reading) return false;
      usage.set(match[0]!.root, reading);
      return true;
    },
    async start(actual: number) {
      port = actual;
      for (const { provider: p } of definitions) {
        try {
          const r = load(p);
          if (!r?.ready || disabled(p) || !executable(p)) continue;
          await listen(p, r);
          activate(p, r);
        } catch { failures.set(p, 'Não foi possível retomar a integração. Confira a porta local ou reinstale.'); }
      }
      if (!opts.auto) return;
      // Como na 2.x: ferramenta presente, integração ligada e conferida ao abrir. Refaz só o que o próprio aplicativo
      // mudou (versão, executável depois de uma atualização, contas); arquivo alterado por fora espera a pessoa.
      const skip = removed();
      for (const def of definitions) {
        const p = def.provider;
        if (closed || skip.includes(p)) continue;
        const item = status(def);
        if (!item.canInstall) continue;
        if (item.state === 'outdated') {
          const r = load(p);
          if (!r || (r.version === item.version && r.runtime === process.execPath &&
            json(r.roots) === json(accounts(p).map(a => a.root)))) continue;
        } else if (item.state !== 'missing') continue;
        busy = p;
        await run(p, 'install', false);
      }
    },
    list: () => definitions.map(status),
    request(id: string, action: 'install' | 'remove') {
      const def = definitions.find(d => d.id === id);
      if (!def) throw new HttpError(404, 'Integração desconhecida.');
      const item = status(def);
      if (!(action === 'install' ? item.canInstall : item.canRemove)) return { accepted: false, item };
      const p = def.provider;
      busy = p;
      failures.delete(p);
      setImmediate(() => void run(p, action, true));
      return { accepted: true, item: status(def) };
    },
    close() {
      closed = true;
      for (const { provider } of definitions) stop(provider);
    },
  };
}
