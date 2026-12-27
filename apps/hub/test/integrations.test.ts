import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createIntegrations } from '../src/integrations.ts';
import { createOriginal } from '../src/original.ts';
import { discoverProfiles } from '../src/profiles.ts';
import type { SourceAgent } from '../src/agents/types.ts';
import { startHub, tempDir } from './helpers.ts';

const assets = fileURLToPath(new URL('../integrations', import.meta.url));
const thread = '12345678-1234-4000-8000-123456789012';
const list = '/api/integrations';
const extension = 'chrome-extension://' + 'a'.repeat(32);
const save = (path: string, s: string) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, s, { mode: 0o700 });
};
const read = (path: string) => readFileSync(path, 'utf8');
const parse = (path: string) => JSON.parse(read(path));
const cli = [
  'const fs = require("node:fs"), args = process.argv.slice(2);',
  'const dir = process.env.CLAUDE_CONFIG_DIR, file = dir + "/state.json";',
  'const state = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {market:[], plugins:[]};',
  'if (args[0] !== "plugin") process.exit(2);',
  'if (args[1] === "list") console.log(JSON.stringify(state.plugins));',
  'else if (args[1] === "marketplace" && args[2] === "list") console.log(JSON.stringify(state.market));',
  'else if (args[1] === "marketplace" && args[2] === "add") state.market = [{name:"aioffice-v3", path:args[3]}];',
  'else if (args[1] === "marketplace" && args[2] === "remove") state.market = [];',
  'else if (args[1] === "install") state.plugins.push({id:args[2],scope:args[4]});',
  'else if (args[1] === "uninstall") state.plugins = state.plugins.filter(i=>i.id!==args[2]);',
  'else process.exit(1);',
  'fs.mkdirSync(dir,{recursive:true}); fs.writeFileSync(file,JSON.stringify(state));',
].join('\n');

async function fixture(t: TestContext, binaries = true, source = assets, auto = false) {
  const mode = { auto };
  const root = tempDir();
  const home = join(root, "teste d'uso"), dataDir = join(home, 'office3'), bin = join(home, 'bin');
  const env = { HOME: home, USERPROFILE: home, PATH: bin };
  const path = (name: string) => join(bin, name);
  if (binaries) {
    for (const name of ['omp','agy','codex','claude']) save(path(name), '#!' + process.execPath + '\n' +
      (name === 'claude' ? cli : 'require("node:fs").appendFileSync(require("node:path").join(__dirname,"..","calls"),JSON.stringify(process.argv.slice(2))+"\\n")'));
  }
  mkdirSync(dataDir, { recursive: true });
  const profiles = discoverProfiles(env, home, 'off');
  const original = createOriginal(profiles);
  const agents = ['claude-code','codex','omp','antigravity'].map((provider, i): SourceAgent => ({
    provider, name: provider, id: provider, legacySession: provider,
    key: { account: profiles[i]?.account ?? 'default', provider, agent: 'main', session: i === 1 ? thread : provider },
    status: 'idle', activeAt: Date.now(), capabilities: ['observe'],
  }));
  const open = async () => {
    const integrations = createIntegrations({ env, home, dataDir, assets: source, profiles, original,
      claudeBin: path('claude'), codexBin: path('codex'), auto: mode.auto });
    const server = await startHub({ integrations, original, demoMode: 'never', trustedOrigins: [extension], trustedPorts: [4999],
      adapters: [{ name: 'fake', available: () => true, poll: () => agents }],
      quotas: { profiles, claudeConfigDir: join(home,'.claude'), liveUsage: integrations.usage, demo: 'never' } });
    server.clock.now = Date.now(); return server;
  };
  let hub = await open();
  t.after(async () => { await hub.close(); original.close(); rmSync(root, { recursive: true, force: true }); });
  const call: typeof hub.call = (...args) => hub.call(...args);
  const get = async (path = list) => (await call('GET', path)).body;
  const post = (path: string, data?: object) => call('POST', path, data, { origin: 'http://127.0.0.1:' + hub.port });
  async function change(id: string, action = 'install', expected = action === 'install' ? 'installed' : 'missing') {
    const result = await post(list + '/' + id + '/' + action, action === 'install' ? undefined : {});
    assert.equal(result.status, 202, JSON.stringify(result.body));
    assert.equal(result.body.state, 'working');
    await until(async () => {
      const item = (await get()).items.find((i: { id: string }) => i.id === id);
      if (item.state === 'working') return false;
      assert.equal(item.state, expected, JSON.stringify(item));
      return true;
    });
  }
  const hook = (command: string, body: object) => new Promise<string>((ok, fail) => {
    const child = spawn(command, { shell: true, env, cwd: home, timeout: 8000 });
    let out = '', error = '';
    child.stdout.on('data', chunk => out += chunk);
    child.stderr.on('data', chunk => error += chunk);
    child.on('close', code => code === 0 ? ok(out) : fail(Error(error)));
    child.stdin.end(JSON.stringify(body));
  });
  return { home, dataDir, get, post, call, change, hook, mode, off: join(dataDir, 'integrations', 'off.json'), env: env as NodeJS.ProcessEnv,
    restart: async () => { const port = hub.port; await hub.close(); hub = await open(); assert.notEqual(port, hub.port); },
    omp: join(home, '.omp/agent/extensions/aioffice-bridge.ts'), agy: join(home,'.gemini/config/hooks.json'),
    codex: join(home, '.codex/hooks.json'), provider: (name: string) => join(dataDir,'integrations',name + '.json') };
}
async function until(done: () => Promise<boolean>) {
  for (let i = 0; i < 250; i++) { if (await done()) return; await delay(40); }
  assert.fail('Prazo de teste esgotado');
}

