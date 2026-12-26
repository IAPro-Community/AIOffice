// Processo auxiliar do aplicativo: carrega a central (apps/hub/dist/server.mjs) e a encerra quando o aplicativo pede.
import { pathToFileURL } from 'node:url';

const entry = process.argv[2];
if (!entry) throw new Error('O caminho da central do AIOffice não foi informado.');

process.parentPort?.on('message', (event) => {
  if (event.data?.type === 'shutdown') process.exit(0);
});

await import(pathToFileURL(entry).href);
