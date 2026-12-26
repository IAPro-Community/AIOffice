/**
 * Falar com agentes reais: o programa do provedor é sempre de mentira aqui.
 * Nenhuma sessão real é lida e nenhum Claude Code é aberto.
 */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { renameSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { after, test } from 'node:test';
import type { AgentApproval, AgentSnapshot, Command, Receipt, TimelineEvent } from '@aioffice3/protocol';
import { claudeAgentId, claudeCodeAdapter } from '../src/agents/claude-code.ts';
import { codexAdapter, codexAgentId } from '../src/agents/codex.ts';
import type { Adapter, SourceAgent, TalkLink } from '../src/agents/types.ts';
import { createCommands } from '../src/commands.ts';
import { QUEUE_MS, createDelivery, type Delivery, type Located } from '../src/deliver.ts';
import { HttpError } from '../src/http.ts';
import { createLive } from '../src/live.ts';
import { createRegistry } from '../src/registry.ts';
import { askView, claudeTalker, codexArgs, codexInput, codexTalker, findClaude, findCodex, talkArgs, talkEnv, talkInput, type TalkAsk, type TalkChild, type TalkEvents, type TalkOutcome, type TalkRequest, type Talker } from '../src/talk.ts';
import { startHub, tempDir } from './helpers.ts';

const root = tempDir();
after(() => rmSync(root, { recursive: true, force: true }));

const ORIGIN = '0a1b2c3d-1111-2222-3333-444455556666';
const COPY = '9f8e7d6c-aaaa-bbbb-cccc-ddddeeeeffff';
const OTHER = '11112222-3333-4444-5555-666677778888';
const tick = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const lines = (records: unknown[]): string => records.map((r) => `${JSON.stringify(r)}\n`).join('');

/** Processo de mentira: guarda o que recebeu e deixa o teste falar por ele. */
interface FakeChild extends TalkChild {
  bin: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  input: string;
  /** A entrada foi fechada. */
  ended: boolean;
  signals: string[];
  out(record: unknown): void;
  err(text: string): void;
  close(code: number | null): void;
}
function fakeSpawn(): { children: FakeChild[]; spawn: (bin: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }) => TalkChild } {
  const children: FakeChild[] = [];
  return {
    children,
    spawn(bin, args, options) {
      const on: Record<string, ((value: never) => void)[]> = {};
      const listen = (name: string) => (_event: string, listener: (value: never) => void): void => void (on[name] ??= []).push(listener);
      const fire = (name: string, value: unknown): void => (on[name] ?? []).forEach((l) => l(value as never));
      const child: FakeChild = {
        bin, args, cwd: options.cwd, env: options.env, input: '', ended: false, signals: [],
        stdin: { write: (text) => void (child.input += text), end: (text) => { child.input += text ?? ''; child.ended = true; }, on: listen('stdin') },
        stdout: { on: listen('stdout') },
        stderr: { on: listen('stderr') },
        on: ((event: string, listener: (value: never) => void) => void (on[event] ??= []).push(listener)) as TalkChild['on'],
        kill: (signal) => (child.signals.push(signal ?? 'SIGTERM'), true),
        out: (record) => fire('stdout', `${JSON.stringify(record)}\n`),
        err: (text) => fire('stderr', text),
        close: (code) => fire('close', code),
      };
      children.push(child);
      return child;
    },
  };
}
function watch(): { events: TalkEvents; started: string[]; outcomes: TalkOutcome[] } {
  const started: string[] = [];
  const outcomes: TalkOutcome[] = [];
  return { started, outcomes, events: { started: (id) => void started.push(id), finished: (o) => void outcomes.push(o) } };
}

test('linha de comando: sem terminal, sem conectores, nada aprovado sozinho, texto fora dos argumentos', () => {
  const talk = talkArgs({ sessionId: ORIGIN, cwd: '/x', copy: true, access: 'talk', text: 'segredo do pedido' });
  assert.deepEqual(talk.slice(0, 4), ['-p', '--resume', ORIGIN, '--fork-session']);
  for (const flag of ['--restricted', '--strict-mcp-config']) assert.ok(talk.includes(flag), flag);
  assert.equal(talk[talk.indexOf('--permission-mode') + 1], 'manual');
  assert.equal(talk[talk.indexOf('--permission-prompts') + 1], 'none');
  assert.ok(!talk.some((a) => a.includes('segredo do pedido')));
  assert.ok(!talk.some((a) => /bypass|dangerously|skip-permissions/i.test(a)));
  assert.ok(!talk.includes('--model'));

  const edit = talkArgs({ sessionId: COPY, cwd: '/x', copy: false, access: 'edit', text: 'x' }, 'sonnet');
  assert.ok(!edit.includes('--fork-session'));
  assert.equal(edit[edit.indexOf('--permission-mode') + 1], 'acceptEdits');
  assert.equal(edit[edit.indexOf('--model') + 1], 'sonnet');
  assert.ok(!edit.some((a) => /bypass|dangerously|skip-permissions/i.test(a)));
});

test('ambiente: o que é de outra sessão de agente não passa adiante', () => {
  const env = talkEnv({ PATH: '/bin', HOME: '/home/x', CLAUDECODE: '1', CLAUDE_CODE_ENTRYPOINT: 'sdk', CLAUDE_AGENT_SDK_VERSION: '1', CLAUDE_EFFORT: 'high', CLAUDE_PID: '9', OPENBOT_AGENT_PROCESS: '1', CLAUDE_CONFIG_DIR: '/home/x/.claude' });
  assert.deepEqual(env, { PATH: '/bin', HOME: '/home/x', CLAUDE_CONFIG_DIR: '/home/x/.claude' });
});

test('achar o programa: só arquivo executável, no PATH ou nos lugares de costume', () => {
  const home = join(root, 'home-achar');
  mkdirSync(join(home, '.local', 'bin'), { recursive: true });
  assert.equal(findClaude({ PATH: join(root, 'nada') }, home), undefined);
  writeFileSync(join(home, '.local', 'bin', 'claude'), '#!/bin/sh\n', { mode: 0o644 });
  // O Windows não tem a marca de executável: lá, todo arquivo que existe conta.
  if (process.platform !== 'win32') assert.equal(findClaude({ PATH: '' }, home), undefined);
  writeFileSync(join(home, 'claude'), '#!/bin/sh\n', { mode: 0o755 });
  assert.equal(findClaude({ PATH: home }, home), join(home, 'claude'));
});

test('um turno: texto pela entrada padrão, início, fim com ações negadas', () => {
  const fake = fakeSpawn();
  const talker = claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: { PATH: '/bin', CLAUDECODE: '1' } });
  assert.equal(talker.available(), true);
  const seen = watch();
  talker.start({ sessionId: ORIGIN, cwd: root, copy: true, access: 'talk', text: 'Qual é o próximo passo?' }, seen.events);
  const child = fake.children[0];
  assert.ok(child);
  assert.equal(child.bin, '/opt/claude');
  assert.equal(child.cwd, root);
  // A instrução vai inteira, seguida do lembrete do que este envio permite, num bloco que a linha do tempo oculta.
  assert.equal(child.input, talkInput({ sessionId: ORIGIN, cwd: root, copy: true, access: 'talk', text: 'Qual é o próximo passo?' }));
  assert.match(child.input, /^Qual é o próximo passo\?\n\n<system-reminder>\n[^<]*só conversa[^<]*\n<\/system-reminder>\n$/);
  assert.match(talkInput({ sessionId: COPY, cwd: root, copy: false, access: 'edit', text: 'x' }), /^x\n\n<system-reminder>\n[^<]*pode criar e editar arquivos dentro da pasta[^<]*não valem para este[^<]*\n<\/system-reminder>\n$/);
  assert.equal(child.env.CLAUDECODE, undefined);
  assert.ok(child.args.includes('--fork-session'));
  child.out({ type: 'system', subtype: 'init', session_id: COPY });
  child.out({ type: 'assistant', message: {} });
  assert.deepEqual(seen.started, [COPY]);
  child.out({ type: 'result', subtype: 'success', is_error: false, result: 'pronto', permission_denials: [{ tool_name: 'Write' }] });
  assert.deepEqual(seen.outcomes, []);
  child.close(0);
  child.close(0);
  assert.deepEqual(seen.outcomes, [{ ok: true, denied: 1 }]);
});

test('um turno: erro do provedor vira motivo sem segredo; sumiço da conversa é reconhecido', () => {
  const fake = fakeSpawn();
  const talker = claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: {} });
  let seen = watch();
  talker.start({ sessionId: ORIGIN, cwd: root, copy: false, access: 'talk', text: 'x' }, seen.events);
  fake.children[0]?.out({ type: 'result', subtype: 'error_during_execution', is_error: true, result: 'falhou com token=abc123segredo' });
  fake.children[0]?.close(1);
  assert.equal(seen.outcomes[0]?.ok, false);
  assert.match(seen.outcomes[0]?.reason ?? '', /respondeu com erro/);
  assert.ok(!seen.outcomes[0]?.reason?.includes('abc123segredo'));

  seen = watch();
  talker.start({ sessionId: COPY, cwd: root, copy: false, access: 'talk', text: 'x' }, seen.events);
  fake.children[1]?.err(`No conversation found with session ID: ${COPY}\n`);
  fake.children[1]?.close(1);
  assert.deepEqual(seen.outcomes, [{ ok: false, denied: 0, missing: true, reason: 'O Claude Code não achou mais esta conversa.' }]);

  seen = watch();
  talker.start({ sessionId: COPY, cwd: root, copy: false, access: 'talk', text: 'x' }, seen.events);
  fake.children[2]?.close(137);
  assert.match(seen.outcomes[0]?.reason ?? '', /encerrou sem responder \(código 137\)/);
});

test('um turno: interromper encerra o processo e conta como interrupção', () => {
  const fake = fakeSpawn();
  const talker = claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: {} });
  const seen = watch();
  const run = talker.start({ sessionId: COPY, cwd: root, copy: false, access: 'edit', text: 'x' }, seen.events);
  run.stop();
  run.stop();
  assert.deepEqual(fake.children[0]?.signals, ['SIGTERM']);
  fake.children[0]?.close(null);
  assert.deepEqual(seen.outcomes, [{ ok: false, denied: 0, stopped: true, reason: 'Você interrompeu.' }]);
});

test('um turno: sem programa, sessão estranha ou pasta que sumiu, nada é aberto', async () => {
  const fake = fakeSpawn();
  const none = claudeTalker({ spawn: fake.spawn, env: {} });
  assert.equal(none.available(), false);
  const talker = claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: {} });
  const seen = watch();
  none.start({ sessionId: ORIGIN, cwd: root, copy: true, access: 'talk', text: 'x' }, seen.events);
  talker.start({ sessionId: '../../etc/passwd', cwd: root, copy: true, access: 'talk', text: 'x' }, seen.events);
  talker.start({ sessionId: '--dangerously-skip-permissions', cwd: root, copy: true, access: 'talk', text: 'x' }, seen.events);
  talker.start({ sessionId: ORIGIN, cwd: join(root, 'nao-existe'), copy: true, access: 'talk', text: 'x' }, seen.events);
  talker.start({ sessionId: ORIGIN, cwd: 'relativa', copy: true, access: 'talk', text: 'x' }, seen.events);
  assert.equal(seen.outcomes.length, 0);
  await tick();
  assert.equal(fake.children.length, 0);
  assert.equal(seen.outcomes.length, 5);
  assert.ok(seen.outcomes.every((o) => !o.ok && o.reason));
});