test('Ferramentas ausentes, sem efeito na abertura ou na consulta', async t => {
  const f = await fixture(t, false);
  assert.deepEqual((await f.get()).items.map((i: { state: string }) => i.state), Array(4).fill('unavailable'));
  assert.equal((await f.post(list + '/omp-bridge/install')).status, 409);
  assert.deepEqual(readdirSync(f.dataDir), []);
});
test('Apenas origem da própria central, corpo vazio e IDs conhecidos', async t => {
  const f = await fixture(t);
  const path = list + '/codex-hooks/install';
  for (const headers of [{ origin: extension }, { origin: 'http://127.0.0.1:4999' }, { origin: 'https://example.invalid' },
    { 'x-forwarded-host': 'localhost' }, { 'cf-ray': 'teste' }, { host: 'example.invalid' }] as Record<string,string>[]) {
    assert.equal((await f.call('GET', list, undefined, headers)).status, 403);
    assert.equal((await f.call('POST', path, {}, headers)).status, 403);
  }
  assert.equal((await f.call('POST', path)).status, 403);
  assert.equal((await f.post(path, { enable: true })).status, 400);
  assert.equal((await f.post(list + '/outro/install')).status, 404);
  assert.equal((await f.post(list + '/omp-bridge/remove')).status, 409);
  assert.equal(existsSync(f.codex), false);
  assert.deepEqual(readdirSync(f.dataDir), []);
});
test('Pasta de distribuição relativa não é carregada', async t => {
  const f = await fixture(t, true, '../integrations');
  assert.equal((await f.post(list + '/omp-bridge/install')).status, 409);
  assert.ok(!existsSync(f.omp));
});
const posix = { skip: process.platform === 'win32' };
test('Codex mantém grupos e decisões de confiança, recusa explícita, fila interna e remoção', posix, async t => {
  const f = await fixture(t);
  const previous = { hooks: { PermissionRequest: [{ hooks: [{ command: 'original' }] }] }, keep: true };
  save(f.codex, JSON.stringify(previous));
  const config = join(f.home,'.codex/config.toml');
  save(config, '# preservar');
  await f.change('codex-hooks');
  assert.equal((await f.post(list + '/codex-hooks/install')).status, 409);
  const data = parse(f.codex);
  const cmd = data.hooks.PermissionRequest[1].hooks[0].command;
  const response = f.hook(cmd, { hook_event_name: 'PermissionRequest', session_id: thread, tool_name: 'Bash', tool_input: { command: 'npm test' } });
  await until(async () => (await f.get('/api/original')).requests.length === 1);
  const [{ id, agentId, actionHash }] = (await f.get('/api/original')).requests;
  assert.equal((await f.post('/api/permissions/' + id + '/decision', { agentId, actionHash, behavior: 'deny' })).status, 200);
  assert.equal(JSON.parse(await response).hookSpecificOutput.decision.behavior, 'deny');
  await until(async () => (await f.get('/api/original')).agents.includes('codex'));
  assert.equal((await f.post('/api/messages', { agentId, id: 'teste-codex', text: 'teste' })).status, 201);
  await until(async () => (await f.get('/api/messages/teste-codex')).state === 'delivered');
  assert.deepEqual(parse(join(f.home,'calls')), ['queue','--thread=' + thread, '--message=teste']);
  save(f.codex, JSON.stringify({ ...data, later: 42 }));
  await f.change('codex-hooks','remove');
  assert.deepEqual(parse(f.codex), { ...previous, later: 42 });
  assert.equal(read(config), '# preservar');
  assert.ok(!existsSync(join(f.home,'.codex/sessions')));
});
test('Recusa arquivo inválido e link para outra pasta sem reescrever', posix, async t => {
  const f = await fixture(t);
  save(f.codex, '{');
  await f.change('codex-hooks','install','error');
  assert.equal(read(f.codex), '{');
  mkdirSync(dirname(f.omp), { recursive: true });
  symlinkSync(f.codex, f.omp);
  await f.change('omp-bridge','install','error');
  assert.equal(read(f.codex), '{');
});
test('OMP troca de porta sem reinstalar, entrega uma vez e desliga a extensão já carregada', posix, async t => {
  const f = await fixture(t);
  await f.change('omp-bridge');
  const code = read(f.omp);
  const receipt = parse(f.provider('omp'));
  const lookup = 'http://127.0.0.1:' + receipt.port + '/omp';
  assert.equal((await fetch(lookup,{ headers: { origin: 'https://example.invalid' } })).status,403);
  const mod = await import(pathToFileURL(f.omp).href);
  let poll!: () => Promise<void>;
  const messages: string[] = [];
  mod.default({ on: (name: string, fn: Function) => {
    if (name === 'session_start') fn({ sessionId: 'omp' }, { setInterval: (p: typeof poll) => { poll = p; } });
  }, sendUserMessage: (text: string) => messages.push(text) });
  await f.restart();
  assert.equal(read(f.omp), code);
  await poll();
  assert.equal((await f.post('/api/messages',{ agentId: 'omp', id: 'teste-omp', text: 'oi' })).status,201);
  await poll(); await poll();
  assert.deepEqual(messages,['oi']);
  await f.change('omp-bridge','remove');
  assert.ok(!existsSync(f.omp));
  await poll();
  assert.deepEqual((await f.get('/api/original')).agents,[]);
});
test('OMP não sobrescreve arquivo existente nem apaga extensão modificada', posix, async t => {
  const f = await fixture(t);
  save(f.omp,'// existente');
  await f.change('omp-bridge','install','error');
  assert.equal(read(f.omp),'// existente');
  rmSync(f.omp);
  await f.change('omp-bridge');
  save(f.omp,read(f.omp) + '\n// local');
  assert.equal((await f.get()).items[2].state,'outdated');
  await f.change('omp-bridge','remove','error');
  assert.ok(read(f.omp).endsWith('// local'));
});
test('Antigravity mantém o arquivo da 2.x e injeta só na invocação seguinte', posix, async t => {
  const f = await fixture(t);
  const original = { AIOffice: { description: 'existente' }, other: 1 };
  save(f.agy,JSON.stringify(original));
  await f.change('antigravity-hooks');
  const hook = parse(f.agy).AiOffice3;
  assert.deepEqual(JSON.parse(await f.hook(hook.PreToolUse[0].hooks[0].command, { conversationId: 'antigravity' })),{});
  assert.equal((await f.post('/api/messages',{ agentId: 'antigravity', id: 'teste-agy', text: 'oi' })).status,201);
  assert.deepEqual(JSON.parse(await f.hook(hook.PreInvocation[0].command, { conversationId: 'antigravity' })),{ injectSteps: [{ userMessage: 'oi' }] });
  await f.change('antigravity-hooks','remove');
  assert.deepEqual(parse(f.agy),original);
});

