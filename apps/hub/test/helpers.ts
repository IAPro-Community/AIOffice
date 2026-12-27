/** Apoio dos testes: central numa porta livre, com pasta de dados temporária e relógio controlado. */
import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { demoAdapter } from '../src/agents/demo.ts';
import type { Adapter } from '../src/agents/types.ts';
import { previousProfile } from '../src/previous-profile.ts';
import { createHub } from '../src/app.ts';
import { createCommands } from '../src/commands.ts';
import type { Delivery } from '../src/deliver.ts';
import { createQuotas, type QuotaSources } from '../src/quotas.ts';
import { createRegistry, type DemoMode, type Registry } from '../src/registry.ts';
import { createRemote } from '../src/remote.ts';
import { openStore } from '../src/store.ts';

export interface Reply {
  status: number;
  body: any;
  headers: Record<string, string | string[] | undefined>;
}

export interface TestHub {
  port: number;
  remotePort?: number;
  dir: string;
  registry: Registry;
  /** Relógio da central; os testes avançam à mão. */
  clock: { now: number };
  call(method: string, path: string, body?: unknown, headers?: Record<string, string>): Promise<Reply>;
  close(): Promise<void>;
}

export const tempDir = (): string => mkdtempSync(join(tmpdir(), 'aioffice3-hub-'));

export async function startHub(options: { integrations?: import('../src/app.ts').HubConfig['integrations']; history?: Parameters<typeof createRemote>[5]; original?: import('../src/original.ts').Original; maestro?: import('../src/app.ts').HubConfig['maestro']; terminals?: import('../src/pty/manager.ts').Terminals; live?: import('../src/live.ts').Live; remote?: boolean; tunnel?: import('../src/tunnel.ts').TunnelOptions; dataDir?: string; adapters?: Adapter[]; demoMode?: DemoMode; staticDir?: string; trustedPorts?: number[]; trustedOrigins?: string[]; quotas?: QuotaSources; delivery?: (registry: Registry) => Delivery } = {}): Promise<TestHub> {
  const dir = options.dataDir ?? tempDir();
  const clock = { now: 1_800_000_000_000 };
  const profile = previousProfile(dir);
  const registry = createRegistry({ original: options.original, profile, adapters: options.adapters ?? [], demo: demoAdapter(), demoMode: options.demoMode ?? 'always', maxAgents: 12, minPollMs: 0 });
  const delivery = options.delivery?.(registry);
  const commands = createCommands(registry, delivery, options.dataDir ? join(dir, 'receipts.sqlite') : undefined);
  const store = openStore(dir);
  const remote = options.remote ? createRemote(dir, registry, commands, () => clock.now, options.tunnel, options.history) : undefined;
  if (remote) await new Promise<void>(resolve => remote.server.listen(0, '127.0.0.1', resolve));
  const server = createHub({
    integrations: options.integrations, original: options.original, maestro: options.maestro,
    profile,
    store, remote, terminals: options.terminals, live: options.live, registry, commands, version: 'teste', now: () => clock.now,
    ...(delivery ? { talk: () => delivery.ready('claude-code') } : {}),
    ...(options.staticDir ? { staticDir: options.staticDir } : {}),
    ...(options.trustedOrigins ? { trustedOrigins: options.trustedOrigins } : {}),
    ...(options.trustedPorts ? { trustedPorts: options.trustedPorts } : {}),
    ...(options.quotas ? { quotas: createQuotas(options.quotas) } : {}),
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;

  await options.integrations?.start(port);
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> =>
    new Promise((resolve, reject) => {
      const data = body === undefined ? undefined : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
      const bodyHeaders = data === undefined ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) };
      const req = request(
        { host: '127.0.0.1', port, method, path, headers: { ...bodyHeaders, ...headers } },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            let parsed: unknown = text;
            try {
              parsed = JSON.parse(text);
            } catch {
              // Resposta que não é JSON (página da tela): fica como texto.
            }
            resolve({ status: res.statusCode ?? 0, body: parsed, headers: res.headers });
          });
        },
      );
      req.on('error', reject);
      req.end(data);
    });

  return {
    port, dir, registry, clock, call, remotePort: (remote?.server.address() as AddressInfo | undefined)?.port,
    close: () =>
      new Promise<void>((resolve) => {
        remote?.shutdown();
        options.integrations?.close();
        remote?.server.closeAllConnections();
        remote?.server.close();
        server.close(() => {
          commands.close();
          if (!options.dataDir) rmSync(dir, { recursive: true, force: true });
          resolve();
        });
        server.closeAllConnections();
      }),
  };
}