/** Provedor de mentira para a fila: cada turno fica aberto até o teste encerrar. */
interface FakeRun {
  request: TalkRequest;
  events: TalkEvents;
  stopped: boolean;
}
interface FakeTalker {
  talker: Talker;
  runs: FakeRun[];
  on: boolean;
}
function fakeTalker(): FakeTalker {
  const runs: FakeRun[] = [];
  const state: FakeTalker = {
    runs,
    on: true,
    talker: {
      provider: 'claude-code',
      access: ['talk', 'edit', 'run'],
      available: () => state.on,
      start(request, events) {
        const run: FakeRun = { request, events, stopped: false };
        runs.push(run);
        return {
          stop() {
            if (run.stopped) return;
            run.stopped = true;
            events.finished({ ok: false, denied: 0, stopped: true, reason: 'Você interrompeu.' });
          },
        };
      },
    },
  };
  return state;
}
const snap = (id: string, status: AgentSnapshot['status'] = 'idle'): AgentSnapshot => ({
  id, key: { provider: 'claude-code', account: 'default', agent: 'main', session: id }, name: id, provider: 'claude-code', status, statusSince: 1,
  capabilities: ['observe', 'send_when_idle', 'queue_next_turn'], delivery: { via: 'copy', access: ['talk', 'edit'] }, appearanceSeed: 1, lastSeq: 0,
});
/** Bancada da fila: uma sessão de origem, e a cópia passa a existir quando o provedor a anuncia. */
function bench(file?: string): {
  delivery: Delivery; fake: FakeTalker; clock: { now: number }; agents: Map<string, AgentSnapshot>; where: Map<string, Located>;
  send(id: string, agentId: string, extra?: Partial<Command>): [string, string | undefined, string | undefined][];
} {
  const fake = fakeTalker();
  const clock = { now: 1_000_000 };
  const agents = new Map<string, AgentSnapshot>();
  const where = new Map<string, Located>();
  for (const session of [ORIGIN, COPY, OTHER]) {
    agents.set(claudeAgentId(session), snap(claudeAgentId(session)));
    where.set(claudeAgentId(session), { provider: 'claude-code', sessionId: session, cwd: root });
  }
  const delivery = createDelivery({
    talkers: [fake.talker], ...(file ? { file } : {}), now: () => clock.now,
    locate: (id) => where.get(id), agent: (id) => agents.get(id), agentId: (_p, session) => claudeAgentId(session),
  });
  return {
    delivery, fake, clock, agents, where,
    send(id, agentId, extra = {}) {
      const log: [string, string | undefined, string | undefined][] = [];
      const agent = agents.get(agentId) as AgentSnapshot;
      const taken = delivery.take({ id, type: 'instruction.send', agentId, text: `texto ${id}`, ...extra }, agent, clock.now, (state, _at, more) => void log.push([state, more?.continuedAs, more?.reason]));
      assert.equal(taken, true);
      return log;
    },
  };
}
const originId = claudeAgentId(ORIGIN);
const copyId = claudeAgentId(COPY);

test('entrega: a primeira instrução abre uma cópia; as seguintes continuam nela', () => {
  const b = bench();
  const first = b.send('a', originId);
  assert.equal(b.fake.runs.length, 1);
  assert.deepEqual(b.fake.runs[0]?.request, { sessionId: ORIGIN, cwd: root, copy: true, access: 'talk', text: 'texto a' });
  assert.deepEqual(first, []);
  assert.equal(b.delivery.originOf('claude-code', COPY), undefined);

  b.fake.runs[0]?.events.started(COPY);
  assert.equal(first[0]?.[0], 'delivered');
  assert.equal(first[0]?.[1], copyId);
  assert.match(first[0]?.[2] ?? '', /cópia desta conversa/);
  assert.equal(b.delivery.originOf('claude-code', COPY), ORIGIN);
  assert.equal(b.delivery.running('claude-code', COPY), true);
  assert.equal(b.delivery.running('claude-code', ORIGIN), false);

  b.fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  assert.deepEqual(first.map((s) => s[0]), ['delivered', 'applied']);
  assert.equal(first[1]?.[2], undefined);
  assert.equal(b.delivery.running('claude-code', COPY), false);

  // Pela origem ou pela própria cópia, o destino é a mesma conversa já aberta.
  const second = b.send('b', originId, { access: 'edit' });
  assert.deepEqual(b.fake.runs[1]?.request, { sessionId: COPY, cwd: root, copy: false, access: 'edit', text: 'texto b' });
  b.fake.runs[1]?.events.started(COPY);
  assert.deepEqual(second[0], ['delivered', copyId, second[0]?.[2]]);
  b.fake.runs[1]?.events.finished({ ok: true, denied: 2 });
  assert.match(second[1]?.[2] ?? '', /2 ações ficaram de fora.*criar e editar arquivos/);

  const third = b.send('c', copyId);
  assert.equal(b.fake.runs[2]?.request.sessionId, COPY);
  assert.equal(b.fake.runs[2]?.request.copy, false);
  b.fake.runs[2]?.events.started(COPY);
  // Falando direto com a cópia, o recibo não aponta para outro agente.
  assert.deepEqual(third[0], ['delivered', undefined, undefined]);
  b.fake.runs[2]?.events.finished({ ok: true, denied: 1 });
  assert.match(third[1]?.[2] ?? '', /1 ação ficou de fora.*conversar e ler/);
});

test('entrega: um turno por vez na mesma conversa, na ordem de chegada', () => {
  const b = bench();
  const first = b.send('a', originId);
  const second = b.send('b', originId);
  const third = b.send('c', originId);
  assert.equal(b.fake.runs.length, 1);
  assert.deepEqual(second, [['queued', undefined, undefined]]);
  assert.deepEqual(third, [['queued', undefined, undefined]]);
  b.fake.runs[0]?.events.started(COPY);
  b.fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  assert.equal(b.fake.runs.length, 2);
  assert.equal(b.fake.runs[1]?.request.text, 'texto b');
  assert.equal(b.fake.runs[1]?.request.sessionId, COPY);
  b.fake.runs[1]?.events.started(COPY);
  b.fake.runs[1]?.events.finished({ ok: false, denied: 0, reason: 'deu erro' });
  assert.deepEqual(second.map((s) => s[0]), ['queued', 'delivered', 'failed']);
  assert.equal(second[2]?.[2], 'deu erro');
  // Uma falha não derruba a fila nem reenvia nada sozinha.
  assert.equal(b.fake.runs.length, 3);
  assert.equal(b.fake.runs[2]?.request.text, 'texto c');
  assert.deepEqual(first.map((s) => s[0]), ['delivered', 'applied']);
});

test('entrega: espera o agente de origem parar antes de abrir a cópia', () => {
  const b = bench();
  b.agents.set(originId, snap(originId, 'working'));
  const log = b.send('a', originId, { mode: 'next_turn' });
  assert.equal(b.fake.runs.length, 0);
  assert.deepEqual(log, [['queued', undefined, undefined]]);
  b.clock.now += 5000;
  b.delivery.advance(b.clock.now);
  assert.equal(b.fake.runs.length, 0);
  b.agents.set(originId, snap(originId, 'idle'));
  b.clock.now += 5000;
  b.delivery.advance(b.clock.now);
  assert.equal(b.fake.runs.length, 1);
  assert.equal(b.fake.runs[0]?.request.copy, true);
});

test('entrega: instrução que espera demais vence, sem ser entregue', () => {
  const b = bench();
  b.agents.set(originId, snap(originId, 'shell'));
  const log = b.send('a', originId, { mode: 'next_turn' });
  b.clock.now += QUEUE_MS + 1;
  b.delivery.advance(b.clock.now);
  assert.deepEqual(log.map((s) => s[0]), ['queued', 'expired']);
  b.agents.set(originId, snap(originId, 'idle'));
  b.delivery.advance(b.clock.now + 1);
  assert.equal(b.fake.runs.length, 0);
});

test('entrega: limite de turnos ao mesmo tempo entre conversas diferentes', () => {
  const fake = fakeTalker();
  const sessions = [ORIGIN, OTHER, 'aaaaaaaa-0000-0000-0000-000000000001'];
  const delivery = createDelivery({
    talkers: [fake.talker], maxRunning: 2, now: () => 2,
    locate: (id) => ({ provider: 'claude-code', sessionId: sessions.find((s) => claudeAgentId(s) === id) as string, cwd: root }),
    agent: (id) => snap(id), agentId: (_p, session) => claudeAgentId(session),
  });
  const states: string[][] = [[], [], []];
  sessions.forEach((session, i) => delivery.take({ id: `c${i}`, type: 'instruction.send', agentId: claudeAgentId(session), text: 'x' }, snap(claudeAgentId(session)), 1, (state) => void states[i]?.push(state)));
  assert.equal(fake.runs.length, 2);
  assert.deepEqual(states[2], ['queued']);
  fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  assert.equal(fake.runs.length, 3);
});

test('entrega: interromper cancela só o turno aberto pela central', () => {
  const b = bench();
  assert.match(b.delivery.interrupt(b.agents.get(originId) as AgentSnapshot) ?? '', /Não há um turno aberto/);
  const log = b.send('a', originId);
  b.fake.runs[0]?.events.started(COPY);
  assert.equal(b.delivery.interrupt(b.agents.get(copyId) as AgentSnapshot), undefined);
  assert.equal(b.fake.runs[0]?.stopped, true);
  assert.deepEqual(log.map((s) => s[0]), ['delivered', 'cancelled']);
  assert.equal(log[1]?.[2], 'Você interrompeu.');
  assert.match(b.delivery.interrupt(b.agents.get(copyId) as AgentSnapshot) ?? '', /Não há um turno aberto/);
});

test('entrega: recusa quando não há pasta, sessão válida ou programa', () => {
  const b = bench();
  const agent = b.agents.get(originId) as AgentSnapshot;
  const take = (): boolean => b.delivery.take({ id: 'x', type: 'instruction.send', agentId: originId, text: 'x' }, agent, 1, () => undefined);
  b.where.set(originId, { provider: 'claude-code', sessionId: ORIGIN });
  assert.equal(take(), false);
  b.where.set(originId, { provider: 'claude-code', sessionId: '../fora', cwd: root });
  assert.equal(take(), false);
  b.where.delete(originId);
  assert.equal(take(), false);
  b.where.set(originId, { provider: 'codex', sessionId: ORIGIN, cwd: root });
  assert.equal(take(), false);
  b.where.set(originId, { provider: 'claude-code', sessionId: ORIGIN, cwd: root });
  b.fake.on = false;
  assert.equal(b.delivery.ready('claude-code'), false);
  assert.equal(take(), false);
  assert.equal(b.fake.runs.length, 0);
});

test('entrega: a lista de conversas abertas sobrevive a reiniciar a central', () => {
  const file = join(root, 'dados', 'talks.json');
  const b = bench(file);
  b.send('a', originId);
  assert.equal(existsSync(file), false);
  b.fake.runs[0]?.events.started(COPY);
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { version: number; links: { provider: string; origin: string; copy: string }[] };
  assert.equal(saved.version, 1);
  assert.deepEqual(saved.links.map((l) => [l.provider, l.origin, l.copy]), [['claude-code', ORIGIN, COPY]]);
  // O arquivo guarda só identificadores: nem texto da instrução, nem pasta.
  assert.ok(!readFileSync(file, 'utf8').includes('texto a'));
  assert.ok(!readFileSync(file, 'utf8').includes(root));

  const again = bench(file);
  assert.equal(again.delivery.originOf('claude-code', COPY), ORIGIN);
  again.send('b', originId);
  assert.deepEqual([again.fake.runs[0]?.request.sessionId, again.fake.runs[0]?.request.copy], [COPY, false]);
  // A cópia sumiu do provedor: o recibo diz, e a próxima instrução abre outra.
  const lost: string[] = [];
  again.fake.runs[0]?.events.finished({ ok: false, denied: 0, missing: true, reason: 'sumiu' });
  again.delivery.take({ id: 'c', type: 'instruction.send', agentId: originId, text: 'x' }, again.agents.get(originId) as AgentSnapshot, 1, (state) => void lost.push(state));
  assert.deepEqual([again.fake.runs[1]?.request.sessionId, again.fake.runs[1]?.request.copy], [ORIGIN, true]);
  assert.deepEqual((JSON.parse(readFileSync(file, 'utf8')) as { links: unknown[] }).links, []);

  writeFileSync(file, '{ quebrado');
  assert.equal(bench(file).delivery.originOf('claude-code', COPY), undefined);
});

test('entrega: desligar a central encerra os turnos e esvazia a fila', () => {
  const b = bench();
  const first = b.send('a', originId);
  const second = b.send('b', originId);
  assert.equal(b.delivery.hasQueue(), true);
  b.delivery.stopAll();
  assert.equal(b.delivery.hasQueue(), false);
  assert.deepEqual(second.map(s => s[0]), ['queued', 'cancelled']);
  assert.equal(b.fake.runs.length, 1);
  assert.equal(b.fake.runs[0]?.stopped, true);
  assert.deepEqual(first.map((s) => s[0]), ['cancelled']);
});

/** Adaptador de mentira que declara a entrega como o do Claude Code faz. */
function talkable(state: { agents: SourceAgent[] }, where: Map<string, { sessionId: string; cwd?: string }>): Adapter {
  return { name: 'claude-code', available: () => true, poll: () => state.agents, locate: (id) => where.get(id) };
}
const source = (id: string, extra: Partial<SourceAgent> = {}): SourceAgent => ({
  id, key: { provider: 'claude-code', account: 'default', agent: 'main', session: id }, name: 'Claude · loja', provider: 'claude-code', status: 'idle',
  capabilities: ['observe', 'send_when_idle', 'queue_next_turn'], delivery: { via: 'copy', access: ['talk', 'edit'] }, activeAt: 1, ...extra,
});

