import { createServer } from 'node:net';
import { join, resolve } from 'node:path';

export const HUB_PORT_DEFAULT = 4850;
export const HUB_HOST = '127.0.0.1';
/** Subpasta dos dados da linha 3.x dentro da pasta do aplicativo. Os dados da 2.x ficam ao lado, intactos. */
export const DATA_FOLDER = 'office3';

export function configuredPort(raw, fallback = HUB_PORT_DEFAULT) {
  const port = Number(raw);
  return typeof raw === 'string' && /^\d{1,5}$/.test(raw.trim()) && port >= 1 && port <= 65535 ? port : fallback;
}

/** Onde a central grava: a escolha de quem configurou vence; senão, dentro da pasta do aplicativo. */
export function hubDataDir(userDataDir, env = {}) {
  const chosen = typeof env.AIOFFICE_V3_DATA === 'string' ? env.AIOFFICE_V3_DATA.trim() : '';
  return chosen ? resolve(chosen) : join(resolve(userDataDir), DATA_FOLDER);
}

/** Ambiente da central: só na própria máquina, com a pasta de dados fora do pacote instalado. */
export function hubEnvironment({ userDataDir, port, env = {} }) {
  return {
    ...env,
    AIOFFICE_V3_PORT: String(port),
    AIOFFICE_V3_DATA: hubDataDir(userDataDir, env),
    AIOFFICE_DESKTOP: '1',
  };
}

function canListen(port, host) {
  return new Promise((done) => {
    const probe = createServer();
    probe.once('error', () => done(false));
    probe.listen(port, host, () => probe.close(() => done(true)));
  });
}

function anyFreePort(host) {
  return new Promise((done, fail) => {
    const probe = createServer();
    probe.once('error', fail);
    probe.listen(0, host, () => {
      const { port } = probe.address();
      probe.close((error) => (error ? fail(error) : done(port)));
    });
  });
}

/**
 * Porta da central. Uma porta pedida de propósito é respeitada (se estiver ocupada, a central avisa).
 * Sem pedido, usa a padrão quando está livre e outra qualquer quando não está, para o aplicativo
 * abrir mesmo com uma central de desenvolvimento ligada.
 */
export async function pickHubPort(env = {}, host = HUB_HOST) {
  const asked = configuredPort(env.AIOFFICE_V3_PORT, 0);
  if (asked) return asked;
  return (await canListen(HUB_PORT_DEFAULT, host)) ? HUB_PORT_DEFAULT : anyFreePort(host);
}

/** A resposta de saúde só vale se for mesmo da central do AIOffice. */
export function isHubHealth(payload) {
  return !!payload && typeof payload === 'object' && payload.ok === true && payload.name === 'aioffice-hub';
}
