/** Adaptadores de sessão, só com arquivos de exemplo criados aqui. Nenhuma sessão real é lida. */
import assert from 'node:assert/strict';
import fs, { appendFileSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { claudeCodeAdapter } from '../src/agents/claude-code.ts';
import { codexAdapter } from '../src/agents/codex.ts';
import { projectOf, shortPath } from '../src/agents/project.ts';
import type { NewEvent } from '../src/agents/types.ts';
import { tempDir } from './helpers.ts';

const root = tempDir();
after(() => rmSync(root, { recursive: true, force: true }));

const HOUR = 3_600_000;
const iso = (ms: number): string => new Date(ms).toISOString();
const lines = (records: unknown[]): string => records.map((r) => `${JSON.stringify(r)}\n`).join('');
/** Coleta o que o adaptador emite numa consulta. */
function collect(): { events: NewEvent[]; emit: (id: string, event: NewEvent) => void } {
  const events: NewEvent[] = [];
  return { events, emit: (_id, event) => events.push(event) };
}

test('projeto: mesmo id para a mesma pasta, sem revelar o caminho', () => {
  const a = projectOf('/home/x/loja');
  assert.deepEqual(a, projectOf('/home/x/loja/'));
  assert.deepEqual(a, projectOf('/home//x/./loja/.'));
  assert.deepEqual(projectOf('C:\\Users\\x\\loja'), projectOf('C:/Users/x/loja/'));
  assert.match(a?.projectId ?? '', /^p_[0-9a-f]{12}$/);
  assert.equal(a?.projectName, 'loja');
  assert.equal(projectOf('C:\\Users\\exemplo\\loja')?.projectName, 'loja');
  assert.notEqual(a?.projectId, projectOf('/home/y/loja')?.projectId);
  assert.equal(projectOf(undefined), undefined);
  assert.equal(projectOf(''), undefined);
  assert.equal(shortPath('/home/x/loja/src/a.ts', '/home/x/loja'), 'src/a.ts');
  assert.equal(shortPath('/etc/hosts', '/home/x/loja'), '/etc/hosts');
  assert.equal(shortPath('/home/x/lojas/a.ts', '/home/x/loja'), '/home/x/lojas/a.ts');
  // A barra invertida só separa pastas no Windows; no Linux ela pode fazer parte do nome de um arquivo fora da pasta.
  assert.equal(shortPath('C:\\x\\loja\\src\\a.ts', 'C:\\x\\loja'), process.platform === 'win32' ? 'src\\a.ts' : 'C:\\x\\loja\\src\\a.ts');
  assert.equal(projectOf('/home/x/OpenBot/Agents/agent-0a1b2c3d-1111-2222-3333-444455556666')?.projectName, 'agente 0a1b');
});

test('Claude Code: estados e linha do tempo a partir do arquivo da sessão', () => {
  const dir = join(root, 'claude');
  const project = join(dir, '-home-x-loja');
  mkdirSync(project, { recursive: true });
  const session = '0a1b2c3d-1111-2222-3333-444455556666';
  const file = join(project, `${session}.jsonl`);
  const t0 = Date.now();
  const base = { isSidechain: false, cwd: '/home/x/loja', sessionId: session };
  const user = (at: number, content: unknown, extra: object = {}): object => ({ parentUuid: null, ...base, type: 'user', timestamp: iso(at), message: { role: 'user', content }, ...extra });
  const assistant = (at: number, content: unknown[], stop: string): object => ({ parentUuid: 'p', ...base, type: 'assistant', timestamp: iso(at), message: { role: 'assistant', content, stop_reason: stop } });

  writeFileSync(file, lines([
    { type: 'api-request', timestamp: iso(t0), blob: 'x'.repeat(5000), message: { role: 'user', content: 'bastidor não entra' } },
    { type: 'ai-title', aiTitle: 'Arrumar o carrinho' },
    user(t0, '<openbot_saved_memories>\nnada aqui é do usuário\n</openbot_saved_memories>\n<system-reminder>lembrete</system-reminder>'),
    user(t0, '<openbot_agent_context>\ncontexto colado\n</openbot_agent_context>\nArrume o bug do carrinho'),
    user(t0, '<command-name>/clear</command-name>'),
    user(t0, 'texto interno', { isMeta: true }),
    user(t0, 'fala de subagente', { isSidechain: true }),
    assistant(t0 + 1, [
      { type: 'thinking', thinking: 'raciocínio não entra' },
      { type: 'text', text: 'Vou rodar os testes.' },
      { type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test', description: 'Rodar os testes' } },
    ], 'tool_use'),
  ]));
  // Subagente e sessão antiga não viram personagem.
  mkdirSync(join(project, session, 'subagents'), { recursive: true });
  writeFileSync(join(project, session, 'subagents', 'agent-1.jsonl'), lines([user(t0, 'subagente')]));
  const old = join(project, 'ffffffff-0000-0000-0000-000000000000.jsonl');
  writeFileSync(old, lines([user(t0 - 48 * HOUR, 'sessão antiga')]));
  utimesSync(old, new Date(t0 - 48 * HOUR), new Date(t0 - 48 * HOUR));

  const adapter = claudeCodeAdapter({ dir, recentMs: 6 * HOUR, max: 10 });
  assert.equal(adapter.available(), true);
  let seen = collect();
  let agents = adapter.poll(t0 + 2, seen.emit);
  assert.equal(agents.length, 1);
  const agent = agents[0];
  assert.equal(agent?.id, 'cc_0a1b2c3d111122223333');
  assert.equal(agent?.name, 'Arrumar o carrinho');
  assert.equal(agent?.projectName, 'loja');
  assert.equal(agent?.projectId, projectOf('/home/x/loja')?.projectId);
  assert.deepEqual(agent?.capabilities, ['observe']);
  assert.equal(agent?.status, 'shell');
  assert.equal(agent?.activity, 'No terminal: Rodar os testes');
  assert.deepEqual(seen.events.map((e) => [e.kind, e.text]), [
    ['message.user', 'Arrume o bug do carrinho'],
    ['message.agent', 'Vou rodar os testes.'],
    ['terminal', '$ npm test'],
  ]);

  // Só o que foi acrescentado é lido; linha pela metade espera o resto.
  appendFileSync(file, lines([
    user(t0 + 3, [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'falhou: 2 testes' }]),
    assistant(t0 + 4, [{ type: 'tool_use', id: 't2', name: 'Edit', input: { file_path: '/home/x/loja/src/cart.ts' } }], 'tool_use'),
  ]));
  const half = JSON.stringify(user(t0 + 5, [{ type: 'tool_result', tool_use_id: 't2', content: 'ok' }]));
  appendFileSync(file, half.slice(0, 40));
  seen = collect();
  agents = adapter.poll(t0 + 6, seen.emit);
  assert.equal(agents[0]?.status, 'working');
  assert.equal(agents[0]?.activity, 'Editando cart.ts');
  assert.deepEqual(seen.events.map((e) => e.kind), ['tool.result', 'tool.call']);
  assert.deepEqual(seen.events[0]?.tool, { name: 'Terminal', ok: false, durationMs: 2 });
  assert.equal(seen.events[0]?.text, 'falhou: 2 testes');
  assert.equal(seen.events[1]?.tool?.summary, 'src/cart.ts');

  appendFileSync(file, `${half.slice(40)}\n${lines([
    assistant(t0 + 7, [{ type: 'tool_use', id: 't3', name: 'AskUserQuestion', input: { questions: [{ question: 'Posso publicar agora?' }] } }], 'tool_use'),
  ])}`);
  seen = collect();
  agents = adapter.poll(t0 + 8, seen.emit);
  assert.equal(agents[0]?.status, 'waiting_user');
  assert.equal(agents[0]?.waitingFor, 'Posso publicar agora?');
  assert.deepEqual(seen.events.map((e) => e.kind), ['file.change', 'tool.call']);
  assert.equal(seen.events[0]?.file?.path, 'src/cart.ts');

  appendFileSync(file, lines([
    user(t0 + 9, [{ type: 'tool_result', tool_use_id: 't3', content: 'sim' }]),
    assistant(t0 + 10, [{ type: 'text', text: 'Publicado.' }], 'end_turn'),
    { type: 'custom-title', customTitle: 'Carrinho' },
  ]));
  seen = collect();
  agents = adapter.poll(t0 + 11, seen.emit);
  assert.equal(agents[0]?.status, 'done');
  assert.equal(agents[0]?.name, 'Carrinho');
  assert.equal(agents[0]?.waitingFor, undefined);
  assert.equal(adapter.poll(t0 + 6 * 60_000, collect().emit)[0]?.status, 'idle');

  // Interrupção feita por você no terminal encerra o turno.
  appendFileSync(file, lines([user(t0 + 12, 'continue'), user(t0 + 13, [{ type: 'text', text: '[Request interrupted by user]' }])]));
  seen = collect();
  agents = adapter.poll(t0 + 14, seen.emit);
  assert.deepEqual(seen.events.map((e) => e.kind), ['message.user', 'status']);
  assert.notEqual(agents[0]?.status, 'working');

  // O adaptador só lê: a pasta continua com os mesmos arquivos.
  assert.deepEqual(readdirSync(project).sort(), [session, `${session}.jsonl`, 'ffffffff-0000-0000-0000-000000000000.jsonl'].sort());
});

test('Claude Code e Codex: uma pasta na abertura de sessões longas identifica a mesma sala', () => {
  const now = Date.now();
  const cwd = '/home/exemplo/estúdio';
  const claude = join(root, 'claude-longo');
  const codex = join(root, 'codex-longo');
  mkdirSync(join(claude, 'pasta'), { recursive: true });
  mkdirSync(join(codex, '2026', '12', '26'), { recursive: true });
  const padding = { type: 'outro', data: 'x'.repeat(1_100_000) };
  writeFileSync(join(claude, 'pasta', 'sessao.jsonl'), lines([
    { type: 'system', cwd, timestamp: iso(now) }, padding,
    { type: 'user', timestamp: iso(now), message: { content: 'Oi' } },
  ]));
  writeFileSync(join(codex, '2026', '12', '26', 'rollout-sessao.jsonl'), lines([
    { type: 'session_meta', payload: { cwd } }, padding,
    { type: 'event_msg', timestamp: iso(now), payload: { type: 'task_started' } },
  ]));
  const options = { recentMs: HOUR, max: 12 };
  const first = claudeCodeAdapter({ ...options, dir: claude }).poll(now, collect().emit)[0];
  const second = codexAdapter({ ...options, dir: codex }).poll(now, collect().emit)[0];
  assert.equal(first?.projectName, 'estúdio');
  assert.equal(second?.projectName, 'estúdio');
  assert.equal(first?.projectId, projectOf(cwd)?.projectId);
  assert.equal(second?.projectId, first?.projectId);
});

test('Claude Code: trabalho aberto sem sinal de vida há muito tempo conta como parado', () => {
  const dir = join(root, 'claude-parado');
  const project = join(dir, '-home-x-site');
  mkdirSync(project, { recursive: true });
  const file = join(project, 'aaaaaaaa-1111-2222-3333-444455556666.jsonl');
  const t0 = Date.now();
  writeFileSync(file, lines([{ parentUuid: null, isSidechain: false, cwd: '/home/x/site', type: 'user', timestamp: iso(t0 - HOUR), message: { role: 'user', content: 'Comece' } }]));
  utimesSync(file, new Date(t0 - HOUR), new Date(t0 - HOUR));
  const adapter = claudeCodeAdapter({ dir, recentMs: 6 * HOUR, max: 10 });
  const agents = adapter.poll(t0, collect().emit);
  assert.equal(agents[0]?.status, 'idle');
  assert.equal(agents[0]?.name, 'Claude · site');
  assert.equal(claudeCodeAdapter({ dir: join(root, 'nao-existe'), recentMs: HOUR, max: 5 }).available(), false);
});

test('Codex: estados e linha do tempo a partir do arquivo da sessão', () => {
  const dir = join(root, 'codex');
  const day = join(dir, '2026', '12', '25');
  mkdirSync(day, { recursive: true });
  const uuid = '019b0000-aaaa-7bbb-8ccc-ddddeeeeffff';
  const file = join(day, `rollout-2026-12-25T10-00-00-${uuid}.jsonl`);
  const t0 = Date.now();
  const event = (at: number, payload: object): object => ({ timestamp: iso(at), ordinal: 1, type: 'event_msg', payload });
  const item = (at: number, body: object): object => event(at, { type: 'item_completed', item: body });
  writeFileSync(file, lines([
    { timestamp: iso(t0), ordinal: 0, type: 'session_meta', payload: { id: uuid, cwd: '/home/x/loja' } },
    event(t0, { type: 'task_started' }),
    item(t0 + 1, { type: 'UserMessage', content: [{ type: 'text', text: '<environment_context>\n<cwd>/home/x/loja</cwd>\n</environment_context>' }] }),
    item(t0 + 1, { type: 'UserMessage', content: [{ type: 'text', text: '<openbot_saved_memories>\nmemórias\n</openbot_saved_memories>\n\nPublique a loja' }] }),
    { timestamp: iso(t0 + 1), ordinal: 2, type: 'response_item', payload: { type: 'message', content: [{ type: 'text', text: 'cópia para o modelo não entra' }] } },
    item(t0 + 2, { type: 'Reasoning', content: [{ type: 'text', text: 'raciocínio não entra' }] }),
    item(t0 + 3, { type: 'CommandExecution', command: ['bash', '-lc', 'npm run build'], cwd: '/home/x/loja', status: 'completed', exit_code: 0, duration: { secs: 2, nanos: 500_000_000 } }),
  ]));
  const before = readFileSync(file, 'utf8');
  const adapter = codexAdapter({ dir, recentMs: 6 * HOUR, max: 10 });
  let seen = collect();
  let agents = adapter.poll(t0 + 4, seen.emit);
  assert.equal(agents.length, 1);
  assert.equal(agents[0]?.id, 'cx_019b0000aaaa7bbb8ccc');
  assert.equal(agents[0]?.name, 'Codex · loja');
  // Mesma pasta de trabalho = mesmo projeto, seja qual for o provedor.
  assert.equal(agents[0]?.projectId, projectOf('/home/x/loja')?.projectId);
  assert.equal(agents[0]?.status, 'working');
  assert.equal(agents[0]?.activity, 'Rodando comandos no terminal');
  assert.deepEqual(agents[0]?.capabilities, ['observe']);
  assert.deepEqual(seen.events.map((e) => e.kind), ['message.user', 'terminal']);
  assert.equal(seen.events[0]?.text, 'Publique a loja');
  assert.equal(seen.events[1]?.text, '$ bash -lc npm run build');
  assert.deepEqual(seen.events[1]?.tool, { name: 'Terminal', ok: true, durationMs: 2500 });

  appendFileSync(file, lines([
    item(t0 + 5, { type: 'FileChange', changes: { '/home/x/loja/index.html': {}, '/home/x/loja/css/site.css': {} } }),
    item(t0 + 6, { type: 'Extension', query: 'como publicar site estático' }),
    event(t0 + 7, { type: 'exec_approval_request', call_id: 'c1' }),
  ]));
  seen = collect();
  agents = adapter.poll(t0 + 8, seen.emit);
  assert.deepEqual(seen.events.map((e) => e.kind), ['file.change', 'file.change', 'tool.call', 'approval.requested']);
  assert.deepEqual(seen.events.slice(0, 2).map((e) => e.file?.path), ['index.html', 'css/site.css']);
  assert.equal(agents[0]?.status, 'waiting_user');

  appendFileSync(file, lines([
    item(t0 + 9, { type: 'AgentMessage', phase: 'final_answer', content: [{ type: 'Text', text: 'Loja publicada.' }] }),
    event(t0 + 10, { type: 'task_complete', last_agent_message: 'Loja publicada.' }),
  ]));
  seen = collect();
  agents = adapter.poll(t0 + 11, seen.emit);
  assert.deepEqual(seen.events.map((e) => [e.kind, e.text]), [['message.agent', 'Loja publicada.']]);
  assert.equal(agents[0]?.status, 'done');
  assert.equal(adapter.poll(t0 + 6 * 60_000, collect().emit)[0]?.status, 'idle');

  appendFileSync(file, lines([event(t0 + 12, { type: 'task_started' }), event(t0 + 13, { type: 'task_complete', error: { message: 'limite de uso atingido' } })]));
  seen = collect();
  adapter.poll(t0 + 14, seen.emit);
  assert.deepEqual(seen.events.map((e) => [e.kind, e.text]), [['error', 'limite de uso atingido']]);
  assert.ok(readFileSync(file, 'utf8').startsWith(before));
});

test('Codex: aprovação sem início visível e turno cancelado em JSON com espaços', () => {
  const dir = join(root, 'codex-cancelamento');
  const day = join(dir, '2026', '12', '26');
  mkdirSync(day, { recursive: true });
  const file = join(day, 'rollout-2026-12-26T10-00-00-019b0000-aaaa-7bbb-8ccc-ddddeeeeffff.jsonl');
  const now = Date.now();
  const line = (type: string) => JSON.stringify({ payload: { type }, timestamp: iso(now), type: 'event_msg' }).replaceAll('":', '": ') + '\n';
  writeFileSync(file, line('exec_approval_request'));
  const adapter = codexAdapter({ dir, recentMs: 6 * HOUR, max: 12 });
  assert.equal(adapter.poll(now, collect().emit)[0]?.status, 'waiting_user');
  appendFileSync(file, line('turn_aborted'));
  assert.equal(adapter.poll(now + 1, collect().emit)[0]?.status, 'idle');
});

test('falha de leitura deixa a sessão conhecida offline até voltar a ler', (t) => {
  const dir = join(root, 'leitura');
  const folder = join(dir, 'exemplo');
  mkdirSync(folder, { recursive: true });
  const file = join(folder, 'sessao.jsonl');
  const now = Date.now();
  writeFileSync(file, lines([{ type: 'user', timestamp: iso(now), message: { content: 'Oi' } }]));
  const adapter = claudeCodeAdapter({ dir, recentMs: HOUR, max: 12 });
  assert.equal(adapter.poll(now, collect().emit)[0]?.status, 'working');
  appendFileSync(file, lines([{ type: 'system', subtype: 'turn_duration', timestamp: iso(now + 1) }]));
  const read = t.mock.method(fs, 'readSync', () => { throw new Error('Falha simulada'); });
  try {
    syncBuiltinESMExports();
    assert.equal(adapter.poll(now + 2, collect().emit)[0]?.status, 'offline');
  } finally {
    read.mock.restore();
    syncBuiltinESMExports();
  }
  assert.equal(adapter.poll(now + 3, collect().emit)[0]?.status, 'done');
});

test('Claude Code: só confirma a edição que deu certo, mesmo com respostas fora de ordem', () => {
  const dir = join(root, 'edicoes');
  mkdirSync(join(dir, 'loja'), { recursive: true });
  const file = join(dir, 'loja', '00000000-aaaa-bbbb-cccc-ddddeeeeffff.jsonl');
  const now = Date.now();
  const base = { cwd: '/loja', timestamp: iso(now) };
  writeFileSync(file, lines([
    { ...base, type: 'assistant', message: { content: [
      { type: 'tool_use', id: '1', name: 'Write', input: { file_path: '/loja/negado.txt' } },
      { type: 'tool_use', id: '2', name: 'Edit', input: { file_path: '/loja/ok.txt' } },
      { type: 'tool_use', id: '3', name: 'MultiEdit', input: { file_path: '/loja/pendente.txt' } },
    ] } },
    { ...base, type: 'user', message: { content: [
      { type: 'tool_result', tool_use_id: '2', content: 'ok' },
      { type: 'tool_result', tool_use_id: '1', is_error: true, content: 'Sem permissão' },
    ] } },
  ]));
  const seen = collect();
  claudeCodeAdapter({ dir, recentMs: HOUR, max: 10 }).poll(now, seen.emit);
  assert.deepEqual(seen.events.filter(e => e.kind === 'file.change').map(e => e.file?.path), ['ok.txt']);
  assert.equal(seen.events.at(-1)?.tool?.ok, false);
  assert.match(seen.events.at(-1)?.text ?? '', /negado.txt.*Sem permissão/s);
});