test('Claude instala três plugins sob pedido, entrega, recebe cota, responde pergunta e remove só os seus', posix, async t => {
  const f = await fixture(t);
  const file = join(f.home,'.claude/state.json');
  const external = { id: 'outro@externo', scope: 'user' };
  save(file, JSON.stringify({ market: [], plugins: [external] }));
  const installing = f.change('claude-plugins');
  await until(async () => (await f.get()).items[0].state === 'working');
  assert.equal((await f.post(list + '/omp-bridge/install')).status,409);
  await installing;
  assert.equal(parse(file).plugins.length,4);
  const base = parse(file).market[0].path;
  assert.equal(parse(join(base,'.claude-plugin/marketplace.json')).plugins.length,3);
  const handlers = new Map<string, Function>();
  const sent: object[] = [];
  let poll!: () => void;
  const engine = {
    session: { id: () => 'claude-code', surfaces: () => ['terminal'], usage: () => ({ rateLimits: [{ kind: 'five_hour', percentUsed: 32 }] }) },
    clock: { every: (_: number, fn: () => void) => { poll = fn; } },
    env: { get: (key: string) => key === 'HOME' ? f.home : undefined },
    http: { fetch: async (url: string, options: RequestInit) => {
      const res = await fetch(url, options);
      return { ok: res.ok, text: await res.text() };
    } },
    prompt: { submit: (msg: object) => { sent.push(msg); } },
  };
  for (const name of ['usage','messages']) {
    const mod = await import(pathToFileURL(join(base,name,'hooks/register.ts')).href);
    mod.register((event: string, fn: Function) => handlers.set(event,fn));
    await handlers.get('session.start')!(engine, {}, () => {});
  }
  poll();
  await until(async () => (await f.get('/api/original')).agents.includes('claude-code'));
  assert.equal((await f.post('/api/messages',{ agentId: 'claude-code', id: 'teste-claude', text: 'oi' })).status,201);
  poll();
  await until(async () => (await f.get('/api/messages/teste-claude')).state === 'delivered');
  assert.deepEqual(sent, [{ text:'oi', asUser:true }]);
  assert.equal((await f.get('/api/quotas')).accounts[0].windows[0].usedPercent,32);
  const cmd = parse(join(base,'permissions/hooks/hooks.json')).hooks.PermissionRequest[0].hooks[0].command;
  const data = { session_id: 'claude-code', tool_name: 'AskUserQuestion', tool_input: {
    questions: [{ question:'Qual?', options:[{label:'A'},{label:'B'}] }],
  } };
  const answer = f.hook(cmd,data);
  await until(async () => (await f.get('/api/original')).requests.length === 1);
  const [{ id, agentId, actionHash }] = (await f.get('/api/original')).requests;
  const decision = { agentId, actionHash, behavior: 'answer', answers: [{ question: 0, options: [1] }] };
  assert.equal((await f.post('/api/permissions/' + id + '/decision', decision)).status,200);
  assert.deepEqual(JSON.parse(await answer).hookSpecificOutput.decision.updatedInput.answers, { 'Qual?':'B' });
  const held = f.hook(cmd,data);
  await until(async () => (await f.get('/api/original')).requests.length === 1);
  await f.change('claude-plugins','remove');
  assert.equal(await held,'');
  assert.deepEqual(parse(file),{market:[],plugins:[external]});
  assert.ok(!existsSync(join(f.home,'.claude/projects')));
});
test('Claude respeita um catálogo de mesmo nome de outra origem', posix, async t => {
  const f = await fixture(t);
  const file = join(f.home,'.claude/state.json');
  const previous = {market:[{ name:'aioffice-v3', path:f.home }],plugins:[]};
  save(file,JSON.stringify(previous));
  await f.change('claude-plugins','install','error');
  assert.deepEqual(parse(file),previous);
});

