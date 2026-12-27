// O fundo da extensão de ponta a ponta, com um navegador e uma central de mentira.
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { agent, fakeChrome, fakeHub, startWorker } from './fake-hub.mjs';

const realFetch = globalThis.fetch;
afterEach(async () => {
  await wait(15);
  globalThis.fetch = realFetch;
  delete globalThis.chrome;
});

const settle = () => wait(15);
const boot = async ({ store, hub = fakeHub({ agents: [agent('cc_1')] }) } = {}) => {
  const chrome = await startWorker({ chrome: fakeChrome(store), fetch: hub.fetch });
  return { chrome, hub };
};
const say = (hub, id, text, kind = 'message.agent', extra = {}) => hub.add(id, { kind, at: Date.now(), text, ...extra });

test('chegando da 2.x: as preferências ficam, o que tinha outro formato sai', async () => {
  const preferences = { activityKinds: { respond: false, think: false }, noticesEnabled: false, includeDetails: true, connectOnStartup: false };
  const chrome = fakeChrome({
    preferences,
    aiofficeSeenIds: ['evento-antigo'],
    aiofficeFeed: [{ id: 'evento-antigo', agentId: 'agente-2x', activity: { kind: 'respond', text: 'da 2.x', at: 5 } }],
    aiofficeNotices: [{ id: 'aviso' }],
    aiofficeGap: 'Aviso antigo',
    aiofficeSnapshot: { rooms: [{ name: 'sala 2.x' }], agents: [{ id: 'agente-2x', name: 'Antigo' }] },
    aiofficePendingNotifications: [{ key: 'feed:evento-antigo', item: { id: 'evento-antigo' } }],
    deOutraCoisa: 'intocado',
  });
  chrome.alarmList.set('aioffice-native-reconnect', { name: 'aioffice-native-reconnect' });
  const hub = fakeHub({ agents: [agent('cc_1')] });
  await startWorker({ chrome, fetch: hub.fetch });

  const state = await chrome.ask({ type: 'getState' });
  assert.deepEqual(state.feed, []);
  assert.deepEqual(state.snapshot.agents, []);
  assert.equal(state.state.gap, undefined);
  assert.deepEqual(chrome.store.preferences, preferences);
  assert.equal(chrome.store.deOutraCoisa, 'intocado');
  assert.equal(chrome.store.aiofficeDataVersion, 3);
  for (const key of ['aiofficeSeenIds', 'aiofficeFeed', 'aiofficeNotices', 'aiofficeGap', 'aiofficeSnapshot', 'aiofficePendingNotifications']) {
    assert.equal(key in chrome.store, false, key);
  }
  assert.equal(chrome.alarmList.has('aioffice-native-reconnect'), false);

  // A preferência da 2.x continua valendo na 3.x: "Resposta" estava desligada.
  await chrome.ask({ type: 'sync' });
  say(hub, 'cc_1', 'resposta');
  say(hub, 'cc_1', 'Quebrou', 'error');
  await chrome.ask({ type: 'sync' });
  assert.deepEqual(chrome.shown.map((n) => n.title), ['Claude · cc_1 · Erro']);
  assert.match(chrome.shown[0].message, /Quebrou/, 'detalhes ligados na 2.x seguem ligados');
});

