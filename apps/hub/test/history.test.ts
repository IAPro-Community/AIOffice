import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { once } from 'node:events';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHistory } from '../src/history/index.ts';
import { createRegistry } from '../src/registry.ts';
import { createHub } from '../src/app.ts';
import { createCommands } from '../src/commands.ts';
import { openStore } from '../src/store.ts';
import { claudeCodeAdapter } from '../src/agents/claude-code.ts';
import { ompAdapter } from '../src/agents/observed.ts';
import type { Adapter, SourceAgent } from '../src/agents/types.ts';
import { tempDir } from './helpers.ts';

const now = Date.parse('2026-12-26T12:00:00Z'), today = '2026-12-26';
const lines = (...rows: unknown[]) => rows.map(r => JSON.stringify(r) + '\n').join('');
function write(file: string, content: string, at = now) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  utimesSync(file, at/1000, at/1000);
}
function temp(t: TestContext) {
  const root = tempDir();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, dir: join(root, 'office3'), old: join(root, 'habblaud') };
}
function start(dir: string, adapters: Adapter[] = [], sources = {}, tz = 'UTC') {
  mkdirSync(dir, { recursive: true });
  const registry = createRegistry({ adapters, demoMode: 'never', maxAgents: 12, minPollMs: 0 });
  const history = createHistory({ dir, registry, tz, sources });
  const poll = (at: number) => { registry.refresh(at); history.sample(at); };
  const get = async (path: string, at = now): Promise<any> => {
    const url = new URL(path, 'http://localhost');
    return history.request(url.pathname.slice(1).split('/'), url.searchParams, at);
  };
  return { poll, get, registry, history };
}
const agent = (id: string, at: number): SourceAgent => ({
  id, provider: 'omp', name: 'prompt-privado', status: 'waiting_user', activeAt: at,
  projectId: 'p_ab1234567890', projectName: 'Minha loja', waitingFor: 'pergunta-privada',
  key: { agent: 'main', provider: 'omp', account: 'default', session: 'id-privado' }, capabilities: ['observe'],
});
const adapter = (...agents: SourceAgent[]): Adapter => ({ name: 'omp', available: () => true, poll: () => agents });