test('comandos: instrução a agente real segue com recibo de cada passo e aponta quem respondeu', () => {
  const fake = fakeTalker();
  const state = { agents: [source(originId)] };
  const where = new Map([[originId, { sessionId: ORIGIN, cwd: root }], [copyId, { sessionId: COPY, cwd: root }]]);
  const registry = createRegistry({ adapters: [talkable(state, where)], demoMode: 'never', maxAgents: 12, minPollMs: 0 });
  const delivery = createDelivery({
    talkers: [fake.talker], now: () => 2000,
    locate: (id) => { const at = where.get(id); return at ? { provider: 'claude-code', ...at } : undefined; },
    agent: (id) => registry.get(id), agentId: (_p, session) => claudeAgentId(session),
  });
  const commands = createCommands(registry, delivery);
  registry.refresh(1000);
  registry.append(originId, { kind: 'message.agent', at: 1000, text: 'Terminei a tela de login.' });
  const seq = registry.timeline(originId, 0, 50)?.events.find((e) => e.kind === 'message.agent')?.seq as number;

  const body = { id: 'cmd-fala-0001', type: 'instruction.send', agentId: originId, text: 'Explique o que falta.', refSeq: seq };
  const accepted = commands.submit(body, 1500);
  assert.equal(accepted.state, 'accepted');
  assert.equal(fake.runs.length, 1);
  assert.equal(fake.runs[0]?.request.access, 'talk');
  assert.equal(fake.runs[0]?.request.text, 'Sobre esta etapa da conversa: "Terminei a tela de login."\n\nExplique o que falta.');
  // Repetir o mesmo comando não abre outro turno.
  assert.equal(commands.submit(body, 1600).state, 'accepted');
  assert.equal(fake.runs.length, 1);

  fake.runs[0]?.events.started(COPY);
  const delivered = commands.get('cmd-fala-0001', 2100) as Receipt;
  assert.equal(delivered.state, 'delivered');
  assert.equal(delivered.continuedAs, copyId);
  fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  const done = commands.get('cmd-fala-0001', 2200) as Receipt;
  assert.deepEqual(done.history.map((h) => h.state), ['accepted', 'delivered', 'applied']);
  // O recibo guarda até o fim quem respondeu.
  assert.equal(done.continuedAs, copyId);
  const events = registry.timeline(originId, 0, 50)?.events as TimelineEvent[];
  assert.deepEqual(events.filter((e) => e.receipt?.commandId === 'cmd-fala-0001').map((e) => e.receipt?.state), ['accepted', 'delivered', 'applied']);

  // Nível de acesso: o pedido entra no turno; um nível que a central não conhece nem vira recibo.
  commands.submit({ id: 'cmd-fala-0002', type: 'instruction.send', agentId: originId, text: 'Crie o arquivo.', access: 'edit' }, 2300);
  assert.equal(fake.runs[1]?.request.access, 'edit');
  assert.equal(fake.runs[1]?.request.copy, false);
  assert.throws(() => commands.submit({ id: 'cmd-fala-0003', type: 'instruction.send', agentId: originId, text: 'x', access: 'terminal' }, 2400), (err) => err instanceof HttpError && err.status === 400);
  assert.equal(commands.get('cmd-fala-0003', 2400), undefined);
  state.agents = [source(originId, { delivery: { via: 'copy', access: ['talk'] } })];
  registry.refresh(3000);
  const limited = commands.submit({ id: 'cmd-fala-0004', type: 'instruction.send', agentId: originId, text: 'x', access: 'edit' }, 3000);
  assert.equal(limited.state, 'rejected');
  assert.match(limited.reason ?? '', /nível de acesso/);
  assert.equal(fake.runs.length, 2);
});