test('leitura: guarda o feed, desenha o escritório e só avisa o que é novo', async () => {
  const { chrome, hub } = await boot();
  say(hub, 'cc_1', 'antes de abrir o painel');
  const first = await chrome.ask({ type: 'sync' });
  assert.equal(first.state.state, 'ready');
  assert.equal(first.state.version, '3.0.0');
  assert.equal(first.port, 4850);
  assert.equal(first.userPort, null);
  assert.deepEqual(first.feed.map((item) => item.activity.text), ['antes de abrir o painel']);
  assert.equal(first.snapshot.agents[0].name, 'Claude · cc_1');
  assert.deepEqual(chrome.shown, [], 'o que já existia não vira notificação');

  say(hub, 'cc_1', 'Posso apagar a pasta?', 'status', { status: 'waiting_user' });
  say(hub, 'cc_1', 'npm test', 'terminal');
  const second = await chrome.ask({ type: 'sync' });
  assert.equal(second.feed.length, 3);
  assert.deepEqual(chrome.shown.map((n) => [n.title, n.requireInteraction, n.message]), [
    ['Claude · cc_1 · Pergunta', true, 'loja · Pergunta'],
    ['Claude · cc_1 · Comando', false, 'loja · Comando'],
  ]);
  assert.ok(chrome.shown.every((n) => n.id.startsWith('aioffice-feed-cc_1#') && n.iconUrl === 'icon-128.png'));

  await chrome.ask({ type: 'sync' });
  assert.equal(chrome.shown.length, 2, 'ler de novo não repete aviso');
  assert.equal(chrome.store.aiofficeFeed.length, 3);
  assert.deepEqual(chrome.store.aiofficeCursors.cc_1.seq, 3);
  assert.equal(chrome.store.aiofficeSnapshot.agents.length, 1);
  assert.deepEqual(chrome.store.aiofficePendingNotifications, []);
  const kinds = chrome.sent.map((message) => message.type);
  assert.ok(kinds.includes('status') && kinds.includes('snapshot') && kinds.includes('feed'));
  assert.ok(chrome.sent.every((message) => message.channel === 'aioffice-host'));
});

test('o navegador reabre: continua de onde parou, sem repetir avisos', async () => {
  const hub = fakeHub({ agents: [agent('cc_1')] });
  const first = await boot({ hub });
  await first.chrome.ask({ type: 'sync' });
  say(hub, 'cc_1', 'um');
  await first.chrome.ask({ type: 'sync' });
  assert.equal(first.chrome.shown.length, 1);
  await settle();

  const second = await boot({ hub, store: first.chrome.store });
  const restored = await second.chrome.ask({ type: 'getState' });
  assert.deepEqual(restored.feed.map((item) => item.activity.text), ['um']);
  assert.equal(restored.snapshot.agents.length, 1);
  say(hub, 'cc_1', 'dois');
  const next = await second.chrome.ask({ type: 'sync' });
  assert.deepEqual(next.feed.map((item) => item.activity.text), ['dois', 'um']);
  assert.deepEqual(second.chrome.shown.map((n) => n.title), ['Claude · cc_1 · Resposta']);
  assert.notEqual(second.chrome.shown[0].id, first.chrome.shown[0].id);
});

test('aplicativo fechado e depois aberto em outra porta: o painel acha sozinho', async () => {
  const hub = fakeHub({ agents: [agent('cc_1')] });
  hub.mode = 'down';
  const { chrome } = await boot({ hub });
  const closed = await chrome.ask({ type: 'sync' });
  assert.deepEqual([closed.state.state, closed.state.errorCode], ['stopped', 'app-closed']);
  assert.deepEqual((await chrome.ask({ type: 'open' })), { ok: false, error: 'Abra o aplicativo AIOffice neste computador primeiro.' });
  assert.deepEqual([...new Set(hub.requests.map((r) => r.port))].sort(), [4850, 4851, 4852, 4853, 4854, 4855, 4856, 4857, 4858, 4859]);

  hub.mode = 'up';
  hub.port = 4853;
  const scans = hub.requests.length;
  const soon = await chrome.ask({ type: 'sync' });
  assert.equal(soon.state.state, 'stopped', 'a procura nas outras portas espera alguns segundos entre uma e outra');
  assert.equal(hub.requests.length, scans + 1);
});

test('porta: a última que funcionou é lembrada e a procura cobre a faixa do aplicativo', async () => {
  const hub = fakeHub({ port: 4853, agents: [agent('cc_1')] });
  const { chrome } = await boot({ hub });
  const found = await chrome.ask({ type: 'sync' });
  assert.deepEqual([found.state.state, found.port, found.state.port], ['ready', 4853, 4853]);
  assert.equal(chrome.store.aiofficeLastPort, 4853);
  await settle();

  const again = await boot({ hub, store: chrome.store });
  hub.requests.length = 0;
  await again.chrome.ask({ type: 'sync' });
  assert.deepEqual([...new Set(hub.requests.map((r) => r.port))], [4853], 'vai direto na porta lembrada');
});

