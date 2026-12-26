// Fala com a central do AIOffice 3 neste computador (127.0.0.1), e só com ela.
// `fetch` é passado de fora para os testes rodarem sem rede.

export const DEFAULT_PORT = 4850;
export const MIN_MAJOR = 3;
/** Quantas portas seguidas o aplicativo tenta a partir da padrão quando ela está ocupada. */
export const PORT_SCAN = 10;

export class HubError extends Error {
  /** @param {'offline'|'foreign'|'old'|'refused'|'http'} code */
  constructor(code, message, status) {
    super(message || code);
    this.code = code;
    this.status = status;
  }
}

export function normalizePort(value) {
  const port = typeof value === 'string' && /^\d{1,5}$/.test(value.trim()) ? Number(value.trim()) : value;
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_PORT;
}

/** Porta escolhida pelo usuário, ou `undefined` para "achar sozinho". */
export function chosenPort(value) {
  const port = typeof value === 'string' && /^\d{1,5}$/.test(value.trim()) ? Number(value.trim()) : value;
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : undefined;
}

/** Onde procurar o AIOffice: primeiro a porta que funcionou por último, depois a faixa do aplicativo. */
export function candidatePorts(preferred) {
  const range = Array.from({ length: PORT_SCAN }, (_, index) => DEFAULT_PORT + index);
  return [...new Set([normalizePort(preferred), ...range])];
}

export function hubUrl(port) {
  return `http://127.0.0.1:${normalizePort(port)}`;
}

export function createHubClient({ fetch, port, timeoutMs = 5000 }) {
  const base = hubUrl(port);

  async function request(path, init = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetch(`${base}${path}`, { ...init, signal: controller.signal, cache: 'no-store', credentials: 'omit', redirect: 'error' });
    } catch {
      throw new HubError('offline', 'O AIOffice não respondeu neste computador.');
    } finally {
      clearTimeout(timer);
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new HubError('foreign', 'Quem respondeu nesta porta não é o AIOffice.', response.status);
    }
    if (!response.ok) {
      const message = typeof body?.error === 'string' ? body.error : '';
      throw new HubError(response.status === 403 ? 'refused' : 'http', message || 'O AIOffice recusou o pedido.', response.status);
    }
    return body;
  }

  return {
    port: normalizePort(port),
    async health() {
      const health = await request('/api/health');
      if (!health || health.ok !== true || health.name !== 'aioffice-hub') {
        throw new HubError('foreign', 'Quem respondeu nesta porta não é o AIOffice.');
      }
      const major = Number.parseInt(String(health.version ?? ''), 10);
      if (!Number.isInteger(major) || major < MIN_MAJOR) {
        throw new HubError('old', 'Este painel precisa do AIOffice 3 ou mais novo. Atualize o aplicativo.');
      }
      return health;
    },
    agents: () => request('/api/agents'),
    quotas: () => request('/api/quotas'),
    timeline: (agentId, after, limit) => request(`/api/agents/${encodeURIComponent(agentId)}/timeline?after=${after}&limit=${limit}`),
    command: (command) => request('/api/commands', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    }),
  };
}

/** A primeira porta da lista em que o AIOffice 3 responde, ou `undefined`. */
export async function findHub({ fetch, ports, timeoutMs = 1500 }) {
  const answers = await Promise.all(ports.map((port) => createHubClient({ fetch, port, timeoutMs }).health().then(() => port, () => undefined)));
  return answers.find((port) => port !== undefined);
}
