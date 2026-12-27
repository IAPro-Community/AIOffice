// Central de mentira para os testes: responde como a do AIOffice 3, sem rede.
// A paginação da linha do tempo copia a regra de apps/hub/src/registry.ts.

export function agent(id, extra = {}) {
  return {
    id,
    key: { provider: 'claude-code', account: 'default', agent: 'main', session: id },
    name: `Claude · ${id}`,
    provider: 'claude-code',
    projectId: 'p_loja',
    projectName: 'loja',
    status: 'idle',
    statusSince: 1,
    capabilities: ['observe', 'send_when_idle', 'queue_next_turn'],
    delivery: { via: 'copy', access: ['talk'] },
    appearanceSeed: 7,
    lastSeq: 0,
    ...extra,
  };
}

export function fakeHub({ port = 4850, version = '3.0.0', features = ['building', 'quotas', 'talk'], agents = [], accounts = [] } = {}) {
  const logs = new Map();
  const hub = {
    port,
    version,
    features,
    agents,
    accounts,
    /** 'up' responde; 'down' não responde; 'foreign' é outro programa; 'refuse' devolve 403. */
    mode: 'up',
    requests: [],
    commands: [],
    receipt: (command) => ({ commandId: command.id, state: 'accepted', at: 1, history: [] }),

    add(agentId, event) {
      const log = logs.get(agentId) ?? { events: [], lastSeq: 0 };
      logs.set(agentId, log);
      log.lastSeq += 1;
      log.events.push({ seq: log.lastSeq, agentId, ...event });
      const found = hub.agents.find((a) => a.id === agentId);
      if (found) found.lastSeq = log.lastSeq;
      return log.lastSeq;
    },

    /** A central fechou e abriu de novo: a contagem dos eventos recomeça. */
    restart() {
      logs.clear();
      for (const a of hub.agents) a.lastSeq = 0;
    },

    timeline(agentId, after, limit) {
      const log = logs.get(agentId) ?? { events: [], lastSeq: 0 };
      const first = log.events[0]?.seq ?? log.lastSeq + 1;
      const reset = after > log.lastSeq || (after > 0 && after < first - 1);
      const from = reset ? 0 : after;
      const start = Math.max(0, from - first + 1);
      const events = log.events.slice(start, start + limit);
      const last = events[events.length - 1];
      const next = last ? last.seq : reset ? log.lastSeq : after;
      return { events, next, more: next < log.lastSeq, ...(reset ? { reset: true } : {}) };
    },

    fetch: async (input, init = {}) => {
      const url = new URL(String(input));
      const method = init.method ?? 'GET';
      hub.requests.push({ method, port: Number(url.port), path: url.pathname + url.search, headers: init.headers ?? {}, body: init.body });
      if (url.hostname !== '127.0.0.1') throw new TypeError('rede proibida no teste');
      if (Number(url.port) !== hub.port || hub.mode === 'down') throw new TypeError('Failed to fetch');
      if (hub.mode === 'foreign') return new Response('<html>outro programa</html>', { status: 200 });
      const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
      if (hub.mode === 'refuse') return json(403, { error: 'Origem não autorizada.' });
      if (method === 'GET' && url.pathname === '/api/health') return json(200, { ok: true, name: 'aioffice-hub', version: hub.version, adapters: [], features: hub.features });
      if (method === 'GET' && url.pathname === '/api/agents') return json(200, { agents: hub.agents, version: 1 });
      if (method === 'GET' && url.pathname === '/api/quotas') return json(200, { accounts: hub.accounts });
      const timeline = /^\/api\/agents\/([^/]+)\/timeline$/.exec(url.pathname);
      if (method === 'GET' && timeline) {
        const id = decodeURIComponent(timeline[1]);
        if (!hub.agents.some((a) => a.id === id)) return json(404, { error: 'A central não conhece este agente.' });
        return json(200, hub.timeline(id, Number(url.searchParams.get('after')), Number(url.searchParams.get('limit'))));
      }
      if (method === 'POST' && url.pathname === '/api/commands') {
        const command = JSON.parse(init.body);
        hub.commands.push(command);
        return json(200, hub.receipt(command));
      }
      return json(404, { error: 'Não encontrado.' });
    },
  };
  return hub;
}