test('comandos: interromper vale para a conversa aberta pela central; o resto continua recusado', () => {
  const fake = fakeTalker();
  const copy = source(copyId, { capabilities: ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt'], delivery: { via: 'direct', access: ['talk', 'edit'] }, continues: originId });
  const state = { agents: [source(originId), copy] };
  const where = new Map([[originId, { sessionId: ORIGIN, cwd: root }], [copyId, { sessionId: COPY, cwd: root }]]);
  const registry = createRegistry({ adapters: [talkable(state, where)], demoMode: 'never', maxAgents: 12, minPollMs: 0 });
  const delivery = createDelivery({
    talkers: [fake.talker],
    locate: (id) => { const at = where.get(id); return at ? { provider: 'claude-code', ...at } : undefined; },
    agent: (id) => registry.get(id), agentId: (_p, session) => claudeAgentId(session),
  });
  const commands = createCommands(registry, delivery);
  registry.refresh(1000);
  assert.equal(registry.get(copyId)?.continues, originId);
  assert.deepEqual(registry.get(copyId)?.delivery, { via: 'direct', access: ['talk', 'edit'] });

  commands.submit({ id: 'cmd-para-0001', type: 'instruction.send', agentId: originId, text: 'Conte até mil.' }, 1100);
  fake.runs[0]?.events.started(COPY);
  // O agente de origem não é da central: ela não interrompe o que não abriu.
  const origin = commands.submit({ id: 'cmd-para-0002', type: 'session.interrupt', agentId: originId }, 1200);
  assert.equal(origin.state, 'rejected');
  assert.equal(fake.runs[0]?.stopped, false);
  const stop = commands.submit({ id: 'cmd-para-0003', type: 'session.interrupt', agentId: copyId }, 1300);
  assert.equal(stop.state, 'applied');
  assert.equal(fake.runs[0]?.stopped, true);
  assert.equal(commands.get('cmd-para-0001', 1400)?.state, 'cancelled');
  const nothing = commands.submit({ id: 'cmd-para-0004', type: 'session.interrupt', agentId: copyId }, 1500);
  assert.equal(nothing.state, 'failed');
  assert.match(nothing.reason ?? '', /Não há um turno aberto/);
  for (const type of ['task.redirect', 'approval.decide']) {
    const res = commands.submit({ id: `cmd-para-${type.replace('.', '-')}`, type, agentId: copyId, text: 'x', bind: { requestId: 'r', actionHash: 'h', decision: 'approve' } }, 1600);
    assert.equal(res.state, 'rejected', type);
  }
  // Ocupado: orientação no meio do turno não é declarada, então "agora" é recusado e "próximo turno" entra na fila.
  state.agents = [source(originId, { status: 'working' }), copy];
  registry.refresh(2000);
  assert.equal(commands.submit({ id: 'cmd-para-0005', type: 'instruction.send', agentId: originId, mode: 'now', text: 'x' }, 2000).state, 'rejected');
  assert.equal(commands.submit({ id: 'cmd-para-0006', type: 'instruction.send', agentId: originId, mode: 'next_turn', text: 'x' }, 2000).state, 'accepted');
});

test('adaptador do Claude Code: declara a entrega só quando ela existe, e reconhece a cópia', () => {
  const dir = join(root, 'claude');
  const project = join(dir, '-tmp-loja');
  const cwd = join(root, 'loja');
  mkdirSync(project, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  const t0 = Date.now();
  const record = (session: string, type: 'user' | 'assistant', content: unknown, stop?: string): object => ({
    parentUuid: null, isSidechain: false, cwd, sessionId: session, type, timestamp: new Date(t0).toISOString(),
    message: { role: type, content, ...(stop ? { stop_reason: stop } : {}) },
  });
  writeFileSync(join(project, `${ORIGIN}.jsonl`), lines([{ type: 'ai-title', aiTitle: 'Arrumar o carrinho' }, record(ORIGIN, 'user', 'Arrume o carrinho'), record(ORIGIN, 'assistant', [{ type: 'text', text: 'Feito.' }], 'end_turn')]));
  // A cópia, com um turno aparentemente em andamento no arquivo.
  writeFileSync(join(project, `${COPY}.jsonl`), lines([{ type: 'ai-title', aiTitle: 'Arrumar o carrinho' }, record(COPY, 'user', 'E agora?'), record(COPY, 'assistant', [{ type: 'tool_use', id: 't1', name: 'Read', input: { file_path: join(cwd, 'a.ts') } }], 'tool_use')]));

  const link = { on: true, running: false };
  const talk: TalkLink = { ready: () => link.on, originOf: (_p, session) => (session === COPY ? ORIGIN : undefined), running: (_p, session) => session === COPY && link.running, access: () => ['talk', 'edit'], asking: () => undefined };
  const adapter = claudeCodeAdapter({ dir, recentMs: 3_600_000, max: 10, talk });
  const poll = (): Map<string, SourceAgent> => new Map(adapter.poll(t0 + 10, () => undefined).map((a) => [a.id, a]));

  let agents = poll();
  const origin = agents.get(originId);
  assert.deepEqual(origin?.capabilities, ['observe', 'send_when_idle', 'queue_next_turn']);
  assert.deepEqual(origin?.delivery, { via: 'copy', access: ['talk', 'edit'] });
  assert.equal(origin?.continues, undefined);
  assert.equal(origin?.name, 'Arrumar o carrinho');
  const copy = agents.get(copyId);
  assert.equal(copy?.name, 'Conversa: Arrumar o carrinho');
  assert.equal(copy?.continues, originId);
  assert.deepEqual(copy?.capabilities, ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt']);
  assert.deepEqual(copy?.delivery, { via: 'direct', access: ['talk', 'edit'] });
  // A central sabe que não há turno dela rodando: a cópia não fica "ocupada" por causa do arquivo.
  assert.equal(copy?.status, 'idle');
  assert.deepEqual(adapter.locate?.(copyId), { sessionId: COPY, cwd });
  assert.equal(adapter.locate?.('cc_naoexiste'), undefined);

  link.running = true;
  agents = poll();
  assert.equal(agents.get(copyId)?.status, 'working');
  link.running = false;
  link.on = false;
  agents = poll();
  assert.deepEqual(agents.get(originId)?.capabilities, ['observe']);
  assert.equal(agents.get(originId)?.delivery, undefined);
  // Sem `talk`, o adaptador continua só observando.
  const plain = claudeCodeAdapter({ dir, recentMs: 3_600_000, max: 10 }).poll(t0 + 10, () => undefined);
  assert.ok(plain.every((a) => a.capabilities.join() === 'observe' && !a.delivery && !a.continues));
});

test('ponta a ponta com programa de mentira: a resposta aparece como conversa nova ligada à origem', async () => {
  const dir = join(root, 'claude-e2e');
  const project = join(dir, '-tmp-loja');
  const cwd = join(root, 'loja-e2e');
  mkdirSync(project, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  const record = (session: string, type: 'user' | 'assistant', content: unknown, stop?: string): object => ({
    parentUuid: null, isSidechain: false, cwd, sessionId: session, type, timestamp: new Date().toISOString(),
    message: { role: type, content, ...(stop ? { stop_reason: stop } : {}) },
  });
  writeFileSync(join(project, `${ORIGIN}.jsonl`), lines([record(ORIGIN, 'user', 'Arrume o carrinho'), record(ORIGIN, 'assistant', [{ type: 'text', text: 'Feito.' }], 'end_turn')]));

  const fake = fakeSpawn();
  const adapters: Adapter[] = [];
  const delivery = createDelivery({
    talkers: [claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: {} })], file: join(root, 'e2e', 'talks.json'),
    locate: (id) => { const at = adapters[0]?.locate?.(id); return at ? { provider: 'claude-code', ...at } : undefined; },
    agent: (id) => hub.registry.get(id), agentId: (_p, session) => claudeAgentId(session),
  });
  adapters.push(claudeCodeAdapter({ dir, recentMs: 3_600_000, max: 10, talk: delivery }));
  const hub = await startHub({ adapters, demoMode: 'never', delivery: () => delivery });
  try {
    hub.clock.now = Date.now();
    assert.ok((await hub.call('GET', '/api/health')).body.features.includes('talk'));
    const before: AgentSnapshot[] = (await hub.call('GET', '/api/agents')).body.agents;
    assert.deepEqual(before.map((a) => [a.id, a.delivery?.via]), [[originId, 'copy']]);
    // A pasta do projeto fica na central: não vai para a tela.
    assert.ok(!JSON.stringify(before).includes(cwd));

    const sent = await hub.call('POST', '/api/commands', { id: 'cmd-e2e-0001', type: 'instruction.send', agentId: originId, text: 'O que falta?', access: 'talk' });
    assert.equal(sent.body.state, 'accepted');
    const child = fake.children[0];
    assert.ok(child);
    assert.equal(child.cwd, cwd);
    assert.ok(child.input.startsWith('O que falta?\n\n<system-reminder>'));
    // O programa de mentira faz o que o Claude Code faz: grava a cópia ao lado e conta o resultado.
    child.out({ type: 'system', subtype: 'init', session_id: COPY });
    writeFileSync(join(project, `${COPY}.jsonl`), lines([record(COPY, 'user', 'Arrume o carrinho'), record(COPY, 'assistant', [{ type: 'text', text: 'Feito.' }], 'end_turn'), record(COPY, 'user', 'O que falta?')]));
    // Arquivo novo só entra na próxima varredura da pasta de sessões.
    hub.clock.now += 11_000;
    const during: AgentSnapshot[] = (await hub.call('GET', '/api/agents')).body.agents;
    const copy = during.find((a) => a.id === copyId);
    assert.equal(copy?.continues, originId);
    assert.equal(copy?.status, 'working');
    assert.ok(copy?.capabilities.includes('interrupt'));
    assert.equal((await hub.call('GET', '/api/commands/cmd-e2e-0001')).body.continuedAs, copyId);

    writeFileSync(join(project, `${COPY}.jsonl`), lines([record(COPY, 'assistant', [{ type: 'text', text: 'Falta testar o pagamento.' }], 'end_turn')]), { flag: 'a' });
    child.out({ type: 'result', subtype: 'success', is_error: false, result: 'Falta testar o pagamento.', permission_denials: [] });
    child.close(0);
    hub.clock.now += 3000;
    const receipt = (await hub.call('GET', '/api/commands/cmd-e2e-0001')).body;
    assert.deepEqual(receipt.history.map((h: { state: string }) => h.state), ['accepted', 'delivered', 'applied']);
    const after: AgentSnapshot[] = (await hub.call('GET', '/api/agents')).body.agents;
    // Acabou de responder: aparece como concluído, não como ocupado.
    assert.equal(after.find((a) => a.id === copyId)?.status, 'done');
    const events: TimelineEvent[] = (await hub.call('GET', `/api/agents/${copyId}/timeline?limit=100`)).body.events;
    assert.deepEqual(events.filter((e) => e.kind.startsWith('message.')).map((e) => [e.kind, e.text]).slice(-2), [['message.user', 'O que falta?'], ['message.agent', 'Falta testar o pagamento.']]);
    // A sessão original não mudou.
    assert.equal(readFileSync(join(project, `${ORIGIN}.jsonl`), 'utf8').split('\n').filter(Boolean).length, 2);
  } finally {
    await hub.close();
  }
});

test('entrega: não dispara ordem vencida quando outro turno libera uma vaga sem consulta da tela', () => {
  const b = bench();
  b.send('a', originId);
  b.fake.runs[0]?.events.started(COPY);
  const next = b.send('b', copyId);
  b.clock.now += QUEUE_MS + 1;
  b.fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  assert.equal(b.fake.runs.length, 1);
  assert.deepEqual(next.map(r => r[0]), ['queued', 'expired']);
});

test('entrega: não transfere ordens pendentes para uma nova cópia se a anterior sumiu', () => {
  const b = bench();
  b.send('a', originId);
  b.fake.runs[0]?.events.started(COPY);
  b.fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  b.send('b', copyId);
  const next = b.send('c', copyId, { access: 'edit' });
  b.fake.runs[1]?.events.finished({ ok: false, missing: true, denied: 0 });
  assert.equal(b.fake.runs.length, 2);
  assert.deepEqual(next.map(r => r[0]), ['queued', 'cancelled']);
  assert.match(next[1]?.[2] ?? '', /conversa/i);
});

test('entrega: cancela uma ordem se a pasta da sessão mudou antes de abrir a cópia', () => {
  const b = bench();
  b.agents.set(originId, snap(originId, 'working'));
  const next = b.send('a', originId, { access: 'edit', mode: 'next_turn' });
  b.where.set(originId, { provider: 'claude-code', sessionId: ORIGIN, cwd: join(root, 'outro') });
  b.agents.set(originId, snap(originId));
  b.delivery.advance(b.clock.now + 1000);
  assert.equal(b.fake.runs.length, 0);
  assert.deepEqual(next.map(r => r[0]), ['queued', 'cancelled']);
});

test('entrega: não confirma conclusão sem identificar a conversa que respondeu', () => {
  const b = bench();
  const first = b.send('a', originId);
  b.fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  assert.deepEqual(first.map(r => r[0]), ['unconfirmed']);
});

test('entrega: painel desatualizado não abre outra cópia de um destino que perdeu o vínculo', () => {
  const b = bench();
  const old = { ...snap(copyId), continues: originId, delivery: { via: 'direct', access: ['talk'] } } satisfies AgentSnapshot;
  b.send('a', originId);
  b.fake.runs[0]?.events.started(COPY);
  b.fake.runs[0]?.events.finished({ ok: true, denied: 0 });
  b.send('b', copyId);
  b.fake.runs[1]?.events.finished({ ok: false, missing: true, denied: 0 });
  assert.equal(b.delivery.take({ id: 'c', type: 'instruction.send', agentId: copyId, text: 'teste' }, old, b.clock.now, () => undefined), false);
  assert.equal(b.fake.runs.length, 2);
});

test('entrega: se a primeira cópia não abriu, não executa a continuação sem o contexto', () => {
  const b = bench();
  b.send('a', originId);
  const next = b.send('b', originId, { access: 'edit' });
  b.fake.runs[0]?.events.finished({ ok: false, denied: 0 });
  assert.deepEqual(next.map(r => r[0]), ['queued', 'cancelled']);
  assert.equal(b.fake.runs.length, 1);
  assert.equal(b.delivery.hasQueue(), false);
});

// ---------------------------------------------------------------------------------------------
// Rodar comandos com aprovação a cada ação, e entrega ao Codex.

test('linha de comando do nível de comandos: terminal só com a central respondendo aos pedidos de aprovação', () => {
  const run = talkArgs({ sessionId: COPY, cwd: '/x', copy: false, access: 'run', text: 'segredo do pedido' });
  for (const flag of ['--restricted', '--strict-mcp-config']) assert.ok(run.includes(flag), flag);
  assert.equal(run[run.indexOf('--tools') + 1], 'Bash,Read,Edit,Write,Glob,Grep');
  // Nem as edições de arquivo passam sozinhas: neste modo, comandos de arquivo também passariam.
  assert.equal(run[run.indexOf('--permission-mode') + 1], 'manual');
  assert.equal(run[run.indexOf('--permission-prompts') + 1], 'host');
  assert.equal(run[run.indexOf('--permission-prompt-tool') + 1], 'stdio');
  assert.equal(run[run.indexOf('--input-format') + 1], 'stream-json');
  assert.ok(!run.some((a) => a.includes('segredo do pedido')));
  assert.ok(!run.some((a) => /bypass|dangerously|skip-permissions/i.test(a)));
  // Os outros níveis continuam sem terminal e sem ninguém para aprovar.
  for (const access of ['talk', 'edit'] as const) {
    const args = talkArgs({ sessionId: COPY, cwd: '/x', copy: false, access, text: 'x' });
    assert.ok(!args.includes('--tools') && !args.includes('--input-format'), access);
    assert.equal(args[args.indexOf('--permission-prompts') + 1], 'none');
  }
});

test('pedido de aprovação: o que aparece para decidir é o comando inteiro ou o arquivo com o trecho', () => {
  const bash = askView('Bash', { command: 'npm test\nrm -rf dist', description: 'Roda os testes', run_in_background: true }, '/p/loja');
  assert.equal(bash.kind, 'command');
  assert.equal(bash.text, 'npm test\nrm -rf dist');
  assert.match(bash.note ?? '', /^Roda os testes .*segundo plano/);
  const write = askView('Write', { file_path: '/p/loja/src/a.ts', content: 'export const a = 1;\n' }, '/p/loja');
  assert.deepEqual([write.kind, write.text, write.preview], ['file', 'src/a.ts', 'export const a = 1;\n']);
  const edit = askView('Edit', { file_path: '/p/loja/src/a.ts', old_string: 'a = 1', new_string: 'a = 2', replace_all: true }, '/p/loja');
  assert.equal(edit.preview, 'Sai:\na = 1\n\nEntra:\na = 2');
  assert.match(edit.note ?? '', /todos os lugares/);
  assert.deepEqual([askView('Read', { file_path: '/etc/hosts' }, '/p/loja').kind, askView('Read', { file_path: '/etc/hosts' }, '/p/loja').text], ['other', 'Read: /etc/hosts']);
  // Duas ações diferentes nunca têm a mesma identidade.
  assert.notEqual(askView('Bash', { command: 'ls' }, '/p').raw, askView('Bash', { command: 'ls -la' }, '/p').raw);
});

test('um turno com comandos: a entrada fica aberta, o pedido sobe e só a primeira resposta vale', () => {
  const fake = fakeSpawn();
  const talker = claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: { PATH: '/bin' } });
  assert.deepEqual(talker.access, ['talk', 'edit', 'run']);
  const asks: TalkAsk[] = [];
  const gone: string[] = [];
  const seen = watch();
  const request: TalkRequest = { sessionId: COPY, cwd: root, copy: false, access: 'run', text: 'Rode os testes.' };
  talker.start(request, { ...seen.events, asked: (ask) => void asks.push(ask), withdrew: (id) => void gone.push(id) });
  const child = fake.children[0] as FakeChild;
  // A instrução vai como mensagem do usuário, e a entrada continua aberta para as decisões.
  const first = JSON.parse(child.input.trim()) as { type: string; message: { role: string; content: { type: string; text: string }[] } };
  assert.equal(first.type, 'user');
  assert.equal(first.message.content[0]?.text, talkInput(request));
  assert.match(talkInput(request), /só acontece se ele aprovar/);
  assert.equal(child.ended, false);

  child.out({ type: 'system', subtype: 'init', session_id: COPY });
  child.out({ type: 'control_request', request_id: 'req-1', request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'npm test', description: 'Roda os testes' }, tool_use_id: 'toolu_1' } });
  assert.equal(asks.length, 1);
  assert.deepEqual([asks[0]?.id, asks[0]?.kind, asks[0]?.text, asks[0]?.note], ['req-1', 'command', 'npm test', 'Roda os testes']);
  const before = child.input;
  asks[0]?.answer(true);
  asks[0]?.answer(false);
  const sent = child.input.slice(before.length).trim().split('\n').map((l) => JSON.parse(l) as { type: string; response: { subtype: string; request_id: string; response: { behavior: string; updatedInput?: unknown; message?: string } } });
  assert.equal(sent.length, 1);
  assert.equal(sent[0]?.type, 'control_response');
  assert.deepEqual(sent[0]?.response, { subtype: 'success', request_id: 'req-1', response: { behavior: 'allow', updatedInput: { command: 'npm test', description: 'Roda os testes' } } });

  // Recusa: vai com o motivo, e nada de "permitir".
  child.out({ type: 'control_request', request_id: 'req-2', request: { subtype: 'can_use_tool', tool_name: 'Write', input: { file_path: join(root, 'a.txt'), content: 'x' } } });
  const mark = child.input.length;
  asks[1]?.answer(false);
  const denial = JSON.parse(child.input.slice(mark).trim()) as { response: { response: { behavior: string; message: string } } };
  assert.equal(denial.response.response.behavior, 'deny');
  assert.match(denial.response.response.message, /recusou/);

  // Pedido que a central não atende é respondido com erro, nunca com permissão.
  const other = child.input.length;
  child.out({ type: 'control_request', request_id: 'req-3', request: { subtype: 'mcp_message' } });
  assert.equal((JSON.parse(child.input.slice(other).trim()) as { response: { subtype: string } }).response.subtype, 'error');
  child.out({ type: 'control_cancel_request', request_id: 'req-9' });
  assert.deepEqual(gone, ['req-9']);

  // O resultado fecha a entrada: o programa não fica esperando outra mensagem.
  child.out({ type: 'result', subtype: 'success', is_error: false, result: 'Pronto.', permission_denials: [{ tool_name: 'Write' }] });
  assert.equal(child.ended, true);
  child.close(0);
  assert.deepEqual(seen.outcomes, [{ ok: true, denied: 1 }]);
  // Depois do fim, uma resposta atrasada não escreve mais nada.
  const end = child.input.length;
  asks[1]?.answer(true);
  assert.equal(child.input.length, end);
});

test('um turno com comandos sem ninguém para decidir: o pedido é negado na hora', () => {
  const fake = fakeSpawn();
  const talker = claudeTalker({ bin: '/opt/claude', spawn: fake.spawn, env: {} });
  const seen = watch();
  talker.start({ sessionId: COPY, cwd: root, copy: false, access: 'run', text: 'x' }, seen.events);
  const child = fake.children[0] as FakeChild;
  const mark = child.input.length;
  child.out({ type: 'control_request', request_id: 'req-1', request: { subtype: 'can_use_tool', tool_name: 'Bash', input: { command: 'rm -rf /' } } });
  assert.equal((JSON.parse(child.input.slice(mark).trim()) as { response: { response: { behavior: string } } }).response.response.behavior, 'deny');
});

