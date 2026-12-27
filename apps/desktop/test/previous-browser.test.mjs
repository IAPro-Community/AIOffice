import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import test from 'node:test';
import {
  AGENT_ORDER_KEY, carryMarkerFile, HABITS_KEY, PREVIOUS_KEYS, previousPorts, projectIdOf, readResult, readScript, ROOM_ORDER_KEY,
  translatePrevious, WALLETS_KEY, writeScript,
} from '../previous-browser.mjs';
import { projectOf } from '../../hub/src/agents/project.ts';

const LOJA = '/home/pessoa/projetos/Loja';
const SITE = '/home/pessoa/projetos/Site';
const agents = [
  { id: 'cc_aaaa', name: 'João', projectId: projectIdOf(LOJA), key: { provider: 'claude-code', session: 'aaaa-1111' } },
  { id: 'cc_bbbb', name: 'Luan', projectId: projectIdOf(SITE), key: { provider: 'claude-code', session: 'bbbb-2222' } },
  { id: 'antigravity_9f', name: 'Priscila', key: { provider: 'antigravity', session: '1234-abcd' } },
];
const characters = [{ id: 'v2_x', owner: 'cc_aaaa', name: 'Capitã Ana', seed: 1 }];

test('the 2.x port comes from its settings file, then the default, and is never the 3.x port', () => {
  assert.deepEqual(previousPorts('', 4850), [4747]);
  assert.deepEqual(previousPorts('HABBLAUD_PORT=5001\n', 4850), [5001, 4747]);
  assert.deepEqual(previousPorts('# x\r\nOUTRA=1\r\n  HABBLAUD_PORT = "5002" \r\n', 4850), [5002, 4747]);
  assert.deepEqual(previousPorts('HABBLAUD_PORT=4747', 4850), [4747]);
  assert.deepEqual(previousPorts('HABBLAUD_PORT=4850', 4850), [4747]);
  assert.deepEqual(previousPorts('HABBLAUD_PORT=99999', 4747), []);
  assert.deepEqual(previousPorts(undefined, 4850), [4747]);
});

test('the marker lives in the 3.x folder, next to the offices', () => {
  assert.equal(carryMarkerFile('/tmp/aioffice-user-data'), join(resolve('/tmp/aioffice-user-data'), 'office3', 'from-v2.json'));
});

test('a folder gets the same project code the hub gives it', () => {
  for (const folder of [LOJA, `${LOJA}/`, '/home/pessoa//projetos/./Loja', '/', '/tmp/Com Espaço/ção', 'C:\\Users\\Pessoa\\Loja', 'c:/Users/Pessoa/Loja/', '\\\\servidor\\pasta\\Loja', '//servidor/pasta/Loja']) {
    const viaHub = projectOf(folder.startsWith('//') ? folder.replaceAll('/', '\\') : folder);
    assert.equal(projectIdOf(folder), viaHub.projectId, folder);
  }
  assert.equal(projectIdOf(LOJA), projectIdOf(`${LOJA}/`));
  for (const bad of ['home', 'Loja', '', undefined, 7, `/${'x'.repeat(5000)}`]) assert.equal(projectIdOf(bad), undefined);
});

test('the order of the rooms and of the agents arrives in the codes the 3.x screen uses', () => {
  const out = translatePrevious({
    'habblaud.rooms.order': JSON.stringify([SITE, LOJA, 'home', SITE, 42]),
    'habblaud.tabs.order': JSON.stringify({ [LOJA]: ['zzzz-fechada', 'aaaa-1111'], [SITE]: ['bbbb-2222', 'bbbb-2222'], home: ['1234-abcd'], '/outra': 'torto' }),
  }, { agents, characters });
  assert.deepEqual(JSON.parse(out[ROOM_ORDER_KEY]), [projectIdOf(SITE), projectIdOf(LOJA)]);
  assert.deepEqual(JSON.parse(out[AGENT_ORDER_KEY]), { [projectIdOf(LOJA)]: ['cc_aaaa'], [projectIdOf(SITE)]: ['cc_bbbb'] });
  assert.deepEqual(Object.keys(out).sort(), [AGENT_ORDER_KEY, ROOM_ORDER_KEY].sort());
});