test('HTTP local busca por título e projeto em sete dias, pagina, reabre após reinício e recusa escrita e extensão', async t => {
  const { root, dir } = temp(t);
  const sources = { claudeDir: join(root, 'cc'), ompDir: join(root, 'omp'), codexDir: join(root, 'cx'), geminiDir: join(root, 'ag') };
  const cc = join(sources.claudeDir, 'p', 'sessao.jsonl');
  const timestamp = new Date(now - 86_400_000).toISOString();
  const user = { timestamp, type: 'user', cwd: '/diretorio-privado/Loja', message: { content: 'Revisão Bearer abcdefghijklmnopqrstuvwxyz012345' } };
  write(cc, lines(user, { timestamp, type: 'assistant', message: { content: [{ type: 'text', text: 'OK' }] } }), now - 86_400_000);
  write(join(sources.claudeDir, 'p', 'antiga.jsonl'), lines(user), now - 8 * 86_400_000);
  write(join(sources.ompDir, 'p', 'conversa.jsonl'), lines({ timestamp, type: 'message', message: { role: 'user', content: 'Comprar' } }));
  write(join(sources.codexDir, '2026','12','25','x.jsonl'), lines({ timestamp, type: 'event_msg', payload: { type: 'task_complete' } }));
  write(join(sources.geminiDir,'antigravity-ide','brain','12345678-0123-4abc-9876-123456789abc','.system_generated','logs','transcript.jsonl'),
    lines({ type: 'USER_INPUT', created_at: now, content: 'Abrir' }));
  const raw = readFileSync(cc);
  const { registry, history } = start(dir, [], sources);
  const commands = createCommands(registry);
  const origin = 'chrome-extension://' + 'a'.repeat(32);
  const server = createHub({ store: openStore(dir), registry, commands, history, version: 'test', now: () => now, trustedOrigins: [origin] });
  server.listen(0,'127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); server.closeAllConnections(); commands.close(); });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const call = (path: string, init?: RequestInit) => fetch('http://127.0.0.1:' + addr.port + '/api/' + path, init);
  const read = async (path: string): Promise<any> => (await call(path)).json();
  assert.ok((await read('health')).features.includes('history'));
  assert.equal((await call('history', { method: 'POST' })).status, 405);
  assert.equal((await call('stats', { headers: { origin } })).status, 403);
  assert.equal((await call('timeline', { headers: { origin } })).status, 403);
  assert.equal((await call('history?limit=0')).status, 400);
  assert.equal((await call('history/naoexiste')).status, 404);
  const page = await read('history?limit=2');
  assert.equal(page.total, 4);
  assert.equal(page.more, true);
  assert.equal((await read('history?offset=2')).sessions.length, 2);
  assert.equal((await read('history?account=ide&provider=antigravity')).total, 1);
  const { sessions } = await read('history?q=revisao&provider=claude-code');
  assert.equal(sessions.length, 1);
  assert.equal((await read('history?q=loja')).sessions[0].id, sessions[0].id);
  const url = 'history/' + sessions[0].id;
  const events = await read(url + '?limit=1');
  assert.ok(events.readOnly && events.more);
  assert.equal((await start(dir, [], sources).get('/' + url + '?after=1&revision=' + events.revision)).events[0].text, 'OK');
  assert.doesNotMatch(JSON.stringify([events, sessions]), /abcdefghi|diretorio-privado|sessao\.jsonl/);
  assert.deepEqual(readFileSync(cc), raw);
  assert.equal(registry.list().agents.length, 0);
  write(cc, lines(user));
  assert.equal((await call(url + '?after=1&revision=' + events.revision)).status, 409);
});

test('esperas simultâneas, fim do dia local, suspensão, reinício, sem gravar falas nem pedidos', async t => {
  const { dir } = temp(t);
  const midnight = Date.parse('2026-12-26T03:00:00Z');
  const agents = [agent('a1', midnight-5000), agent('a2', midnight-5000)];
  const adapters = [adapter(...agents)];
  const h = start(dir, adapters, {}, 'America/Sao_Paulo');
  h.poll(midnight-5000);
  h.poll(midnight+6000);
  const before = (await h.get('/stats?day=2026-12-25')).stats;
  assert.equal(before.totals.ms.waiting, 10000);
  assert.equal(before.totals.waitWallMs, 5000);
  h.history.close();
  const reopened = start(dir, adapters, {}, 'America/Sao_Paulo');
  reopened.poll(midnight+8000);
  reopened.poll(midnight+10000);
  reopened.poll(now);
  const result = (await reopened.get('/stats')).stats;
  assert.equal(result.totals.waitWallMs, 8000);
  assert.equal(result.rooms[0].ms.waiting, 16000);
  assert.equal(result.accounts[0].ms.waiting, 16000);
  assert.equal(result.totals.sessions, 2);
  assert.equal(result.waits.length, 2);
  assert.equal(result.hours.reduce((sum: number, hour: any) => sum + hour.ms.waiting, 0), 16000);
  assert.deepEqual((await reopened.get('/stats/days')).days, [today, '2026-12-25']);
  reopened.history.close();
  for (const file of ['stats/'+today+'.json','timeline/'+today+'.jsonl']) {
    assert.doesNotMatch(readFileSync(join(dir,file),'utf8'), /privad|pergunta|sessionId|prompt-/);
  }
});

test('o resumo conta apenas acréscimos do OMP, sem duplicar no reinício', async t => {
  const { dir, root } = temp(t);
  const source = join(root, 'omp');
  const file = join(source, 'proj', 'f.jsonl');
  const msg = (role: string, at: number) => ({ type:'message', timestamp: new Date(at).toISOString(),
    message: { role, content:'conteúdo', usage: { input: 10, cacheRead: 3, output: 2, cost: { total: 0.01 } } } });
  write(file, lines(msg('assistant', now - 10_000)));
  const open = () => start(dir, [ompAdapter({ dir: source, recentMs: 60000, max: 5 })]);
  const h = open();
  h.poll(now);
  appendFileSync(file, lines(msg('user',now+100),msg('assistant',now+1300)));
  utimesSync(file, now/1000+2, now/1000+2);
  h.poll(now+2000);
  h.poll(now+4000);
  h.history.close();
  const next = open();
  next.poll(now+6000);
  const counts = (await next.get('/stats')).stats.totals.counts;
  assert.equal(counts.prompts, 1);
  assert.equal(counts.tokensIn, 13);
  assert.equal(counts.tokensOut, 2);
  assert.equal(counts.costUSD, 0.01);
  next.history.close();
});

test('replay pagina mudanças sem repetir quadro, inclusive quando um agente sai', async t => {
  const { dir } = temp(t);
  const a = agent('a', now);
  const h = start(dir,[adapter(a)]);
  h.poll(now);
  h.poll(now+2000);
  a.status = 'working';
  h.poll(now+4000);
  a.status = 'idle';
  h.poll(now+6000);
  h.history.close();
  const first = await h.get('/timeline?limit=1');
  assert.equal(first.frames.length, 1);
  assert.ok(first.more);
  assert.equal(first.frames[0].agents[0].status, 'waiting_user');
  const page = await h.get('/timeline?after=' + first.next);
  assert.equal(page.frames[0].agents[0].status, 'working');
  assert.equal(page.frames[1].agents[0].activityKind, undefined);
  assert.equal(page.frames[2].end, true);
  assert.deepEqual(page.frames[2].agents, []);
  assert.equal(page.more, false);
});

test('dias da 2.4.7 em leitura, sem misturar um dia sobreposto nem expor comandos ou contas', async t => {
  const { dir, old } = temp(t);
  const id = '/pasta-privada/Loja', account = 'pessoa@example.invalid';
  const stats = JSON.stringify({ version:1, day:today, updatedAt:now, hours:[{ t:now, ms:{ working:9000 }, counts:{ tokensIn:42 },
    accounts:[[account,{ms:{ working:9000 }}]], rooms:[[id,{ms:{working:9000}}]], agents:[['m:privado',id,account]] }],
    rooms:[[id,'Loja']], accounts:[[account,{name:account}]], waits:[{agentId:'privado',agentName:'privado',account,roomId:id,reason:'privado',start:now-8000,end:now}] });
  const film = lines({ t:'k', at:now, v:1, rooms:[{id,path:id,name:'Loja'}], agents:[{id:'privado',roomId:id,status:'waiting',name:'privado',shells:[{label:'privado'}]}] },
    { t:'d',at:now+1000,agents:[['privado',{status:'working',activity:{kind:'run',text:'privado'}}]] }, { t:'d',at:now+2000,agents:[['privado',null]] });
  const file = join(old,'stats',today+'.json'), log = join(old,'timeline',today+'.jsonl');
  write(file,stats); write(log,film);
  const h = start(dir,[adapter(agent('a',now))]);
  const oldDay = await h.get('/stats');
  assert.equal(oldDay.source, 'legacy');
  assert.equal(oldDay.stats.totals.counts.tokensIn,42);
  const replay = await h.get('/timeline');
  assert.equal(replay.frames[0].agents[0].projectName,'Loja');
  assert.equal(replay.frames[0].agents[0].status,'waiting_user');
  assert.equal(replay.frames[1].agents[0].status,'working');
  assert.equal(replay.frames[1].agents[0].activityKind, 'shell');
  assert.equal(replay.frames[1].agents[0].projectName, 'Loja');
  assert.deepEqual(replay.frames[2].agents,[]);
  assert.doesNotMatch(JSON.stringify([oldDay, replay]), /privad|pessoa|example\.invalid/);
  h.poll(now);
  assert.equal((await h.get('/stats')).stats.totals.counts.tokensIn, 0);
  assert.deepEqual((await h.get('/timeline/days')).legacyDays,[today]);
  assert.deepEqual((await h.get('/stats?source=legacy')).stats,oldDay.stats);
  assert.deepEqual((await h.get('/timeline?source=legacy')).frames,replay.frames);
  h.history.close();
  assert.equal(readFileSync(file,'utf8'),stats);
  assert.equal(readFileSync(log,'utf8'),film);
});

test('retenção só na 3.x, datas válidas, arquivo danificado é preservado', async t => {
  const { dir, old } = temp(t);
  const files = ['timeline/2026-12-19.jsonl','stats/2026-11-25.json'];
  for (const path of files) for (const base of [dir,old]) write(join(base,path),'antigo');
  const broken = join(dir,'stats',today+'.json');
  write(broken, '{');
  const h = start(dir,[adapter(agent('a',now))]);
  h.poll(now); h.poll(now+2000); h.history.close();
  for (const path of files) {
    assert.equal(existsSync(join(dir,path)), false);
    assert.equal(existsSync(join(old,path)), true);
  }
  assert.equal(readFileSync(broken,'utf8'),'{');
  await assert.rejects(h.get('/stats'),{status:409});
  for (const day of ['2026-02-29','2026-12-19','2026-12-27','..%2F..']) await assert.rejects(h.get('/timeline?day='+day),{status:400});
});

test('não segue a pasta de estatísticas apontada para outro perfil', { skip:process.platform === 'win32' }, async t => {
  const { dir, root } = temp(t);
  const other = join(root,'other');
  const path = join(other,'2020-01-01.json');
  write(path,'intacto');
  const h = start(dir,[adapter(agent('a',now))]);
  symlinkSync(other,join(dir,'stats'),'dir');
  h.poll(now); h.history.close();
  assert.equal(readFileSync(path,'utf8'),'intacto');
  assert.equal(existsSync(join(other,today+'.json')),false);
});

test('Claude conta uma edição confirmada uma vez e não repete o consumo de uma resposta em blocos', async t => {
  const { dir, root } = temp(t);
  const source = join(root, 'claude');
  const file = join(source, 'proj', 'session.jsonl');
  write(file, lines({ type:'user', timestamp:new Date(now).toISOString(), message:{content:'editar'} }));
  const h = start(dir, [claudeCodeAdapter({ dir: source, recentMs: 60000, max: 5 })]);
  h.poll(now);
  const timestamp = new Date(now+500).toISOString();
  const usage = { input_tokens: 12, cache_read_input_tokens: 3, output_tokens: 6 };
  appendFileSync(file, lines(
    { type:'assistant', timestamp, message:{ id:'a', usage, content:[{type:'text',text:'um instante'}] } },
    { type:'assistant', timestamp, message:{ id:'a', usage, content:[{type:'tool_use',name:'Write',id:'op',input:{file_path:'a.txt'}}] } },
    { type:'user', timestamp, message:{ content:[{type:'tool_result',tool_use_id:'op',content:'ok'}] } },
  ));
  utimesSync(file, now/1000+1, now/1000+1);
  h.poll(now+2000);
  const counts = (await h.get('/stats')).stats.totals.counts;
  assert.equal(counts.toolCalls, 1);
  assert.equal(counts.tokensIn, 15);
  assert.equal(counts.tokensOut, 6);
  h.history.close();
});