test('Recibo alterado não redireciona a remoção', posix, async t => {
  const f = await fixture(t);
  await f.change('codex-hooks');
  const file = f.provider('codex');
  const record = parse(file);
  const other = join(f.home, 'outra-configuracao.json');
  save(other, read(f.codex));
  record.configs[0].file = other;
  save(file, JSON.stringify(record));
  const result = await f.post(list + '/codex-hooks/remove');
  assert.equal(result.status, 409);
  assert.equal(result.body.state, 'error');
  assert.equal(read(other), read(f.codex));
});

test('Provedor desligado não retoma a porta de descoberta', posix, async t => {
  const f = await fixture(t);
  await f.change('omp-bridge');
  const { port } = parse(f.provider('omp'));
  f.env.AIOFFICE_V3_OMP_DIR = 'off';
  await f.restart();
  assert.equal((await f.get()).items[2].state, 'unavailable');
  await assert.rejects(fetch('http://127.0.0.1:' + port + '/omp'));
  assert.ok(existsSync(f.omp));
});

const states = async (f: { get: () => Promise<{ items: { state: string }[] }> }) => (await f.get()).items.map(i => i.state);
test('Aplicativo instalado sem ferramentas não grava nada ao abrir', async t => {
  const f = await fixture(t, false, assets, true);
  assert.deepEqual(await states(f), Array(4).fill('unavailable'));
  assert.deepEqual(readdirSync(f.dataDir), []);
});
test('Aplicativo instalado liga sozinho as ferramentas presentes e respeita o que a pessoa removeu', posix, async t => {
  const f = await fixture(t, true, assets, true);
  assert.deepEqual(await states(f), Array(4).fill('installed'));
  for (const file of [f.omp, f.agy, f.codex]) assert.ok(existsSync(file), file);
  assert.equal(parse(f.codex).hooks.PermissionRequest.length, 1);
  assert.ok(!existsSync(f.off));
  // Reabrir não refaz o que já está em dia.
  const before = read(f.provider('codex'));
  await f.restart();
  assert.deepEqual(await states(f), Array(4).fill('installed'));
  assert.equal(JSON.parse(read(f.provider('codex'))).key, JSON.parse(before).key);
  // Depois de uma atualização o executável muda de lugar: a integração é refeita sozinha.
  const moved = parse(f.provider('omp'));
  save(f.provider('omp'), JSON.stringify({ ...moved, runtime: '/opt/aioffice-antigo/aioffice' }));
  await f.restart();
  assert.deepEqual(await states(f), Array(4).fill('installed'));
  assert.equal(parse(f.provider('omp')).runtime, process.execPath);
  assert.notEqual(parse(f.provider('omp')).key, moved.key);
  // Removida a pedido: fica desligada depois de reabrir; as outras seguem.
  await f.change('codex-hooks', 'remove');
  assert.deepEqual(parse(f.off), { providers: ['codex'] });
  await f.restart();
  assert.deepEqual(await states(f), ['installed', 'missing', 'installed', 'installed']);
  assert.ok(!existsSync(f.codex));
  // Ligada de novo a pedido: a memória da remoção sai.
  await f.change('codex-hooks');
  assert.ok(!existsSync(f.off));
  await f.restart();
  assert.deepEqual(await states(f), Array(4).fill('installed'));
});
test('Ligação automática para na memória ilegível e não refaz arquivo alterado por fora', posix, async t => {
  const f = await fixture(t);
  assert.deepEqual(await states(f), Array(4).fill('missing'));
  save(f.off, '{');
  f.mode.auto = true;
  await f.restart();
  assert.deepEqual(await states(f), Array(4).fill('missing'));
  assert.equal(read(f.off), '{');
  rmSync(f.off);
  await f.restart();
  assert.deepEqual(await states(f), Array(4).fill('installed'));
  const changed = read(f.agy).replace('AiOffice3', 'AiOffice3-meu');
  save(f.agy, changed);
  await f.restart();
  assert.equal((await f.get()).items[3].state, 'outdated');
  assert.equal(read(f.agy), changed);
});