test('porta escolhida pelo usuário: vale só ela, e em branco volta ao automático', async () => {
  const hub = fakeHub({ port: 6001, agents: [agent('cc_1')] });
  const { chrome } = await boot({ hub });
  for (const port of ['abc', 80, 70000, '48 50']) {
    const refused = await chrome.ask({ type: 'savePort', port });
    assert.equal(refused.ok, false);
    assert.match(refused.error, /entre 1024 e 65535/);
  }
  assert.equal('aiofficePort' in chrome.store, false);

  const saved = await chrome.ask({ type: 'savePort', port: '6001' });
  assert.deepEqual([saved.ok, saved.state.state, saved.port, saved.userPort], [true, 'ready', 6001, 6001]);
  assert.equal(chrome.store.aiofficePort, 6001);

  hub.mode = 'down';
  hub.requests.length = 0;
  const lost = await chrome.ask({ type: 'sync' });
  assert.equal(lost.state.errorCode, 'app-closed');
  assert.deepEqual([...new Set(hub.requests.map((r) => r.port))], [6001], 'com porta fixa não há procura');

  hub.mode = 'up';
  hub.port = 4850;
  const auto = await chrome.ask({ type: 'savePort', port: '' });
  assert.deepEqual([auto.ok, auto.state.state, auto.port, auto.userPort], [true, 'ready', 4850, null]);
  assert.equal('aiofficePort' in chrome.store, false);
});

test('outro programa na porta e aplicativo antigo: o painel explica', async () => {
  const hub = fakeHub();
  hub.mode = 'foreign';
  const { chrome } = await boot({ hub });
  const foreign = await chrome.ask({ type: 'sync' });
  assert.deepEqual([foreign.state.state, foreign.state.errorCode], ['error', 'not-aioffice']);
  hub.mode = 'up';
  hub.version = '2.4.7';
  const old = await chrome.ask({ type: 'sync' });
  assert.deepEqual([old.state.state, old.state.errorCode], ['error', 'app-old']);
  assert.match(old.state.message, /AIOffice 3/);
});

test('instrução e conversa: passam pela central e voltam com a resposta dela', async () => {
  const { chrome, hub } = await boot();
  say(hub, 'cc_1', 'olá');
  await chrome.ask({ type: 'sync' });

  const opened = await chrome.ask({ type: 'terminalOpen', agentId: 'cc_1' });
  assert.deepEqual([opened.ok, opened.entries, opened.next], [true, [{ kind: 'assistant', text: 'olá' }], 1]);
  say(hub, 'cc_1', 'mais', 'message.user');
  assert.deepEqual(await chrome.ask({ type: 'terminalPoll', agentId: 'cc_1', after: 1 }), { ok: true, entries: [{ kind: 'user', text: 'mais' }], next: 2 });
  assert.equal((await chrome.ask({ type: 'terminalOpen', agentId: 'sumiu' })).ok, false);

  const sent = await chrome.ask({ type: 'agentMessage', requestId: 'b7c1f0c2-0f6e-4e55-9d3e-2f1f5f0f8a11', agentId: 'cc_1', text: 'Arruma o botão' });
  assert.deepEqual(sent, { ok: true, message: 'Instrução recebida pelo AIOffice.' });
  assert.deepEqual(hub.commands, [{ id: 'b7c1f0c2-0f6e-4e55-9d3e-2f1f5f0f8a11', type: 'instruction.send', agentId: 'cc_1', mode: 'now', text: 'Arruma o botão' }]);
  const post = hub.requests.find((r) => r.method === 'POST');
  assert.deepEqual(post.headers, { 'Content-Type': 'application/json' });
  await settle();

  hub.mode = 'down';
  assert.deepEqual(await chrome.ask({ type: 'terminalPoll', agentId: 'cc_1', after: 2 }), { ok: false, error: 'O AIOffice não está aberto neste computador.' });
  assert.equal((await chrome.ask({ type: 'agentMessage', requestId: 'pedido-000002', agentId: 'cc_1', text: 'oi' })).ok, false);
  assert.equal(hub.commands.length, 1);
});