test('Codex: área isolada sempre de leitura, configurações do usuário de fora, texto pela entrada', () => {
  const talk = codexArgs({ sessionId: ORIGIN, cwd: '/x', copy: true, access: 'talk', text: 'segredo do pedido' });
  assert.deepEqual(talk.slice(0, 3), ['exec', '-s', 'read-only']);
  assert.deepEqual(talk.slice(-3), ['fork', ORIGIN, '-']);
  for (const flag of ['--json', '--ignore-user-config', '--skip-git-repo-check']) assert.ok(talk.includes(flag), flag);
  assert.ok(!talk.some((a) => a.includes('segredo do pedido')));
  assert.ok(!talk.some((a) => /bypass|dangerously|full-access|yolo/i.test(a)));
  const edit = codexArgs({ sessionId: COPY, cwd: '/x', copy: false, access: 'edit', text: 'x' }, 'gpt-5');
  assert.equal(edit[2], 'read-only');
  assert.deepEqual(edit.slice(-3), ['resume', COPY, '-']);
  assert.equal(edit[edit.indexOf('--model') + 1], 'gpt-5');
  assert.match(codexInput({ sessionId: COPY, cwd: '/x', copy: false, access: 'talk', text: 'Oi' }), /^Oi\n\n<system-reminder>\n[^<]*só de leitura[^<]*\n<\/system-reminder>\n$/);
  assert.match(codexInput({ sessionId: COPY, cwd: '/x', copy: false, access: 'edit', text: 'Oi' }), /só aceita conversa/);

  const home = join(root, 'home-codex');
  mkdirSync(join(home, '.npm-global', 'bin'), { recursive: true });
  assert.equal(findCodex({ PATH: '' }, home), undefined);
  writeFileSync(join(home, '.npm-global', 'bin', 'codex'), '#!/bin/sh\n', { mode: 0o755 });
  assert.equal(findCodex({ PATH: '' }, home), join(home, '.npm-global', 'bin', 'codex'));
});

test('Codex, um turno: cópia identificada, fim confirmado, bloqueios contados, sumiço reconhecido', () => {
  const fake = fakeSpawn();
  const talker = codexTalker({ bin: '/opt/codex', spawn: fake.spawn, env: { PATH: '/bin', OPENBOT_X: '1' } });
  // O Codex não tem como pedir a sua aprovação por aqui: não há nível de comandos com aprovação.
  assert.deepEqual(talker.access, ['talk']);
  const seen = watch();
  const request: TalkRequest = { sessionId: ORIGIN, cwd: root, copy: true, access: 'talk', text: 'Leia o arquivo.' };
  talker.start(request, seen.events);
  const child = fake.children[0] as FakeChild;
  assert.equal(child.bin, '/opt/codex');
  assert.equal(child.cwd, root);
  assert.equal(child.env.OPENBOT_X, undefined);
  assert.equal(child.input, codexInput(request));
  assert.equal(child.ended, true);
  child.out({ type: 'thread.started', thread_id: COPY });
  child.out({ type: 'item.completed', item: { type: 'command_execution', command: 'touch /tmp/x', aggregated_output: 'Command denied by sandbox', exit_code: 1, status: 'failed' } });
  child.out({ type: 'item.completed', item: { type: 'command_execution', command: 'false', aggregated_output: '', exit_code: 1, status: 'failed' } });
  child.out({ type: 'turn.completed', usage: {} });
  child.close(0);
  assert.deepEqual(seen.started, [COPY]);
  assert.deepEqual(seen.outcomes, [{ ok: true, denied: 1 }]);

  const lost = watch();
  talker.start({ ...request, sessionId: COPY, copy: false }, lost.events);
  fake.children[1]?.err('Error: thread/resume: thread/resume failed: no rollout found for thread id x (code -32600)');
  fake.children[1]?.close(1);
  assert.equal(lost.outcomes[0]?.missing, true);

  const broken = watch();
  talker.start(request, broken.events);
  fake.children[2]?.out({ type: 'thread.started', thread_id: COPY });
  fake.children[2]?.out({ type: 'turn.failed', error: { message: 'limite atingido, token=abc123def456' } });
  fake.children[2]?.close(1);
  assert.equal(broken.outcomes[0]?.ok, false);
  assert.match(broken.outcomes[0]?.reason ?? '', /limite atingido/);
  assert.ok(!(broken.outcomes[0]?.reason ?? '').includes('abc123def456'));
});

/** Bancada das aprovações: um turno do nível de comandos já aberto na cópia. */
function approvals(askMs?: number): {
  b: ReturnType<typeof bench>; notes: [string, string, string][]; log: [string, string | undefined, string | undefined][];
  ask(id: string, command: string): { answers: [boolean, string | undefined][] };
} {
  const notes: [string, string, string][] = [];
  const fake = fakeTalker();
  const clock = { now: 1_000_000 };
  const agents = new Map<string, AgentSnapshot>();
  const where = new Map<string, Located>();
  for (const session of [ORIGIN, COPY, OTHER]) {
    agents.set(claudeAgentId(session), { ...snap(claudeAgentId(session)), delivery: { via: 'copy', access: ['talk', 'edit', 'run'] } });
    where.set(claudeAgentId(session), { provider: 'claude-code', sessionId: session, cwd: root });
  }
  const delivery = createDelivery({
    talkers: [fake.talker], now: () => clock.now, ...(askMs !== undefined ? { askMs } : {}),
    locate: (id) => where.get(id), agent: (id) => agents.get(id), agentId: (_p, session) => claudeAgentId(session),
    note: (agentId, event) => void notes.push([agentId, event.kind, event.text ?? '']),
  });
  const log: [string, string | undefined, string | undefined][] = [];
  const taken = delivery.take({ id: 'a', type: 'instruction.send', agentId: originId, text: 'Rode os testes.', access: 'run' }, agents.get(originId) as AgentSnapshot, clock.now, (state, _at, more) => void log.push([state, more?.continuedAs, more?.reason]));
  assert.equal(taken, true);
  fake.runs[0]?.events.started(COPY);
  return {
    b: { delivery, fake, clock, agents, where, send: () => [] }, notes, log,
    ask(id, command) {
      const answers: [boolean, string | undefined][] = [];
      fake.runs[0]?.events.asked?.({ id, ...askView('Bash', { command }, root), answer: (allow, why) => void answers.push([allow, why]) });
      return { answers };
    },
  };
}

test('aprovação: o pedido fica parado até a decisão, presa ao pedido e à ação exata', () => {
  const t = approvals();
  assert.equal(t.b.fake.runs[0]?.request.access, 'run');
  assert.equal(t.b.delivery.asking('claude-code', COPY), undefined);
  const first = t.ask('req-1', 'npm test');
  const second = t.ask('req-2', 'rm -rf dist');
  // Um por vez na tela, na ordem em que chegaram. Nada foi respondido sozinho.
  const shown = t.b.delivery.asking('claude-code', COPY) as AgentApproval;
  assert.deepEqual([shown.requestId, shown.kind, shown.text], ['req-1', 'command', 'npm test']);
  assert.match(shown.actionHash, /^[0-9a-f]{32}$/);
  assert.equal(t.b.delivery.asking('claude-code', ORIGIN), undefined);
  assert.deepEqual([first.answers, second.answers], [[], []]);
  assert.deepEqual(t.notes.map((n) => [n[0], n[1]]), [[copyId, 'approval.requested'], [copyId, 'approval.requested']]);
  assert.match(t.notes[0]?.[2] ?? '', /rodar o comando: npm test/);

  const copy = t.b.agents.get(copyId) as AgentSnapshot;
  // Pedido que não existe, ou a mesma etiqueta com outra ação: nada acontece.
  assert.match(t.b.delivery.decide(copy, { requestId: 'req-x', actionHash: shown.actionHash, decision: 'approve' }) ?? '', /não está mais aberto/);
  assert.match(t.b.delivery.decide(copy, { requestId: 'req-1', actionHash: 'f'.repeat(32), decision: 'approve' }) ?? '', /não é a mesma/);
  // A decisão sobre o primeiro pedido não vale para o segundo.
  const next = { requestId: 'req-2', actionHash: shown.actionHash, decision: 'approve' as const };
  assert.match(t.b.delivery.decide(copy, next) ?? '', /não é a mesma/);
  // Nem vale vinda do agente de origem, que a central não controla.
  assert.match(t.b.delivery.decide(t.b.agents.get(originId) as AgentSnapshot, { requestId: 'req-1', actionHash: shown.actionHash, decision: 'approve' }) ?? '', /não está mais aberto/);
  assert.deepEqual([first.answers, second.answers], [[], []]);

  assert.equal(t.b.delivery.decide(copy, { requestId: 'req-1', actionHash: shown.actionHash, decision: 'approve' }), undefined);
  assert.deepEqual(first.answers, [[true, undefined]]);
  // Repetir a decisão não repete a ação.
  assert.match(t.b.delivery.decide(copy, { requestId: 'req-1', actionHash: shown.actionHash, decision: 'approve' }) ?? '', /não está mais aberto/);
  const after = t.b.delivery.asking('claude-code', COPY) as AgentApproval;
  assert.equal(after.requestId, 'req-2');
  assert.equal(t.b.delivery.decide(copy, { requestId: 'req-2', actionHash: after.actionHash, decision: 'deny' }), undefined);
  assert.deepEqual(second.answers, [[false, undefined]]);
  assert.equal(t.b.delivery.asking('claude-code', COPY), undefined);
  assert.deepEqual(t.notes.slice(2).map((n) => n[2]), ['Você aprovou: npm test', 'Você recusou: rm -rf dist']);

  t.b.fake.runs[0]?.events.finished({ ok: true, denied: 1 });
  assert.deepEqual(t.log.at(-1), ['applied', undefined, 'O agente respondeu, mas 1 ação ficou de fora: não foi aprovada.']);
});

test('aprovação: sem resposta no prazo, a ação é negada; fim do turno fecha o que estava aberto', async () => {
  const t = approvals(20);
  const waiting = t.ask('req-1', 'npm publish');
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(waiting.answers.length, 1);
  assert.equal(waiting.answers[0]?.[0], false);
  assert.match(waiting.answers[0]?.[1] ?? '', /Ninguém respondeu/);
  assert.equal(t.b.delivery.asking('claude-code', COPY), undefined);
  assert.match(t.notes.at(-1)?.[2] ?? '', /a central negou: npm publish/);

  // O provedor desiste de um pedido, e o turno termina com outro ainda aberto: nenhum é respondido depois.
  const dropped = t.ask('req-2', 'ls /');
  t.b.fake.runs[0]?.events.withdrew?.('req-2');
  assert.equal(t.b.delivery.asking('claude-code', COPY), undefined);
  const open = t.ask('req-3', 'git push');
  const shown = t.b.delivery.asking('claude-code', COPY) as AgentApproval;
  t.b.fake.runs[0]?.events.finished({ ok: false, denied: 0, stopped: true, reason: 'Você interrompeu.' });
  assert.equal(t.b.delivery.asking('claude-code', COPY), undefined);
  assert.match(t.b.delivery.decide(t.b.agents.get(copyId) as AgentSnapshot, { requestId: 'req-3', actionHash: shown.actionHash, decision: 'approve' }) ?? '', /não está mais aberto/);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.deepEqual([dropped.answers, open.answers], [[], []]);
});

test('aprovação: prazo vencido pela hora nega mesmo sem o temporizador; o que não aparece inteiro só pode ser recusado', () => {
  const t = approvals(60_000);
  const copy = t.b.agents.get(copyId) as AgentSnapshot;
  // Computador suspenso: o temporizador não disparou, mas a hora passou.
  const late = t.ask('req-1', 'npm publish');
  const shown = t.b.delivery.asking('claude-code', COPY) as AgentApproval;
  t.b.clock.now += 60_000;
  assert.match(t.b.delivery.decide(copy, { requestId: 'req-1', actionHash: shown.actionHash, decision: 'approve' }) ?? '', /prazo deste pedido acabou/);
  assert.equal(late.answers.length, 1);
  assert.equal(late.answers[0]?.[0], false);
  assert.equal(t.b.delivery.asking('claude-code', COPY), undefined);
  assert.match(t.notes.at(-1)?.[2] ?? '', /a central negou: npm publish/);

  // Comando maior do que cabe na tela: aprovar é recusado e o pedido continua aberto para recusar.
  const long = t.ask('req-2', `echo ${'a'.repeat(7000)}`);
  const cut = t.b.delivery.asking('claude-code', COPY) as AgentApproval;
  assert.match(t.b.delivery.decide(copy, { requestId: 'req-2', actionHash: cut.actionHash, decision: 'approve' }) ?? '', /não aparece inteiro/);
  assert.deepEqual(long.answers, []);
  assert.equal(t.b.delivery.decide(copy, { requestId: 'req-2', actionHash: cut.actionHash, decision: 'deny' }), undefined);
  assert.deepEqual(long.answers, [[false, undefined]]);

  // Comando com segredo: na tela ele sai ocultado, então também não pode ser aprovado.
  const secret = t.ask('req-3', 'curl -H "Authorization: Bearer sk-ant-api03-ABCDEFGHIJKLMNOPQRSTUV" https://exemplo.test');
  const hidden = t.b.delivery.asking('claude-code', COPY) as AgentApproval;
  assert.match(t.b.delivery.decide(copy, { requestId: 'req-3', actionHash: hidden.actionHash, decision: 'approve' }) ?? '', /não aparece inteiro/);
  assert.deepEqual(secret.answers, []);
});