test('the scene choices and the sounds arrive with the names the 3.x uses', () => {
  const prefs = {
    showNames: false, bubbles: 'all', liveliness: 'lively', daylight: 'night', uiPalette: 'forest', mapTheme: 'v2', theme: 'garden', holidayThemes: false,
    themeSchedule: [{ start: '06:00', theme: 'garden' }, { start: '10:00', theme: 'none' }, { start: '17:00', theme: 'sunset' }, { start: '20:00', theme: 'aurora' }],
    sound: true, sounds: { volume: 0.4, alerts: true, keys: false, elevator: true, social: false }, browserNotifications: false, sidebarOpen: true,
  };
  const out = translatePrevious({ 'habblaud:prefs': JSON.stringify(prefs) });
  assert.deepEqual(JSON.parse(out[HABITS_KEY]), {
    names: false, bubbles: 'all', liveliness: 'lively', clock: false, season: 'garden', holidays: false,
    slots: [{ start: '06:00', season: 'garden' }, { start: '10:00', season: 'none' }, { start: '17:00', season: 'sunset' }, { start: '20:00', season: 'aurora' }],
    sound: true, sounds: { volume: 0.4, alerts: true, keys: false, elevator: true, social: false },
  });
  assert.equal(JSON.parse(translatePrevious({ 'habblaud:prefs': JSON.stringify({ daylight: 'auto', sounds: { volume: 9 } }) })[HABITS_KEY]).clock, true);
  assert.equal(JSON.parse(translatePrevious({ 'habblaud:prefs': JSON.stringify({ sounds: { volume: 9 } }) })[HABITS_KEY]).sounds.volume, 1);
  assert.deepEqual(translatePrevious({ 'habblaud:prefs': JSON.stringify({ uiPalette: 'forest', themeSchedule: [{ start: 1 }] }) }), {});
});

test('each wallet finds its owner by the session in the old code, or by a name only one agent has', () => {
  const wallet = (name, coins, extra = {}) => ({ name, coins, earned: coins, wins: 0, losses: 0, vs: {}, paid: ['1|tarefa'], ledger: [{ at: 5, delta: 100, icon: '🪙', text: 'Chegou' }], createdAt: 1, seenAt: 9, ...extra });
  const out = translatePrevious({
    'habblaud.wallets.v1': JSON.stringify({ v: 1, wallets: {
      'antigravity:1234-abcd': wallet('Priscila', 135.9, { wins: 2, losses: 1, vs: { '4321': [2, 1], sumiu: [5, 5] } }),
      '4321': wallet('Capitã Ana', 80, { vs: { 'antigravity:1234-abcd': [1, 2] } }),
      '9999': wallet('Luan', 60),
      '8888': wallet('Luan', 61),
      '7777': wallet('Ninguém', 10),
      torto: { name: 'X', coins: 'muito' },
    } }),
  }, { agents, characters });
  const { v, wallets } = JSON.parse(out[WALLETS_KEY]);
  assert.equal(v, 1);
  // Dois "Luan" na 2.x: não dá para saber de quem é cada um, então nenhum vem.
  assert.deepEqual(Object.keys(wallets).sort(), ['antigravity_9f', 'cc_aaaa']);
  assert.deepEqual(wallets.antigravity_9f, { name: 'Priscila', coins: 135, earned: 135.9, wins: 2, losses: 1, vs: { cc_aaaa: [2, 1] }, paid: [], ledger: [{ at: 5, delta: 100, text: 'Chegou' }], seenAt: 9 });
  assert.deepEqual(wallets.cc_aaaa.vs, { antigravity_9f: [1, 2] });
  assert.equal(wallets.cc_aaaa.name, 'Capitã Ana');
});

test('strange or missing values bring nothing and never throw', () => {
  for (const previous of [undefined, null, {}, { 'habblaud.rooms.order': '{' }, { 'habblaud.rooms.order': '{}', 'habblaud.tabs.order': '[]', 'habblaud:prefs': '7', 'habblaud.wallets.v1': '{"v":2,"wallets":{}}' }, { 'habblaud.rooms.order': 7 }]) {
    assert.deepEqual(translatePrevious(previous, { agents: 'x', characters: null }), {});
  }
  assert.deepEqual(translatePrevious({ 'habblaud.tabs.order': JSON.stringify({ [LOJA]: ['aaaa-1111'] }) }), {});
});

test('the page scripts read only the known keys and fill only what is empty', () => {
  const memory = new Map([['habblaud:prefs', '{"sound":true}'], ['habblaud.rooms.order', '[]'], ['segredo', 'x'], [WALLETS_KEY, 'já tinha']]);
  const localStorage = { getItem: (k) => (memory.has(k) ? memory.get(k) : null), setItem: (k, v) => { memory.set(k, String(v)); } };
  const run = (code) => new Function('localStorage', `return ${code};`)(localStorage);
  const read = readResult(run(readScript()));
  assert.deepEqual(Object.keys(read).sort(), ['habblaud.rooms.order', 'habblaud:prefs']);
  assert.ok(Object.keys(read).every((key) => PREVIOUS_KEYS.includes(key)));
  assert.deepEqual(readResult('nada'), {});
  assert.deepEqual(readResult(JSON.stringify({ segredo: 'x', 'habblaud:prefs': 5 })), {});
  const written = JSON.parse(run(writeScript({ [WALLETS_KEY]: 'nova', [HABITS_KEY]: '{"sound":true}' })));
  assert.deepEqual(written, [HABITS_KEY]);
  assert.equal(memory.get(WALLETS_KEY), 'já tinha');
  assert.equal(memory.get(HABITS_KEY), '{"sound":true}');
});