test('abrir o AIOffice: usa a aba que já existe ou abre uma nova na porta certa', async () => {
  const hub = fakeHub({ port: 4852, agents: [agent('cc_1')] });
  const { chrome } = await boot({ hub });
  await chrome.ask({ type: 'sync' });
  assert.deepEqual(await chrome.ask({ type: 'open' }), { ok: true });
  assert.deepEqual(chrome.created, [{ url: 'http://127.0.0.1:4852/' }]);

  chrome.tabList.push({ id: 7, windowId: 3, url: 'http://127.0.0.1:4850/' }, { id: 8, windowId: 4, url: 'http://127.0.0.1:4852/#sala' });
  assert.deepEqual(await chrome.ask({ type: 'open' }), { ok: true, reused: true });
  assert.deepEqual(chrome.focused, [{ tab: 8, active: true }, { window: 4, focused: true }]);
  assert.equal(chrome.created.length, 1);
});

test('avisos com o painel fechado: o despertador segue a preferência', async () => {
  const { chrome, hub } = await boot();
  chrome.runtime.onInstalled.listeners[0]();
  await settle();
  assert.deepEqual(chrome.alarmList.get('aioffice-sync'), { name: 'aioffice-sync', periodInMinutes: 0.5 });
  assert.equal(hub.requests.length > 0, true, 'ao instalar já faz a primeira leitura');

  say(hub, 'cc_1', 'com o painel fechado');
  chrome.alarms.onAlarm.listeners[0]({ name: 'aioffice-sync' });
  await settle();
  assert.equal(chrome.shown.length, 1);

  const saved = await chrome.ask({ type: 'savePreferences', preferences: { connectOnStartup: false, activityKinds: { run: false } } });
  assert.equal(saved.ok, true);
  assert.equal(saved.preferences.connectOnStartup, false);
  assert.equal(saved.preferences.activityKinds.run, false);
  assert.equal(saved.preferences.activityKinds.ask, true);
  assert.equal(chrome.alarmList.has('aioffice-sync'), false);

  chrome.alarmList.set('aioffice-sync', { name: 'aioffice-sync' });
  const before = hub.requests.length;
  chrome.alarms.onAlarm.listeners[0]({ name: 'aioffice-sync' });
  await settle();
  assert.equal(hub.requests.length, before, 'com a preferência desligada, o despertador não lê nada');
  assert.equal(chrome.alarmList.has('aioffice-sync'), false);

  chrome.runtime.onStartup.listeners[0]();
  await settle();
  assert.equal(hub.requests.length, before);
  await chrome.ask({ type: 'savePreferences', preferences: { connectOnStartup: true } });
  assert.equal(chrome.alarmList.has('aioffice-sync'), true);
});

test('notificação que o sistema recusa fica na fila e sai na tentativa seguinte', async () => {
  const { chrome, hub } = await boot();
  await chrome.ask({ type: 'sync' });
  chrome.notificationFails = true;
  say(hub, 'cc_1', 'Quebrou', 'error');
  await chrome.ask({ type: 'sync' });
  assert.equal(chrome.shown.length, 0);
  assert.equal(chrome.store.aiofficePendingNotifications.length, 1);
  assert.deepEqual(chrome.alarmList.get('aioffice-notification-retry'), { name: 'aioffice-notification-retry', delayInMinutes: 1 });

  chrome.notificationFails = false;
  chrome.alarms.onAlarm.listeners[0]({ name: 'aioffice-notification-retry' });
  await settle();
  assert.deepEqual(chrome.shown.map((n) => [n.title, n.priority, n.requireInteraction]), [['Claude · cc_1 · Erro', 2, true]]);
  assert.deepEqual(chrome.store.aiofficePendingNotifications, []);
  assert.equal(chrome.alarmList.has('aioffice-notification-retry'), false);
});