test('aprovação: fora do nível de comandos, ou em provedor sem esse nível, o pedido não chega à tela', () => {
  const b = bench();
  b.send('a', originId, { access: 'edit' });
  b.fake.runs[0]?.events.started(COPY);
  const answers: boolean[] = [];
  b.fake.runs[0]?.events.asked?.({ id: 'req-1', ...askView('Bash', { command: 'ls' }, root), answer: (allow) => void answers.push(allow) });
  assert.deepEqual(answers, [false]);
  assert.equal(b.delivery.asking('claude-code', COPY), undefined);
  // Mesmo se o adaptador antigo anunciar edição, a central só permite conversa.
  const codex: Talker = { provider: 'codex', access: ['talk', 'edit'], available: () => true, start: () => ({ stop() {} }) };
  const only = createDelivery({ talkers: [codex], locate: () => ({ provider: 'codex', sessionId: ORIGIN, cwd: root }), agent: () => undefined, agentId: (_p, s) => codexAgentId(s) });
  assert.deepEqual(only.access('codex'), ['talk']);
  assert.deepEqual(only.access('claude-code'), []);
  assert.equal(only.take({ id: 'x', type: 'instruction.send', agentId: 'cx_1', text: 'x', access: 'run' }, snap('cx_1'), 1, () => undefined), false);
  assert.equal(only.take({ id: 'y', type: 'instruction.send', agentId: 'cx_1', text: 'x', access: 'edit' }, snap('cx_1'), 1, () => undefined), false);
});

