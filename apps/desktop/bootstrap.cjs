const { app, dialog } = require('electron');
const { appendFileSync, mkdirSync } = require('node:fs');
const { isAbsolute, join, resolve } = require('node:path');

const productName = 'AIOffice';
app.setName(productName);

const smokeUserData = process.env.AIOFFICE_DESKTOP_SMOKE === '1'
  && isAbsolute(process.env.AIOFFICE_DESKTOP_SMOKE_USERDATA || '')
  ? resolve(process.env.AIOFFICE_DESKTOP_SMOKE_USERDATA)
  : undefined;
// Só para testes automáticos do aplicativo fora do modo de teste (segundo plano, ponte do Chrome): no Windows a
// pasta de dados vem do sistema e não das variáveis de ambiente, então o teste precisa dizer onde ela fica.
const testUserData = isAbsolute(process.env.AIOFFICE_DESKTOP_TEST_USERDATA || '')
  ? resolve(process.env.AIOFFICE_DESKTOP_TEST_USERDATA)
  : undefined;
app.setPath('userData', smokeUserData || testUserData || join(app.getPath('appData'), app.isPackaged ? productName : `${productName}-dev`));

const userData = app.getPath('userData');
const logFile = join(userData, 'aioffice.log');

function reportBootstrapFailure(error) {
  const detail = error instanceof Error ? error.stack || error.message : String(error);
  const line = `${new Date().toISOString()} ERROR Desktop bootstrap could not load the main process: ${detail}\n`;
  try {
    mkdirSync(userData, { recursive: true, mode: 0o700 });
    appendFileSync(logFile, line, { encoding: 'utf8', mode: 0o600 });
  } catch (logError) {
    console.error('AIOffice could not write its bootstrap diagnostic log.', logError);
  }
  console.error(line.trimEnd());
  if (process.env.AIOFFICE_DESKTOP_SMOKE === '1') {
    process.exitCode = 1;
    app.quit();
    return;
  }
  dialog.showErrorBox(
    'AIOffice não iniciou',
    `O processo principal do AIOffice não conseguiu carregar.\n\nAbra o log para ver a causa:\n${logFile}`,
  );
  app.quit();
}

// `aioffice status`, `aioffice agents`...: responde no terminal e sai, sem abrir janela, sem subir outra central
// e sem mexer nos dados do AiOffice. Sem comando, o aplicativo abre como sempre.
async function runCommandLine() {
  const { parseCli, runCli } = await import('./cli.mjs');
  const request = parseCli(process.argv.slice(process.defaultApp ? 2 : 1));
  if (!request) return false;
  const { writeSync } = require('node:fs');
  const write = (fd) => (line) => {
    try { writeSync(fd, `${line}\n`); } catch { /* Sem terminal ligado (Windows sem console): não há onde escrever. */ }
  };
  app.dock?.hide();
  let code = 1;
  try {
    code = await runCli(request, { out: write(1), err: write(2) });
  } catch (error) {
    write(2)(`O comando falhou: ${error instanceof Error ? error.message : String(error)}`);
  }
  app.exit(code);
  return true;
}

runCommandLine().then((handled) => {
  if (handled) return;
  mkdirSync(userData, { recursive: true, mode: 0o700 });
  return import('./main.mjs');
}).catch(reportBootstrapFailure);