test('central reiniciada: o painel avisa o buraco uma vez, não repete nada e o usuário dispensa', async () => {
  const { chrome, hub } = await boot();
  const at = Date.now() - 30_000;
  hub.add('cc_1', { kind: 'message.agent', at, text: 'um' });
  hub.add('cc_1', { kind: 'message.agent', at: at + 1, text: 'dois' });
  await chrome.ask({ type: 'sync' });
  hub.add('cc_1', { kind: 'error', at: at + 2, text: 'Quebrou' });
  await chrome.ask({ type: 'sync' });
  assert.equal(chrome.shown.length, 1);

  // A central reabre e relê só o fim da conversa, numa contagem nova, e chega um evento de agora.
  hub.restart();
  hub.add('cc_1', { kind: 'error', at: at + 2, text: 'Quebrou' });
  hub.add('cc_1', { kind: 'message.user', at: Date.now(), text: 'pedido novo' });
  const after = await chrome.ask({ type: 'sync' });
  assert.match(after.state.gap, /parte do histórico não aparece/);
  assert.equal(chrome.store.aiofficeGap, after.state.gap);
  assert.deepEqual(after.feed.map((item) => item.activity.text), ['pedido novo', 'Quebrou', 'dois', 'um'], 'nada repete no feed');
  assert.deepEqual(chrome.shown.map((n) => n.title), ['Claude · cc_1 · Erro', 'Claude · cc_1 · Nova instrução'], 'o erro relido não avisa de novo');
  assert.equal(chrome.sent.filter((message) => message.type === 'gap').length, 1);

  assert.deepEqual(await chrome.ask({ type: 'clearGap' }), { ok: true });
  assert.equal('aiofficeGap' in chrome.store, false);
  assert.equal((await chrome.ask({ type: 'getState' })).state.gap, undefined);
  assert.equal(chrome.sent.at(-1).type, 'gap-cleared');
});

test('sem ajudante neste computador: nada muda, e o painel fica sabendo', async () => {
  const hub = fakeHub({ agents: [agent('cc_1')] });
  hub.mode = 'down';
  const { chrome } = await boot({ hub });
  const closed = await chrome.ask({ type: 'connect', startIfStopped: true });
  assert.deepEqual([closed.state.state, closed.state.errorCode, closed.host], ['stopped', 'app-closed', 'missing']);
  assert.deepEqual(chrome.nativeCalls.map((c) => [c.name, c.v, c.action, c.startIfStopped]), [['com.iapro.aioffice', 1, 'connect', true]]);
  assert.equal(chrome.store.aiofficeHost, 'missing');
  assert.deepEqual(await chrome.ask({ type: 'stop' }), { ok: false, error: 'Neste computador, feche o AIOffice pelo próprio aplicativo.' });
  assert.deepEqual(await chrome.ask({ type: 'open' }), { ok: false, error: 'Abra o aplicativo AIOffice neste computador primeiro.' });
  assert.equal(chrome.nativeCalls.length, 1, 'sem ajudante, o painel não fica chamando de novo a cada clique');
  assert.equal(chrome.nativeOpen, 0);

  // Leituras periódicas e o despertador nunca chamam o ajudante: só o painel aberto ou um clique.
  await chrome.ask({ type: 'sync' });
  await chrome.ask({ type: 'connect' });
  chrome.alarms.onAlarm.listeners[0]({ name: 'aioffice-sync' });
  await settle();
  assert.equal(chrome.nativeCalls.length, 1);
});

test('com ajudante: o painel liga o AIOffice fechado em segundo plano, abre a janela e para', async () => {
  const hub = fakeHub({ port: 4851, agents: [agent('cc_1')] });
  hub.mode = 'down';
  const { chrome } = await boot({ hub });
  chrome.nativeHost = (request, reply) => {
    if (request.action === 'connect' && request.startIfStopped && hub.mode === 'down') {
      reply({ v: 1, id: request.id, type: 'status', state: 'starting', message: 'Ligando o AIOffice em segundo plano…' });
      hub.mode = 'up';
      reply({ v: 1, id: 'de-outro-pedido', type: 'status', state: 'error', final: true });
      reply({ v: 1, id: request.id, type: 'status', state: 'ready', final: true, port: 4851, started: true });
    } else if (request.action === 'stop') {
      hub.mode = 'down';
      reply({ v: 1, id: request.id, type: 'status', state: 'stopped', final: true, message: 'O AIOffice foi parado.' });
    } else {
      reply({ v: 1, id: request.id, type: 'status', state: hub.mode === 'up' ? 'ready' : 'stopped', final: true, port: 4851 });
    }
  };

  const started = await chrome.ask({ type: 'connect', startIfStopped: true });
  assert.deepEqual([started.state.state, started.host, started.port], ['ready', 'available', 4851]);
  assert.equal(chrome.sent.some((m) => m.type === 'status' && m.status.state === 'starting' && m.status.message === 'Ligando o AIOffice em segundo plano…'), true, 'o painel vê que o aplicativo está ligando');
  assert.equal(chrome.sent.some((m) => m.type === 'host' && m.host === 'available'), true);
  assert.equal(chrome.nativeOpen, 0, 'a conversa com o ajudante fecha quando ele responde');

  // Aberto: o botão traz a janela do aplicativo, em vez de abrir uma aba.
  assert.deepEqual(await chrome.ask({ type: 'open' }), { ok: true, window: true });
  assert.equal(chrome.created.length, 0);
  assert.equal(chrome.nativeCalls.at(-1).action, 'open');

  assert.deepEqual(await chrome.ask({ type: 'stop' }), { ok: true });
  const stopped = await chrome.ask({ type: 'getState' });
  assert.deepEqual([stopped.state.state, stopped.state.errorCode], ['stopped', 'app-closed']);

  // Parado de propósito: a leitura periódica não liga de novo; abrir a janela liga.
  await chrome.ask({ type: 'sync' });
  assert.equal(chrome.nativeCalls.at(-1).action, 'stop');
  chrome.nativeHost = (request, reply) => { hub.mode = 'up'; reply({ v: 1, id: request.id, type: 'status', state: 'ready', final: true, port: 4851, started: true }); };
  assert.deepEqual(await chrome.ask({ type: 'open' }), { ok: true, window: true });
  await settle();
  assert.equal((await chrome.ask({ type: 'getState' })).state.state, 'ready');
});

