// Processo auxiliar do aplicativo: carrega a central (apps/hub/dist/server.mjs) e a encerra quando o aplicativo pede.
import { randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { clearRun, stopAsked, writeRun } from './port-memory.mjs';

const entry = process.argv[2];
if (!entry) throw new Error('O caminho da central do AIOffice não foi informado.');

process.parentPort?.on('message', (event) => {
  if (event.data?.type === 'shutdown') process.exit(0);
});

// Ligada pelo aplicativo, a central deixa dito quem é. Se o aplicativo morrer e ela ficar para trás, o próximo
// aplicativo pede, com a senha deste aviso, que ela saia e devolva a porta. Ninguém precisa matar processo.
const dataDir = process.env.AIOFFICE_DESKTOP === '1' ? process.env.AIOFFICE_V3_DATA : undefined;
const port = Number(process.env.AIOFFICE_V3_PORT);
if (dataDir && Number.isInteger(port)) {
  const nonce = randomBytes(16).toString('hex');
  try {
    writeRun(dataDir, { pid: process.pid, port, nonce });
    process.once('exit', () => { try { clearRun(dataDir, nonce); } catch { /* a pasta pode ter sumido */ } });
    setInterval(() => { if (stopAsked(dataDir, nonce)) process.exit(0); }, 500).unref();
  } catch { /* sem o aviso a central funciona igual; só não devolve a porta sozinha */ }
}

await import(pathToFileURL(entry).href);