test('comandos: a decisão passa pela central, vira recibo e fica na linha do tempo, sem segredo', () => {
  const fake = fakeTalker();
  const where = new Map([[originId, { sessionId: ORIGIN, cwd: root }], [copyId, { sessionId: COPY, cwd: root }]]);
  let delivery: Delivery | undefined;
  const levels = { via: 'copy' as const, access: ['talk' as const, 'edit' as const, 'run' as const] };
  const adapter: Adapter = {
    name: 'claude-code', available: () => true, locate: (id) => where.get(id),
    poll: () => {
      const approval = delivery?.asking('claude-code', COPY);
      return [
        source(originId, { delivery: levels }),
        source(copyId, { capabilities: ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt', 'decide'], delivery: { ...levels, via: 'direct' }, continues: originId, ...(approval ? { status: 'waiting_user' as const, waitingFor: 'Pede a sua aprovação para rodar um comando.', approval } : {}) }),
      ];
    },
  };
  const registry = createRegistry({ adapters: [adapter], demoMode: 'never', maxAgents: 12, minPollMs: 0 });
  delivery = createDelivery({
    talkers: [fake.talker],
    locate: (id) => { const at = where.get(id); return at ? { provider: 'claude-code', ...at } : undefined; },
    agent: (id) => registry.get(id), agentId: (_p, session) => claudeAgentId(session),
    note: (agentId, event) => registry.append(agentId, event),
  });
  const commands = createCommands(registry, delivery);
  registry.refresh(1000);
  // A cópia aparece com a mesma cara do agente de origem.
  assert.equal(registry.get(copyId)?.appearanceSeed, registry.get(originId)?.appearanceSeed);
  assert.equal(registry.get(copyId)?.approval, undefined);

  assert.equal(commands.submit({ id: 'cmd-roda-0001', type: 'instruction.send', agentId: originId, text: 'Publique.', access: 'run' }, 1100).state, 'accepted');
  assert.equal(fake.runs[0]?.request.access, 'run');
  fake.runs[0]?.events.started(COPY);
  const answers: boolean[] = [];
  const secret = 'ghp_' + 'a1B2c3D4e5'.repeat(3);
  fake.runs[0]?.events.asked?.({ id: 'req-1', ...askView('Bash', { command: `curl -H "Authorization: Bearer ${secret}" https://exemplo.test`, description: 'Chama o serviço' }, root), answer: (allow) => void answers.push(allow) });
  registry.refresh(2000);
  const shown = registry.get(copyId)?.approval as AgentApproval;
  assert.equal(registry.get(copyId)?.status, 'waiting_user');
  assert.equal(shown.requestId, 'req-1');
  assert.equal(shown.redacted, true);
  assert.ok(!JSON.stringify(registry.list()).includes(secret));
  assert.ok(!JSON.stringify(registry.timeline(copyId, 0, 50)).includes(secret));

  // Sem dizer qual pedido responde, nem vira recibo.
  assert.throws(() => commands.submit({ id: 'cmd-roda-0002', type: 'approval.decide', agentId: copyId }, 2100), (err) => err instanceof HttpError && err.status === 400);
  const wrong = commands.submit({ id: 'cmd-roda-0003', type: 'approval.decide', agentId: copyId, bind: { requestId: 'req-1', actionHash: 'outra', decision: 'approve' } }, 2200);
  assert.equal(wrong.state, 'failed');
  assert.deepEqual(answers, []);
  // O agente de origem não decide nada: ele não declara essa capacidade.
  assert.equal(commands.submit({ id: 'cmd-roda-0004', type: 'approval.decide', agentId: originId, bind: { requestId: 'req-1', actionHash: shown.actionHash, decision: 'approve' } }, 2300).state, 'rejected');
  const body = { id: 'cmd-roda-0005', type: 'approval.decide', agentId: copyId, bind: { requestId: 'req-1', actionHash: shown.actionHash, decision: 'approve' } };
  // Com uma parte ocultada na tela, aprovar não vale: o pedido continua aberto.
  const blind = commands.submit(body, 2400);
  assert.equal(blind.state, 'failed');
  assert.match(blind.reason ?? '', /não aparece inteiro/);
  assert.deepEqual(answers, []);
  // Recusar vale. Repetir o mesmo comando devolve o mesmo recibo, sem responder de novo.
  const deny = { id: 'cmd-roda-0006', type: 'approval.decide', agentId: copyId, bind: { requestId: 'req-1', actionHash: shown.actionHash, decision: 'deny' } };
  assert.equal(commands.submit(deny, 2500).state, 'applied');
  assert.equal(commands.submit(deny, 2600).state, 'applied');
  assert.deepEqual(answers, [false]);
  // Um pedido que aparece inteiro pode ser aprovado.
  fake.runs[0]?.events.asked?.({ id: 'req-2', ...askView('Bash', { command: 'npm test' }, root), answer: (allow) => void (answers as boolean[]).push(allow) });
  registry.refresh(2700);
  const clear = registry.get(copyId)?.approval as AgentApproval;
  assert.deepEqual([clear.requestId, clear.redacted, clear.clipped], ['req-2', undefined, undefined]);
  assert.equal(commands.submit({ id: 'cmd-roda-0007', type: 'approval.decide', agentId: copyId, bind: { requestId: 'req-2', actionHash: clear.actionHash, decision: 'approve' } }, 2800).state, 'applied');
  assert.deepEqual(answers, [false, true]);
  registry.refresh(3000);
  assert.equal(registry.get(copyId)?.approval, undefined);
  const kinds = (registry.timeline(copyId, 0, 50)?.events ?? []).map((e) => e.kind);
  assert.ok(kinds.includes('approval.requested') && kinds.includes('approval.resolved'));
});

test('adaptador do Claude Code: com pedido aberto, a cópia espera por você e aceita a decisão', () => {
  const dir = join(root, 'claude-aprova');
  const project = join(dir, '-tmp-loja');
  const cwd = join(root, 'loja-aprova');
  mkdirSync(project, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  const t0 = Date.now();
  const record = (session: string, type: 'user' | 'assistant', content: unknown, stop?: string): object => ({
    parentUuid: null, isSidechain: false, cwd, sessionId: session, type, timestamp: new Date(t0).toISOString(),
    message: { role: type, content, ...(stop ? { stop_reason: stop } : {}) },
  });
  writeFileSync(join(project, `${ORIGIN}.jsonl`), lines([record(ORIGIN, 'user', 'Oi'), record(ORIGIN, 'assistant', [{ type: 'text', text: 'Oi.' }], 'end_turn')]));
  writeFileSync(join(project, `${COPY}.jsonl`), lines([record(COPY, 'user', 'Rode'), record(COPY, 'assistant', [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'npm test' } }], 'tool_use')]));
  const state: { approval?: AgentApproval } = {};
  const talk: TalkLink = {
    ready: () => true, originOf: (_p, session) => (session === COPY ? ORIGIN : undefined), running: (_p, session) => session === COPY,
    access: () => ['talk', 'edit', 'run'], asking: (_p, session) => (session === COPY ? state.approval : undefined),
  };
  const adapter = claudeCodeAdapter({ dir, recentMs: 3_600_000, max: 10, talk });
  const poll = (): Map<string, SourceAgent> => new Map(adapter.poll(t0 + 10, () => undefined).map((a) => [a.id, a]));
  let agents = poll();
  assert.deepEqual(agents.get(originId)?.delivery, { via: 'copy', access: ['talk', 'edit', 'run'] });
  // Só a conversa que a central abriu aceita decisão.
  assert.ok(!agents.get(originId)?.capabilities.includes('decide'));
  assert.ok(agents.get(copyId)?.capabilities.includes('decide'));
  assert.equal(agents.get(copyId)?.status, 'shell');
  assert.equal(agents.get(copyId)?.approval, undefined);
  state.approval = { requestId: 'req-1', actionHash: 'a'.repeat(32), kind: 'command', text: 'npm test', at: t0 };
  agents = poll();
  assert.equal(agents.get(copyId)?.status, 'waiting_user');
  assert.match(agents.get(copyId)?.waitingFor ?? '', /aprovação para rodar um comando/);
  assert.deepEqual(agents.get(copyId)?.approval, state.approval);
  assert.equal(agents.get(originId)?.approval, undefined);
});

test('adaptador do Codex: declara a entrega só quando ela existe, e reconhece a cópia', () => {
  const dir = join(root, 'codex-fala');
  const day = join(dir, '2026', '12', '26');
  const cwd = join(root, 'loja-codex');
  mkdirSync(day, { recursive: true });
  mkdirSync(cwd, { recursive: true });
  const t0 = Date.now();
  const iso = new Date(t0).toISOString();
  const rollout = (session: string): string => lines([
    { timestamp: iso, type: 'session_meta', payload: { id: session, cwd } },
    { timestamp: iso, type: 'event_msg', payload: { type: 'task_started' } },
    { timestamp: iso, type: 'event_msg', payload: { type: 'task_complete' } },
  ]);
  writeFileSync(join(day, `rollout-2026-12-26T10-00-00-${ORIGIN}.jsonl`), rollout(ORIGIN));
  writeFileSync(join(day, `rollout-2026-12-26T10-05-00-${COPY}.jsonl`), rollout(COPY));
  const link = { on: true, running: false };
  const talk: TalkLink = {
    ready: () => link.on, originOf: (_p, session) => (session === COPY ? ORIGIN : undefined), running: (_p, session) => session === COPY && link.running,
    access: () => (link.on ? ['talk', 'edit'] : []), asking: () => undefined,
  };
  const adapter = codexAdapter({ dir, recentMs: 3_600_000, max: 10, talk });
  const poll = (): Map<string, SourceAgent> => new Map(adapter.poll(t0 + 10, () => undefined).map((a) => [a.id, a]));
  let agents = poll();
  const origin = agents.get(codexAgentId(ORIGIN));
  assert.deepEqual(origin?.capabilities, ['observe', 'send_when_idle', 'queue_next_turn']);
  assert.deepEqual(origin?.delivery, { via: 'copy', access: ['talk'] });
  const copy = agents.get(codexAgentId(COPY));
  assert.match(copy?.name ?? '', /^Conversa: Codex/);
  assert.equal(copy?.continues, codexAgentId(ORIGIN));
  assert.deepEqual(copy?.capabilities, ['observe', 'send_when_idle', 'queue_next_turn', 'interrupt']);
  assert.deepEqual(copy?.delivery, { via: 'direct', access: ['talk'] });
  assert.deepEqual(adapter.locate?.(codexAgentId(COPY)), { sessionId: COPY, cwd });
  link.running = true;
  agents = poll();
  assert.equal(agents.get(codexAgentId(COPY))?.status, 'working');
  // Sem a entrega ligada, volta a ser só observação.
  link.on = false;
  agents = poll();
  assert.deepEqual(agents.get(codexAgentId(ORIGIN))?.capabilities, ['observe']);
  assert.equal(agents.get(codexAgentId(ORIGIN))?.delivery, undefined);
  // Sem `talk`, o adaptador continua como era.
  const plain = codexAdapter({ dir, recentMs: 3_600_000, max: 10 }).poll(t0 + 10, () => undefined);
  assert.ok(plain.every((a) => a.capabilities.length === 1 && a.capabilities[0] === 'observe' && !a.delivery));
});

test('beta Codex: nem uma tela antiga consegue abrir edição ou terminal, e a chave off continua valendo', async () => {
  const fake = fakeSpawn();
  const runner = codexTalker({ bin: '/teste/codex', env: {}, spawn: fake.spawn });
  assert.equal(codexTalker({ env: {}, spawn: fake.spawn }).available(), false);
  const id = codexAgentId(ORIGIN);
  const adapter: Adapter = {
    name: 'codex', available: () => true,
    poll: () => [source(id, { provider: 'codex', delivery: { via: 'copy', access: ['talk'] } })],
  };
  const hub = await startHub({ adapters: [adapter], demoMode: 'never', delivery: registry => createDelivery({
    talkers: [runner], locate: () => ({ provider: 'codex', cwd: root, sessionId: ORIGIN }),
    agent: registry.get, agentId: (_, session) => codexAgentId(session),
  }) });
  try {
    for (const access of ['edit', 'run'] as const) {
      const reply = await hub.call('POST', '/api/commands', { id: 'codex-' + access, type: 'instruction.send', agentId: id, text: 'Pedido antigo', access });
      assert.equal(reply.body.state, 'rejected');
      assert.match(reply.body.reason, /Codex só aceita conversa/);
      const seen = watch();
      runner.start({ sessionId: ORIGIN, cwd: root, copy: true, access, text: 'Pedido direto' }, seen.events);
      await tick();
      assert.equal(seen.outcomes[0]?.ok, false);
    }
    assert.equal(fake.children.length, 0);
    const ok = await hub.call('POST', '/api/commands', { id: 'codex-talk', type: 'instruction.send', agentId: id, text: 'Resumo' });
    assert.equal(ok.body.state, 'accepted');
    assert.deepEqual(fake.children[0]?.args.slice(0, 3), ['exec', '-s', 'read-only']);
    fake.children[0]?.close(0);
  } finally { await hub.close(); }
});

/** Duas janelas HTTP e um processo Claude de mentira. Só a pasta descartável sobrevive ao reinício. */
async function betaHub(dataDir: string, remote = false) {
  const live = createLive();
  const fake = fakeSpawn();
  let delivery: Delivery;
  const adapter: Adapter = {
    name: 'claude-code', available: () => true,
    poll() {
      const approval = delivery.asking('claude-code', COPY);
      const origin = source(originId, { delivery: { via: 'copy', access: ['talk', 'edit', 'run'] } });
      if (!delivery.originOf('claude-code', COPY)) return [origin];
      return [origin, source(copyId, {
        continues: originId, delivery: { via: 'direct', access: ['talk', 'edit', 'run'] },
        capabilities: ['observe', 'queue_next_turn', ...(approval ? ['decide' as const] : [])],
        ...(approval ? { status: 'waiting_user', approval } : {}),
      })];
    },
  };
  const hub = await startHub({ dataDir, live, remote, demoMode: 'never', adapters: [adapter], delivery(registry) {
    delivery = createDelivery({
      live, now: (): number => hub.clock.now, file: join(dataDir, 'talks.json'),
      talkers: [claudeTalker({ bin: '/teste/claude', env: {}, spawn: fake.spawn })],
      agent: registry.get, agentId: (_, session) => claudeAgentId(session),
      locate: id => ({ provider: 'claude-code', sessionId: id === copyId ? COPY : ORIGIN, cwd: dataDir }),
      note: registry.append,
    });
    return delivery;
  } });
  const post = async (body: Command): Promise<Receipt> => {
    const reply = await hub.call('POST', '/api/commands', body);
    assert.equal(reply.status, 200);
    return reply.body;
  };
  const send = (id: string) => post({ id, agentId: originId, type: 'instruction.send', mode: 'next_turn', text: 'Texto privado de teste', access: 'run' });
  const request = (child: FakeChild, tool: string, input: object) => {
    child.out({ type: 'control_request', request_id: 'mesmo-id', request: { subtype: 'can_use_tool', tool_name: tool, input } });
  };
  const ask = async (child: FakeChild, path = 'arquivo.txt'): Promise<NonNullable<Command['bind']>> => {
    child.out({ type: 'system', subtype: 'init', session_id: COPY });
    request(child, 'Write', { file_path: join(dataDir, path), content: 'Conteúdo privado de teste' });
    const agents: AgentSnapshot[] = (await hub.call('GET', '/api/agents')).body.agents;
    const approval = agents.find(a => a.id === copyId)?.approval;
    assert.ok(approval);
    return { requestId: approval.requestId, actionHash: approval.actionHash, decision: 'approve' };
  };
  const decide = (id: string, bind: Command['bind']) => post({ id, agentId: copyId, type: 'approval.decide', bind });
  return { ...hub, children: fake.children, send, request, ask, decide };
}

test('beta HTTP: duas abas enviam a mesma ordem e aprovam juntas, só uma ação passa', async () => {
  const dir = join(root, 'duas-abas');
  const hub = await betaHub(dir);
  try {
    const pair = await Promise.all([hub.send('ordem-duplicada'), hub.send('ordem-duplicada')]);
    assert.deepEqual(pair[0], pair[1]);
    assert.equal(hub.children.length, 1);
    const child = hub.children[0]!;
    const bind = await hub.ask(child);
    const votes = await Promise.all([hub.decide('voto-aba-1', bind), hub.decide('voto-aba-2', bind)]);
    assert.equal(votes.filter(v => v.state === 'applied').length, 1);
    assert.match(votes.find(v => v.state !== 'applied')?.reason ?? '', /não está mais aberto/);
    assert.equal(child.input.match(/"behavior":"allow"/g)?.length, 1);
    child.out({ type: 'result', subtype: 'success', is_error: false });
    child.close(0);
    assert.equal((await hub.send('ordem-duplicada')).state, 'applied');
    assert.equal(hub.children.length, 1);
  } finally { await hub.close(); }
  const again = await betaHub(dir);
  try {
    assert.equal((await again.send('ordem-duplicada')).state, 'applied');
    assert.equal(again.children.length, 0);
  } finally { await again.close(); }
});

test('beta HTTP: reinício invalida fila e aprovação, avisa nas duas conversas e impede reenvio', async () => {
  const dir = join(root, 'reinicio');
  const first = await betaHub(dir);
  let stale: NonNullable<Command['bind']>;
  try {
    await first.send('pedido-1');
    stale = await first.ask(first.children[0]!);
    assert.equal((await first.send('pedido-2')).state, 'queued');
  } finally { await first.close(); }
  const child = first.children[0]!;
  assert.match(child.input, /"behavior":"deny"/);
  assert.doesNotMatch(child.input, /"behavior":"allow"/);
  assert.deepEqual(child.signals, ['SIGTERM']);
  child.close(null);
  assert.equal(first.children.length, 1);
  const hub = await betaHub(dir);
  try {
    hub.clock.now += 120_000;
    const agents: AgentSnapshot[] = (await hub.call('GET', '/api/agents')).body.agents;
    assert.ok(agents.every(a => !a.approval));
    for (const id of [originId, copyId]) {
      const timeline = await hub.call('GET', '/api/agents/' + id + '/timeline');
      assert.match(JSON.stringify(timeline.body.events), /A central reiniciou/);
    }
    for (const id of ['pedido-1', 'pedido-2']) {
      const receipt = (await hub.call('GET', '/api/commands/' + id)).body;
      assert.equal(receipt.state, 'unconfirmed');
      assert.match(receipt.reason, /Nada foi reenviado/);
      assert.deepEqual(await hub.send(id), receipt);
    }
    assert.doesNotMatch(readFileSync(join(dir, 'receipts.sqlite'), 'utf8'), /privado de teste|arquivo\.txt|pedido-1/);
    assert.notEqual((await hub.decide('voto-velho', stale)).state, 'applied');
    assert.equal(hub.children.length, 0);
    await hub.send('pedido-3');
    const fresh = await hub.ask(hub.children[0]!);
    assert.notEqual(fresh.actionHash, stale.actionHash);
    assert.equal((await hub.decide('voto-antigo', stale)).state, 'failed');
    assert.equal((await hub.decide('voto-novo', { ...fresh, decision: 'deny' })).state, 'applied');
    assert.doesNotMatch(hub.children[0]!.input, /"behavior":"allow"/);
    hub.children[0]?.close(0);
  } finally { await hub.close(); }
});

test('beta Claude: pedidos de arquivo fora do projeto e troca de pasta por link são negados', async () => {
  const dir = join(root, 'pasta');
  const outside = join(root, 'pasta-vizinha');
  mkdirSync(outside);
  writeFileSync(join(outside, 'a.txt'), 'intacto');
  const hub = await betaHub(dir);
  try {
    await hub.send('pedido-pasta');
    const child = hub.children[0]!;
    const link = join(dir, 'atalho');
    symlinkSync(outside, link, 'junction');
    child.out({ type: 'system', subtype: 'init', session_id: COPY });
    for (const path of [join(outside, 'a.txt'), '../pasta-vizinha/a.txt', join(link, 'novo.txt')]) {
      for (const tool of ['Write', 'Edit', 'Read']) {
        const mark = child.input.length;
        const fields = tool === 'Edit' ? { old_string: 'antes', new_string: 'depois' } : tool === 'Write' ? { content: 'teste' } : {};
        hub.request(child, tool, { file_path: path, ...fields });
        assert.match(child.input.slice(mark), /"behavior":"deny"/);
      }
    }
    hub.request(child, 'Grep', { path: outside, pattern: 'teste' });
    hub.request(child, 'Glob', { path: '.', pattern: '../pasta-vizinha/*' });
    hub.request(child, 'Grep', { pattern: 'teste', glob: '../pasta-vizinha/*' });
    const bind = await hub.ask(child, 'destino/a.txt');
    symlinkSync(outside, join(dir, 'destino'), 'junction');
    const decision = await hub.decide('decide-link', bind);
    assert.equal(decision.state, 'failed');
    assert.match(decision.reason ?? '', /caminho mudou/);
    assert.equal(child.input.match(/"behavior":"deny"/g)?.length, 13);
    assert.doesNotMatch(child.input, /"behavior":"allow"/);
    assert.equal(readFileSync(join(outside, 'a.txt'), 'utf8'), 'intacto');
    child.close(0);
  } finally { await hub.close(); }
});

test('beta HTTP: falha nos recibos bloqueia o envio, mas mantém a consulta aos agentes', async () => {
  const dir = join(root, 'recibos-indisponiveis');
  mkdirSync(dir);
  writeFileSync(join(dir, 'receipts.sqlite'), 'arquivo inválido para o teste');
  const hub = await betaHub(dir);
  try {
    assert.equal((await hub.call('GET', '/api/agents')).status, 200);
    const result = await hub.call('POST', '/api/commands', {
      id: 'pedido-quebrado', agentId: originId, type: 'instruction.send', text: 'Resumo',
    });
    assert.equal(result.status, 503);
    assert.match(JSON.stringify(result.body), /recibos/);
    assert.equal(hub.children.length, 0);
  } finally { await hub.close(); }
});

test('reinício: recupera a fila na ordem, sem repetir o turno iniciado, e conserva as decisões', async () => {
  const dir = join(root, 'retomar');
  const first = await betaHub(dir);
  let stale: NonNullable<Command['bind']>;
  try {
    await first.send('inicial');
    stale = await first.ask(first.children[0]!);
    await first.send('retomar-01');
    await first.send('retomar-02');
  } finally { await first.close(); }
  const next = await betaHub(dir);
  try {
    const rows = (await next.call('GET', '/api/queue')).body.queue;
    assert.deepEqual(rows.map((r: Command) => r.id), ['retomar-01', 'retomar-02']);
    assert.equal(rows[0].text, 'Texto privado de teste');
    assert.match((await next.decide('voto-expirado', stale)).reason ?? '', /vencido/);
    assert.equal((await next.call('POST', '/api/queue/retomar-02/resume', {})).status, 409);
    assert.equal(next.children.length, 0);
    const pair = await Promise.all([1, 2].map(() => next.call('POST', '/api/queue/retomar-01/resume', {})));
    assert.deepEqual(pair.map(r => r.status).sort(), [200, 409]);
    assert.equal(next.children.length, 1);
    assert.match(next.children[0]!.input, /Texto privado de teste/);
    assert.equal((await next.call('POST', '/api/queue/retomar-02/cancel', {})).body.state, 'cancelled');
    assert.deepEqual((await next.call('GET', '/api/queue')).body.queue, []);
  } finally { await next.close(); }
  const last = await betaHub(dir);
  try {
    assert.deepEqual((await last.call('GET', '/api/queue')).body.queue, []);
    assert.equal((await last.send('retomar-02')).state, 'cancelled');
    assert.equal((await last.send('retomar-01')).state, 'unconfirmed');
    assert.equal((await last.send('voto-expirado')).state, 'rejected');
    assert.equal(last.children.length, 0);
  } finally { await last.close(); }
});

test('reinício: o tempo desligado conta para o vencimento original da fila', async () => {
  const dir = join(root, 'prazo-fila');
  const first = await betaHub(dir);
  try {
    await first.send('inicial');
    await first.send('vencer');
  } finally { await first.close(); }
  const next = await betaHub(dir);
  try {
    next.clock.now += QUEUE_MS;
    assert.deepEqual((await next.call('GET', '/api/queue')).body.queue, []);
    const receipt = await next.send('vencer');
    assert.equal(receipt.state, 'expired');
    assert.deepEqual(receipt.history.map(e => e.state), ['accepted', 'queued', 'unconfirmed', 'expired']);
    assert.equal(next.children.length, 0);
  } finally { await next.close(); }
});

async function mobile(hub: Awaited<ReturnType<typeof betaHub>>, path: string, token?: string, body?: unknown) {
  const response = await fetch('http://127.0.0.1:' + hub.remotePort + '/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() as { token: string; id: string; state: string } };
}

test('aparelhos: sem porta por padrão, código temporário, cinco tentativas, perfil só leitura e revogação persistente', async () => {
  const dir = join(root, 'remoto');
  let hub = await betaHub(dir);
  assert.equal((await hub.call('GET', '/api/remote/devices')).status, 404);
  await hub.close();
  hub = await betaHub(dir, true);
  const issue = async () => (await hub.call('POST', '/api/remote/invite', { level: 'view' })).body;
  try {
    assert.equal((await mobile(hub, 'agents')).status, 403);
    const old = await issue();
    hub.clock.now += 120_000;
    assert.equal((await mobile(hub, 'pair', undefined, old)).status, 403);
    const locked = await issue();
    for (let i = 0; i < 5; i++) assert.equal((await mobile(hub, 'pair', undefined, { code: 'errado' })).status, 403);
    assert.equal((await mobile(hub, 'pair', undefined, locked)).status, 403);
    const invite = await issue();
    const { token, id } = (await mobile(hub, 'pair', undefined, { ...invite, level: 'command' })).body;
    assert.equal((await mobile(hub, 'pair', undefined, invite)).status, 403);
    assert.equal((await mobile(hub, 'agents', token)).status, 200);
    assert.equal((await mobile(hub, 'commands', token, { type: 'instruction.send', id: 'ordem01', agentId: originId, text: 'teste' })).status, 403);
    for (const path of ['remote/devices', 'openbot/agents', 'queue', 'building']) assert.equal((await mobile(hub, path, token)).status, 403);
    await hub.close();
    hub = await betaHub(dir, true);
    assert.equal((await mobile(hub, 'agents', token)).status, 200);
    assert.equal((await hub.call('POST', '/api/remote/revoke', { id })).status, 200);
    assert.equal((await mobile(hub, 'agents', token)).status, 403);
    const audit = readFileSync(join(dir, 'remote.jsonl'), 'utf8');
    assert.ok(audit.includes(id) && audit.includes('revoke'));
    assert.ok(!audit.includes(token) && !audit.includes(invite.code));
    assert.ok(!readFileSync(join(dir, 'devices.sqlite')).includes(token));
  } finally { await hub.close(); }
});

test('aparelhos: conversa sem edição e decisão presa ao aparelho, prazo, pedido exato e segundo canal local', async () => {
  const dir = join(root, 'aparelho-controle');
  const hub = await betaHub(dir, true);
  const pair = async (level: string) => {
    const invite = await hub.call('POST', '/api/remote/invite', { level });
    return (await mobile(hub, 'pair', undefined, invite.body)).body;
  };
  try {
    const chat = await pair('chat');
    const control = await pair('command');
    const send = { id: 'ordem-001', type: 'instruction.send', text: 'Conversa privada', agentId: originId };
    assert.equal((await mobile(hub, 'commands', chat.token, { ...send, access: 'run' })).status, 403);
    assert.equal((await mobile(hub, 'commands', chat.token, send)).body.state, 'accepted');
    assert.equal((await mobile(hub, 'commands', chat.token, send)).body.state, 'accepted');
    assert.equal(hub.children.length, 1);
    assert.equal((await mobile(hub, 'commands/' + send.id, chat.token)).body.state, 'accepted');
    assert.equal((await mobile(hub, 'commands/' + send.id, control.token)).status, 404);
    const first = hub.children[0]!;
    first.out({ type: 'system', subtype: 'init', session_id: COPY });
    first.out({ type: 'result', subtype: 'success' });
    first.close(0);
    await hub.send('pedido-controle');
    const child = hub.children[1]!;
    const bind = await hub.ask(child);
    const vote = { type: 'approval.decide', id: 'voto-001', agentId: copyId, bind };
    assert.equal((await mobile(hub, 'commands', chat.token, vote)).status, 403);
    const confirm = async () => {
      assert.equal((await mobile(hub, 'commands', control.token, vote)).status, 202);
      const { id } = (await hub.call('GET', '/api/remote/devices')).body.pending[0];
      return { id, actionHash: bind.actionHash, decision: bind.decision };
    };
    const old = await confirm();
    hub.clock.now += 60_000;
    assert.equal((await hub.call('POST', '/api/remote/confirm', old)).status, 403);
    assert.equal((await hub.call('POST', '/api/remote/confirm', { ...await confirm(), decision: 'deny' })).status, 403);
    const current = await confirm();
    assert.equal((await mobile(hub, 'remote/confirm', control.token, current)).status, 403);
    assert.doesNotMatch(child.input, /"behavior":"allow"/);
    assert.equal((await hub.call('POST', '/api/remote/confirm', current)).body.state, 'applied');
    assert.equal((await hub.call('POST', '/api/remote/confirm', current)).status, 403);
    assert.equal(child.input.match(/"behavior":"allow"/g)?.length, 1);
    assert.doesNotMatch(readFileSync(join(dir, 'remote.jsonl'), 'utf8'), /Conversa privada|arquivo.txt/);
  } finally { await hub.close(); }
});

test('saída ao vivo: SSE antes do fim do turno, reconexão incremental, sem dados brutos nem pensamento', { timeout: 5000 }, async () => {
  const hub = await betaHub(join(root, 'ao-vivo'));
  const controller = new AbortController();
  try {
    await hub.send('ao-vivo');
    const child = hub.children[0]!;
    assert.ok(child.args.includes('--include-partial-messages'));
    child.out({ type: 'system', subtype: 'init', session_id: COPY });
    const path = '/api/agents/' + copyId + '/live';
    const response = await fetch('http://127.0.0.1:' + hub.port + path, { headers: { Accept: 'text/event-stream' }, signal: controller.signal });
    assert.equal(response.status, 200);
    const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
    const delta = (text: string) => child.out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text } } });
    delta('Preparando a revisão sk-ant-priv');
    delta('ado123456789 e continuando com os testes do projeto. ');
    let stream = '';
    while (!stream.includes('continuando')) stream += (await reader.read()).value;
    assert.match(stream, /Preparando a revisão/);
    assert.doesNotMatch(stream, /sk-ant-|privado|123456789/);
    controller.abort();
    const cursor = (await hub.call('GET', path)).body.next;
    child.err('erro privado');
    child.out({ type: 'assistant', message: { content: [
      { type: 'thinking', thinking: 'pensamento privado' }, { type: 'text', text: 'Conferi senha=privado' },
      { type: 'tool_use', name: 'Bash', input: { command: 'echo --token privado' } },
    ] } });
    child.out({ type: 'user', message: { content: [{ type: 'tool_result', content: 'api_key=privado' }] } });
    const page = (await hub.call('GET', path + '?after=' + cursor)).body;
    assert.deepEqual(page.events.map((e: TimelineEvent) => e.kind), ['message.agent', 'terminal', 'tool.result']);
    assert.doesNotMatch(JSON.stringify(page), /privado|pensamento/);
    assert.match(JSON.stringify(page), /oculto/);
    assert.equal((await hub.call('GET', path + '?after=' + page.next)).body.events.length, 0);
    assert.equal((await hub.call('GET', path + '?after=999')).body.reset, true);
    assert.equal((await hub.call('GET', path + '?after=-1')).status, 400);
  } finally { controller.abort(); await hub.close(); }
});