/** Navegador de mentira: só o que o fundo da extensão usa do `chrome`. */
export function fakeChrome(initial = {}) {
  const store = structuredClone(initial);
  const event = () => {
    const listeners = [];
    return { addListener: (fn) => listeners.push(fn), listeners };
  };
  const chrome = {
    store,
    sent: [],
    shown: [],
    alarmList: new Map(),
    tabList: [],
    created: [],
    focused: [],
    notificationFails: false,
    /**
     * Ajudante do aplicativo. Sem função aqui, o computador não tem o ajudante (como no Linux e no macOS).
     * Com função, ela recebe cada pedido e o `reply` que devolve respostas ao fundo da extensão.
     */
    nativeHost: undefined,
    nativeCalls: [],
    nativeOpen: 0,
    storage: {
      local: {
        async get(keys) {
          const names = keys === undefined || keys === null ? Object.keys(store) : typeof keys === 'string' ? [keys] : keys;
          return structuredClone(Object.fromEntries(names.filter((name) => name in store).map((name) => [name, store[name]])));
        },
        async set(values) {
          Object.assign(store, structuredClone(values));
        },
        async remove(keys) {
          for (const name of typeof keys === 'string' ? [keys] : keys) delete store[name];
        },
      },
    },
    runtime: {
      onMessage: event(),
      onInstalled: event(),
      onStartup: event(),
      sendMessage: async (message) => {
        chrome.sent.push(structuredClone(message));
      },
      lastError: undefined,
      connectNative(name) {
        const onMessage = event();
        const onDisconnect = event();
        let open = true;
        const drop = (reason) => {
          if (!open) return;
          open = false;
          chrome.nativeOpen -= 1;
          chrome.runtime.lastError = reason ? { message: reason } : undefined;
          for (const fn of onDisconnect.listeners) fn();
          chrome.runtime.lastError = undefined;
        };
        chrome.nativeOpen += 1;
        if (!chrome.nativeHost) setTimeout(() => drop('Specified native messaging host not found.'), 0);
        return {
          name,
          onMessage,
          onDisconnect,
          postMessage(request) {
            if (!open) throw new Error('Attempting to use a disconnected port object');
            chrome.nativeCalls.push({ name, ...structuredClone(request) });
            const reply = (message) => { if (open) for (const fn of onMessage.listeners) fn(structuredClone(message)); };
            if (chrome.nativeHost) setTimeout(() => chrome.nativeHost(request, reply, drop), 0);
          },
          disconnect() {
            if (!open) return;
            open = false;
            chrome.nativeOpen -= 1;
          },
        };
      },
    },
    notifications: {
      onClicked: event(),
      async create(id, options) {
        if (chrome.notificationFails) throw new Error('falha passageira');
        chrome.shown.push({ id, ...options });
        return id;
      },
    },
    alarms: {
      onAlarm: event(),
      async get(name) {
        return chrome.alarmList.get(name);
      },
      async create(name, info) {
        chrome.alarmList.set(name, { name, ...info });
      },
      async clear(name) {
        return chrome.alarmList.delete(name);
      },
    },
    tabs: {
      async query({ url }) {
        const prefix = url.replace(/\*$/, '');
        return chrome.tabList.filter((tab) => tab.url.startsWith(prefix));
      },
      async create(info) {
        chrome.created.push(info);
        return { id: 99, ...info };
      },
      async update(id, info) {
        chrome.focused.push({ tab: id, ...info });
      },
    },
    windows: {
      async update(id, info) {
        chrome.focused.push({ window: id, ...info });
      },
      getLastFocused(_options, done) {
        done({ id: 1 });
      },
    },
    sidePanel: {
      opened: [],
      async setPanelBehavior() {},
      async open(info) {
        chrome.sidePanel.opened.push(info);
      },
    },
    action: { onClicked: event() },
    /** Manda uma mensagem ao fundo como o painel faz e devolve a resposta. */
    ask(message) {
      return new Promise((resolve, reject) => {
        const [listener] = chrome.runtime.onMessage.listeners;
        if (!listener) return reject(new Error('o fundo não registrou onMessage'));
        if (listener(message, {}, resolve) !== true) resolve(undefined);
      });
    },
  };
  return chrome;
}

let load = 0;
/** Carrega uma cópia nova do fundo da extensão, com o `chrome` e o `fetch` dados. */
export async function startWorker({ chrome, fetch }) {
  globalThis.chrome = chrome;
  globalThis.fetch = fetch;
  load += 1;
  await import(`../service-worker.js?teste=${load}`);
  return chrome;
}