test('com ajudante que falha: o painel explica e não trava', async () => {
  const hub = fakeHub({ agents: [agent('cc_1')] });
  hub.mode = 'down';
  const { chrome } = await boot({ hub, store: { aiofficeDataVersion: 3, aiofficeHost: 'available' } });
  assert.equal((await chrome.ask({ type: 'getState' })).host, 'available', 'o painel lembra do ajudante entre uma abertura e outra');
  chrome.nativeHost = (request, reply) => reply({ v: 1, id: request.id, type: 'status', state: 'error', final: true, message: 'O AIOffice foi chamado, mas não respondeu a tempo.' });
  const failed = await chrome.ask({ type: 'connect', startIfStopped: true });
  assert.deepEqual([failed.state.state, failed.state.errorCode, failed.state.message], ['error', 'app-start-failed', 'O AIOffice foi chamado, mas não respondeu a tempo.']);
  assert.deepEqual(await chrome.ask({ type: 'open' }), { ok: false, error: 'O AIOffice foi chamado, mas não respondeu a tempo.' });

  // O ajudante sumiu (aplicativo desinstalado): volta ao comportamento sem ajudante.
  chrome.nativeHost = (_request, _reply, drop) => drop('Native host has exited.');
  const gone = await chrome.ask({ type: 'connect', startIfStopped: true });
  assert.deepEqual([gone.state.errorCode, gone.host], ['app-closed', 'missing']);
});

test('mensagens: as do próprio fundo são ignoradas e as desconhecidas são recusadas', async () => {
  const { chrome } = await boot();
  const [listener] = chrome.runtime.onMessage.listeners;
  assert.equal(listener({ channel: 'aioffice-host', type: 'status' }, {}, () => assert.fail('não deveria responder')), false);
  assert.deepEqual(await chrome.ask({ type: 'apagarTudo' }), { ok: false, error: 'Ação desconhecida.' });
  assert.deepEqual(await chrome.ask(null), { ok: false, error: 'Ação desconhecida.' });

  chrome.notifications.onClicked.listeners[0]();
  chrome.action.onClicked.listeners[0]({ windowId: 5 });
  assert.deepEqual(chrome.sidePanel.opened, [{ windowId: 1 }, { windowId: 5 }]);
});

test('marca de versão: o fundo diz qual é e libera uma nova troca de fundo antigo', async () => {
  const { readFile } = await import('node:fs/promises');
  const manifest = JSON.parse(await readFile(new URL('../manifest.json', import.meta.url), 'utf8'));
  const { chrome } = await boot({ store: { aiofficeDataVersion: 3, aiofficeReloadedFor: manifest.version, preferences: { includeDetails: true } } });

  const state = await chrome.ask({ type: 'getState' });
  assert.equal(state.build, manifest.version);
  assert.equal('aiofficeReloadedFor' in chrome.store, false);
  assert.equal(chrome.store.preferences.includeDetails, true);
});
