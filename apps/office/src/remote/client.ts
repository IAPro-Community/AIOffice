/**
 * Conversa com a parte de aparelhos da central, pelo lado do computador. Abrir e fechar o endereço
 * só funciona na tela servida pela própria central: em outra origem ela recusa, de propósito.
 */
import { parseDevices, parseInvite, parseStatus, type RemoteDevice, type RemoteInvite, type RemoteLevel, type RemotePending, type RemoteStatus } from './model.ts';

export class RemoteFailure extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function call(path: string, body?: Record<string, unknown>, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(path, body
      ? { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: controller.signal }
      : { headers: { Accept: 'application/json' }, signal: controller.signal });
    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }
    if (!res.ok) {
      const said = data && typeof data === 'object' && typeof (data as { error?: unknown }).error === 'string' ? (data as { error: string }).error : '';
      throw new RemoteFailure(res.status, said || `A central respondeu ${res.status}.`);
    }
    return data;
  } catch (error) {
    if (error instanceof RemoteFailure) throw error;
    throw new RemoteFailure(0, 'A central não respondeu.');
  } finally {
    clearTimeout(timer);
  }
}

export interface RemoteClient {
  status(): Promise<RemoteStatus>;
  /** Abre o endereço temporário na internet. Só a pedido de quem está no computador. */
  start(): Promise<RemoteStatus>;
  stop(): Promise<RemoteStatus>;
  /** Código de 8 dígitos, uso único, vale 2 minutos. `history: true` libera leitura do histórico (só leitura). */
  invite(level: RemoteLevel, history?: boolean): Promise<RemoteInvite>;
  devices(): Promise<{ devices: RemoteDevice[]; pending: RemotePending[] }>;
  revoke(id: string): Promise<void>;
  /** Confirma aqui a decisão que um aparelho pediu, presa à ação exata. */
  confirm(item: RemotePending): Promise<void>;
}

export function createRemoteClient(): RemoteClient {
  return {
    async status() {
      try {
        return parseStatus(await call('/api/remote/status'));
      } catch (error) {
        // Central antiga, sem a parte de aparelhos.
        if (error instanceof RemoteFailure && error.status === 404) return { available: false, state: 'off', reason: 'Esta central ainda não tem acesso pelo celular.' };
        if (error instanceof RemoteFailure && error.status === 403) return { available: false, state: 'off', reason: error.message };
        throw error;
      }
    },
    async start() {
      return parseStatus(await call('/api/remote/start', {}, 15_000));
    },
    async stop() {
      return parseStatus(await call('/api/remote/stop', {}));
    },
    async invite(level, history = false) {
      const payload = history ? { level, history: true } : { level };
      const invite = parseInvite(await call('/api/remote/invite', payload), level, history);
      if (!invite) throw new RemoteFailure(502, 'A central respondeu algo que não entendi.');
      return invite;
    },
    async devices() {
      return parseDevices(await call('/api/remote/devices'));
    },
    async revoke(id) {
      await call('/api/remote/revoke', { id });
    },
    async confirm(item) {
      await call('/api/remote/confirm', { id: item.id, actionHash: item.actionHash, decision: item.decision }, 15_000);
    },
  };
}