test('saída ao vivo Codex: início do comando, resultado e mensagem, sem raciocínio', () => {
  const fake = fakeSpawn();
  const runner = codexTalker({ bin: '/teste/codex', env: {}, spawn: fake.spawn });
  const events: [string, string][] = [];
  runner.start({ sessionId: ORIGIN, cwd: root, copy: true, access: 'talk', text: 'Teste' },
    { ...watch().events, output: (kind, text) => events.push([kind, text]) });
  const child = fake.children[0]!;
  child.out({ type: 'item.started', item: { type: 'command_execution', command: 'ls' } });
  child.out({ type: 'item.completed', item: { type: 'command_execution', aggregated_output: 'senha=privado' } });
  child.out({ type: 'item.completed', item: { type: 'reasoning', text: 'privado' } });
  child.out({ type: 'item.completed', item: { type: 'agent_message', text: 'Olá!' } });
  assert.deepEqual(events, [['terminal', '$ ls'], ['tool.result', 'senha=[oculto]'], ['message.agent', 'Olá!']]);
  child.close(0);
});

test('atualização: importa os recibos mínimos antigos sem repetir uma entrega nem inventar o texto perdido', async () => {
  const dir = join(root, 'migracao');
  mkdirSync(dir);
  const old = new DatabaseSync(join(dir, 'receipts.sqlite'));
  old.exec(`CREATE TABLE instructions (
    key TEXT PRIMARY KEY, agent TEXT NOT NULL, target TEXT,
    state TEXT NOT NULL, at INTEGER NOT NULL, interrupted INTEGER NOT NULL DEFAULT 0
  ) WITHOUT ROWID`);
  for (const state of ['applied', 'queued']) {
    const key = createHash('sha256').update('antigo-' + state).digest('hex');
    old.prepare('INSERT INTO instructions VALUES (?,?,?,?,?,0)').run(key, originId, copyId, state, 100);
  }
  old.close();
  const hub = await betaHub(dir);
  try {
    assert.equal((await hub.send('antigo-applied')).state, 'applied');
    const receipt = await hub.send('antigo-queued');
    assert.equal(receipt.state, 'unconfirmed');
    assert.deepEqual(receipt.history.map(h => h.state), ['queued', 'unconfirmed']);
    assert.deepEqual((await hub.call('GET', '/api/queue')).body.queue, []);
    assert.equal(hub.children.length, 0);
  } finally { await hub.close(); }
});

test('fila: chave ausente não é recriada, texto ocultado só permite descarte', async () => {
  const dir = join(root, 'sem-chave');
  const key = join(dir, 'receipts.sqlite.key');
  const first = await betaHub(dir);
  try {
    await first.send('origem');
    await first.ask(first.children[0]!);
    const reply = await first.call('POST', '/api/commands', {
      id: 'sensivel', agentId: originId, type: 'instruction.send', mode: 'next_turn', text: 'senha=privada',
    });
    assert.equal(reply.body.state, 'queued');
  } finally { await first.close(); }
  renameSync(key, key + '.bak');
  const hub = await betaHub(dir);
  try {
    assert.equal((await hub.call('GET', '/api/queue')).status, 503);
    assert.equal((await hub.call('POST', '/api/queue/sensivel/resume', {})).status, 503);
    assert.equal(existsSync(key), false);
    renameSync(key + '.bak', key);
    const [view] = (await hub.call('GET', '/api/queue')).body.queue;
    assert.equal(view.canResume, false);
    assert.equal(view.text, 'senha=[oculto]');
    assert.equal((await hub.call('POST', '/api/queue/sensivel/resume', {})).status, 409);
    assert.equal((await hub.call('POST', '/api/queue/sensivel/cancel', {})).body.state, 'cancelled');
    assert.equal(hub.children.length, 0);
  } finally { await hub.close(); }
});

test('ferramentas da 2.x: procurar nas pastas de binários só depois do PATH e das instalações usuais', () => {
  const home = join(root, 'home-ferramentas');
  const local = join(home, '.local', 'bin');
  const system = join(home, 'path');
  const first = join(home, 'Claude Code', 'current', 'bin');
  const second = join(home, 'codex', 'current', 'bin');
  for (const dir of [local, system, first, second]) mkdirSync(dir, { recursive: true });
  const env = { PATH: system, AIOFFICE_V3_TOOL_DIRS: ['', join(home, 'ausente'), first, second, ''].join(delimiter) };
  const add = (dir: string, name: string) => {
    const path = join(dir, name + (process.platform === 'win32' ? '.exe' : ''));
    writeFileSync(path, 'teste', { mode: 0o755 });
    return path;
  };
  const claude = add(first, 'claude');
  const codex = add(second, 'codex');
  assert.equal(findClaude({ PATH: '' }, home), undefined);
  assert.equal(findClaude(env, home), claude);
  assert.equal(findCodex(env, home), codex);
  const earlier = add(first, 'codex');
  assert.equal(findCodex(env, home), earlier);
  const installed = add(local, 'claude');
  assert.equal(findClaude(env, home), installed);
  const preferred = add(system, 'claude');
  assert.equal(findClaude(env, home), preferred);
});
