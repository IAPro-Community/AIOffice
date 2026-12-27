// Aplicativo de computador do AIOffice: liga a central local (apps/hub) num processo auxiliar,
// abre a tela (apps/office) numa janela e cuida das atualizações. Só fala com 127.0.0.1.
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, net, session, shell, Tray, utilityProcess } from 'electron';
import electronUpdater from 'electron-updater';
import { execFile } from 'node:child_process';
import { appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { canListen, HUB_HOST, hubDataDir, hubEnvironment, integrationsPath, isHubHealth, legacyToolDirs, npmCliPath, pickHubPort, providerToolsDir, waitForFreePort } from './paths.mjs';
import { dumpResult, dumpScript, placeResult, placeScript, readWindowPort, releasePreviousHub, windowMove, writeWindowPort } from './port-memory.mjs';
import { BACKGROUND_FLAG, chromeHelperState, NATIVE_REGISTRY_KEY, registryDefaultValue, STOP_FLAG } from './native-messaging.mjs';
import { LOGIN_IDS, openProviderTerminal } from './provider-login.mjs';
import { createProviderTools } from './provider-tools.mjs';
import { CARRY_PAGE, carryMarkerFile, previousPorts, readResult, readScript, translatePrevious, writeScript } from './previous-browser.mjs';
import { externalUrl, isAllowedAppNavigation, validateDesktopRequest } from './security.mjs';
import { effectiveFeatures, featureEnvironment, featureQuestion, FEATURE_NAMES, readFeatures, settingsFile, writeFeatures } from './settings.mjs';
import { detectLinuxInstall } from './linux-install.mjs';
import { createUpdater } from './updater.mjs';

const PRODUCT = 'AIOffice';
const SITE_URL = 'https://github.com/IAPro-Community/AIOffice';
const START_TIMEOUT_MS = 60_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;
const LOG_MAX_BYTES = 5 * 1024 * 1024;
const CARRY_TIMEOUT_MS = 8_000;
const SMOKE = process.env.AIOFFICE_DESKTOP_SMOKE === '1';
// Teste automático com captura de tela: desenha fora da tela, sem abrir janela no computador de ninguém.
const SMOKE_SHOT = SMOKE && isAbsolute(process.env.AIOFFICE_DESKTOP_SMOKE_SCREENSHOT || '') ? process.env.AIOFFICE_DESKTOP_SMOKE_SCREENSHOT : undefined;
// A tela só carrega o que vem da própria central local.
const CONTENT_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
const { autoUpdater } = electronUpdater;
// Como na 2.x: o painel do Chrome liga o AIOffice sem janela, com um ícone ao lado do relógio, e também o para.
const BACKGROUND = !SMOKE && process.argv.includes(BACKGROUND_FLAG);
const STOP_REQUESTED = process.argv.includes(STOP_FLAG);

let mainWindow;
let tray;
let hub;
let hubExit;
let hubUrl;
let hubLog = [];
let isStopping = false;
let quitAllowed = false;
let quitPromise;
let updater;
// Partes opcionais (terminal e celular): vêm desligadas e só mudam por escolha da pessoa, no menu ou na tela.
let features = { terminal: false, phone: false };
let restarting;
// Instalação do Codex CLI, do Claude Code e do OMP na pasta privada do aplicativo (uma por vez).
let providerTools;
let providerInstall;
const TOOL_NAMES = Object.freeze({ codex: 'Codex CLI', claude: 'Claude Code', omp: 'oh-my-pi (OMP)' });
const logFile = join(app.getPath('userData'), 'aioffice.log');

function readReleaseMetadata() {
  try {
    const pkg = JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'));
    return pkg.aiofficeRelease && typeof pkg.aiofficeRelease === 'object' ? pkg.aiofficeRelease : {};
  } catch {
    return {};
  }
}

function writeLog(level, message) {
  const line = `${new Date().toISOString()} ${level.toUpperCase()} ${String(message).replace(/[\r\n\u0000-\u001f]+/g, ' ').slice(0, 2000)}\n`;
  hubLog.push(line.trimEnd());
  if (hubLog.length > 80) hubLog.shift();
  try {
    if (existsSync(logFile) && statSync(logFile).size > LOG_MAX_BYTES) {
      const previous = `${logFile}.1`;
      try { renameSync(previous, `${previous}.old`); } catch { /* o log mais antigo é opcional */ }
      try { renameSync(logFile, previous); } catch { /* mantém o log atual se a troca for barrada */ }
    }
    appendFileSync(logFile, line, { encoding: 'utf8', mode: 0o600 });
    try { chmodSync(logFile, 0o600); } catch { /* no Windows as permissões vêm da pasta */ }
  } catch (error) {
    console.error('AIOffice could not write its local diagnostic log.', error);
  }
}

/** Arquivos que precisam existir fora do pacote compactado ficam em app.asar.unpacked. */
function appFile(relativePath) {
  const appPath = app.getAppPath();
  const unpacked = join(`${appPath}.unpacked`, relativePath);
  return existsSync(unpacked) ? unpacked : join(appPath, relativePath);
}

function failSmoke() {
  process.exitCode = 1;
  app.quit();
}

function openLogsFolder() {
  void shell.openPath(dirname(logFile));
}

async function waitForHub(child, port) {
  const url = `http://${HUB_HOST}:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (hubExit) throw new Error(`A central local parou durante a inicialização${hubExit.code === undefined ? '' : ` (código ${hubExit.code})`}.`);
    try {
      const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(1500) });
      if (response.ok && isHubHealth(await response.json())) return url;
    } catch { /* a central ainda está subindo */ }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  child.kill();
  throw new Error('A central local não respondeu a tempo.');
}

async function startHub() {
  const entry = appFile(join('apps', 'hub', 'dist', 'server.mjs'));
  if (!existsSync(entry)) throw new Error('A central do AIOffice não foi encontrada no aplicativo. Monte o projeto com npm run build.');
  if (!existsSync(appFile(join('apps', 'office', 'dist', 'index.html')))) throw new Error('A tela do AIOffice não foi encontrada no aplicativo. Monte o projeto com npm run build.');
  hubExit = undefined;
  const userData = app.getPath('userData');
  // A pasta de dados padrão é só deste aplicativo (uma janela por perfil); uma pasta escolhida por fora pode ter outro dono.
  if (!(typeof process.env.AIOFFICE_V3_DATA === 'string' && process.env.AIOFFICE_V3_DATA.trim())) {
    const left = await releasePreviousHub({ dataDir: hubDataDir(userData, process.env), canListen }).catch(() => ({ state: 'none' }));
    if (left.state === 'released') writeLog('warn', `A central da última vez tinha ficado ligada na porta ${left.port}; saiu a pedido e devolveu a porta.`);
    if (left.state === 'stuck') writeLog('warn', `A central da última vez ficou ligada na porta ${left.port} e não saiu a tempo; o aplicativo abre em outra porta.`);
  }
  // Volta para a porta da última vez quando dá: a janela guarda as escolhas da pessoa presas ao endereço.
  const port = await pickHubPort(process.env, HUB_HOST, readWindowPort(userData)?.port);
  // Programas que o aplicativo baixou (nesta versão ou na 2.x) valem: a central recebe só as pastas, lidas sem alterar nada.
  const toolDirs = legacyToolDirs(userData);
  if (toolDirs.length) writeLog('info', `Ferramentas instaladas pelo AIOffice: ${toolDirs.length} pasta(s).`);
  const env = hubEnvironment({ userDataDir: userData, port, env: { ...process.env, ...featureEnvironment(features, process.env) }, toolDirs, npmCli: bundledNpm(), integrationsDir: integrationsPath({ packaged: app.isPackaged, resourcesPath: process.resourcesPath }) });
  mkdirSync(env.AIOFFICE_V3_DATA, { recursive: true, mode: 0o700 });
  hub = utilityProcess.fork(appFile(join('apps', 'desktop', 'hub-service.mjs')), [entry], {
    env,
    serviceName: 'AIOffice Central',
    stdio: 'pipe',
  });
  hub.stdout?.on('data', (chunk) => writeLog('info', `[central] ${chunk.toString('utf8')}`));
  hub.stderr?.on('data', (chunk) => writeLog('warn', `[central] ${chunk.toString('utf8')}`));
  hub.on('error', (type, location) => {
    writeLog('error', `Hub process error: ${String(type || 'unknown')}${location ? ` at ${location}` : ''}`);
  });
  hub.on('exit', (code) => {
    hubExit = { code };
    writeLog(code === 0 ? 'info' : 'error', `Hub process exited with code ${code}.`);
    if (!isStopping && hubUrl) {
      isStopping = true;
      if (SMOKE) { failSmoke(); return; }
      dialog.showErrorBox(PRODUCT, `A central local foi encerrada sem aviso. Abra o AIOffice de novo.\n\nO diagnóstico fica em:\n${logFile}`);
      app.quit();
    }
  });
  hubUrl = await waitForHub(hub, port);
  const on = effectiveFeatures(features, process.env);
  writeLog('info', `Hub ready at ${hubUrl}; data in ${env.AIOFFICE_V3_DATA}; terminal ${on.terminal ? 'on' : 'off'}; phone entry ${on.phone ? 'on' : 'off'}.`);
  return hubUrl;
}

async function stopHub() {
  if (!hub || hubExit) {
    hubUrl = undefined;
    return;
  }
  isStopping = true;
  const child = hub;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      writeLog('warn', 'Hub did not finish shutdown in time; terminating its process.');
      child.kill();
    }, SHUTDOWN_TIMEOUT_MS);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.postMessage({ type: 'shutdown' });
  });
  hub = undefined;
  hubUrl = undefined;
}

function showStartupError(error) {
  writeLog('error', `Application startup failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
  if (SMOKE) { failSmoke(); return; }
  const detail = hubLog.slice(-15).join('\n');
  void dialog.showMessageBox({
    type: 'error',
    title: `${PRODUCT} não iniciou`,
    message: error instanceof Error ? error.message : 'Não foi possível ligar a central local.',
    detail: `O arquivo de diagnóstico fica em:\n${logFile}${detail ? `\n\nÚltimas linhas:\n${detail}` : ''}`,
    buttons: ['Abrir pasta de logs', 'Fechar'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  }).then(({ response }) => {
    if (response === 0) openLogsFolder();
    app.quit();
  });
}

async function hubJson(path) {
  try {
    const response = await fetch(`${hubUrl}${path}`, { signal: AbortSignal.timeout(2500) });
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * O que a janela guarda (ordem das salas e dos agentes, jeito da cena, sons, carteiras, rascunhos) fica preso ao
 * endereço em que a tela abriu. Aqui isso acompanha a pessoa em dois casos:
 * 1. a porta da central mudou desde a última vez: o endereço novo fica igual ao da última vez;
 * 2. primeira abertura depois da 2.x: o que a janela antiga guardava é convertido e entra só onde está vazio.
 * Uma janela escondida abre uma página em branco, respondida aqui mesmo, num endereço e depois no outro.
 * Nenhuma porta é aberta e nada da 2.x é alterado. Devolve a função que fecha a janela escondida; ela só pode
 * ser chamada depois que a janela principal existir.
 */
async function carryWindowMemory() {
  const nothing = () => undefined;
  if (SMOKE) return nothing;
  const userData = app.getPath('userData');
  const current = Number(new URL(hubUrl).port);
  const move = windowMove(readWindowPort(userData), current);
  const remember = (memo) => {
    try { writeWindowPort(userData, memo); } catch (error) { writeLog('warn', `Não deu para anotar a porta da janela: ${error instanceof Error ? error.message : String(error)}`); }
  };
  if (move.mode === 'first') remember({ port: current });
  const moving = move.mode === 'mirror' || move.mode === 'fill';
  const marker = carryMarkerFile(userData);
  let ports = [];
  if (!existsSync(marker) && existsSync(join(userData, 'habblaud'))) {
    let envText = '';
    try { envText = readFileSync(join(userData, '.env'), 'utf8'); } catch { /* a 2.x só cria esse arquivo quando alguém muda uma opção */ }
    ports = previousPorts(envText, current);
  }
  if (!moving && !ports.length) return nothing;
  const store = session.defaultSession;
  const blank = '<!doctype html><meta charset="utf-8"><title>AIOffice</title>';
  store.protocol.handle('http', (request) => {
    const url = new URL(request.url);
    if (url.hostname === HUB_HOST && url.pathname === CARRY_PAGE) return new Response(blank, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return net.fetch(request, { bypassCustomProtocolHandlers: true });
  });
  const window = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, webviewTag: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const close = () => { if (!window.isDestroyed()) window.destroy(); };
  const page = async (origin, script) => {
    await window.loadURL(`${origin}${CARRY_PAGE}`);
    return window.webContents.executeJavaScript(script);
  };
  const follow = async () => {
    const values = dumpResult(await page(`http://${HUB_HOST}:${move.from}`, dumpScript()));
    const found = Object.keys(values).length;
    // Endereço antigo vazio: não há o que trazer, e o novo fica como está.
    const placed = found ? placeResult(await page(hubUrl, placeScript(values, move.mode))) : { written: 0, removed: 0, failed: [] };
    if (placed.failed.length) throw new Error(`${placed.failed.length} item(ns) não couberam`);
    remember({ port: current });
    writeLog('info', `A porta da central mudou de ${move.from} para ${current}; a memória da janela veio junto: ${found} item(ns), ${placed.written} gravado(s), ${placed.removed} retirado(s).`);
  };
  const fromPrevious = async () => {
    let previous = {};
    let from;
    for (const port of ports) {
      previous = readResult(await page(`http://${HUB_HOST}:${port}`, readScript()));
      if (Object.keys(previous).length) { from = port; break; }
    }
    let written = [];
    if (from !== undefined) {
      const [agents, building] = await Promise.all([hubJson('/api/agents'), hubJson('/api/building')]);
      const values = translatePrevious(previous, { agents: agents?.agents, characters: building?.doc?.characters });
      if (Object.keys(values).length) written = JSON.parse(await page(hubUrl, writeScript(values)));
    }
    mkdirSync(dirname(marker), { recursive: true, mode: 0o700 });
    writeFileSync(marker, `${JSON.stringify({ at: new Date().toISOString(), found: Object.keys(previous), written }, null, 2)}\n`, { mode: 0o600 });
    writeLog('info', `Bagagem da janela da 2.x: ${Object.keys(previous).length} item(ns) encontrado(s), ${written.length} trazido(s).`);
  };
  const deadline = Date.now() + CARRY_TIMEOUT_MS;
  const attempt = async (work) => {
    let timer;
    try {
      await Promise.race([work(), new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('demorou demais')), Math.max(1, deadline - Date.now())); })]);
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    } finally {
      clearTimeout(timer);
    }
  };
  try {
    let failure = moving ? await attempt(follow) : undefined;
    if (failure) {
      // A memória continua no endereço antigo. Na próxima abertura nesta porta entra só o que faltar, sem passar por cima.
      remember({ port: move.from, failedTo: current });
      writeLog('warn', `A porta da central mudou de ${move.from} para ${current} e não deu para trazer a memória da janela agora: ${failure}`);
    } else if (ports.length) {
      failure = await attempt(fromPrevious);
      // Sem aviso gravado: tenta de novo na próxima abertura. O aplicativo abre do mesmo jeito.
      if (failure) writeLog('warn', `Não deu para trazer agora o que a janela da 2.x guardava: ${failure}`);
    }
  } finally {
    try { store.protocol.unhandle('http'); } catch { /* já estava solto */ }
  }
  return close;
}

function installWindowGuards(window) {
  const contents = window.webContents;
  contents.setWindowOpenHandler(({ url }) => {
    if (!isAllowedAppNavigation(url, hubUrl)) {
      const safeUrl = externalUrl(url);
      if (safeUrl) void shell.openExternal(safeUrl);
    }
    return { action: 'deny' };
  });
  contents.on('will-navigate', (event, url) => {
    if (!isAllowedAppNavigation(url, hubUrl)) event.preventDefault();
  });
  contents.on('will-redirect', (event, url) => {
    if (!isAllowedAppNavigation(url, hubUrl)) event.preventDefault();
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
  contents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  contents.session.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...details.responseHeaders };
    if (details.resourceType === 'mainFrame' && isAllowedAppNavigation(details.url, hubUrl)) {
      for (const name of Object.keys(headers)) if (name.toLowerCase() === 'content-security-policy') delete headers[name];
      headers['Content-Security-Policy'] = [CONTENT_POLICY];
    }
    callback({ responseHeaders: headers });
  });
}

function windowTrouble(window, message) {
  if (window.isDestroyed()) return;
  if (SMOKE) { failSmoke(); return; }
  window.show();
  void dialog.showMessageBox(window, {
    type: 'error',
    title: `${PRODUCT} não carregou`,
    message,
    detail: `O arquivo de diagnóstico fica em:\n${logFile}`,
    buttons: ['Abrir pasta de logs', 'Fechar'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  }).then(({ response }) => {
    if (response === 0) openLogsFolder();
    app.quit();
  });
}

/** Teste automático: a tela precisa abrir de verdade (aviso de carregamento sumir), não só carregar a página. */
async function finishSmoke(window) {
  try {
    const deadline = Date.now() + 45_000;
    let page;
    for (;;) {
      page = await window.webContents.executeJavaScript(`({
        bridge: typeof window.aiofficeDesktop?.getStatus === 'function',
        opened: document.getElementById('boot')?.hidden === true,
        boot: document.getElementById('boot')?.textContent ?? '',
        fallback: !!document.querySelector('.fallback-editor, [data-fallback-editor]'),
        canvas: !!document.querySelector('canvas'),
        shown: getComputedStyle(document.getElementById('boot') ?? document.body).display,
        size: [innerWidth, innerHeight, document.visibilityState],
        title: document.title,
      })`);
      if (page.opened || Date.now() > deadline) break;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!page.bridge) throw new Error('The desktop bridge is missing in the page.');
    if (!page.opened) throw new Error(`The office screen did not open: "${page.boot}".`);
    const status = await window.webContents.executeJavaScript('window.aiofficeDesktop.getStatus()');
    if (status?.version !== app.getVersion() || status?.hub !== true) throw new Error(`Unexpected desktop status: ${JSON.stringify(status)}`);
    const health = await (await fetch(`${hubUrl}/api/health`, { signal: AbortSignal.timeout(3000) })).json();
    if (!isHubHealth(health)) throw new Error('The hub stopped answering during the smoke run.');
    if (SMOKE_SHOT) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      writeFileSync(SMOKE_SHOT, (await window.webContents.capturePage()).toPNG());
    }
    writeLog('info', `Desktop smoke page: ${JSON.stringify(page)}`);
    writeLog('info', `Desktop smoke passed: page "${page.title}", 3D canvas ${page.canvas ? 'present' : 'absent'}, hub ${health.version}, adapters ${JSON.stringify(health.adapters ?? [])}, features ${JSON.stringify(health.features ?? [])}.`);
    process.exitCode = 0;
    app.quit();
  } catch (error) {
    writeLog('error', `Desktop smoke failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    failSmoke();
  }
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
    minWidth: 800,
    minHeight: 620,
    show: false,
    title: PRODUCT,
    icon: appFile(join('packages', 'pixel-art', 'client', 'public', 'assets', 'brand', 'icon-512.png')),
    backgroundColor: '#17182b',
    webPreferences: {
      preload: appFile(join('apps', 'desktop', 'preload.cjs')),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      devTools: !app.isPackaged && process.env.AIOFFICE_DEVTOOLS === '1',
      // No teste automático a janela fica escondida; sem isto a tela pararia de desenhar.
      ...(SMOKE ? { backgroundThrottling: false } : {}),
      ...(SMOKE_SHOT ? { offscreen: true } : {}),
    },
  });
  const window = mainWindow;
  installWindowGuards(window);
  window.once('ready-to-show', () => {
    writeLog('info', 'Desktop window is ready to show.');
    // No teste automático a janela não aparece.
    if (!SMOKE) window.show();
  });
  window.webContents.on('did-fail-load', (_event, errorCode, errorDescription, _url, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    writeLog('error', `Could not load the local interface (code ${errorCode}): ${errorDescription}`);
    windowTrouble(window, 'A central local ligou, mas a tela não pôde ser aberta.');
  });
  window.webContents.on('render-process-gone', (_event, details) => {
    writeLog('error', `Desktop renderer exited: ${details.reason} (code ${details.exitCode}).`);
    windowTrouble(window, 'A janela do AIOffice perdeu o processo que mostra a tela.');
  });
  window.webContents.on('console-message', (details) => {
    if (details.level === 'error' || details.level === 'warning') writeLog(details.level === 'error' ? 'error' : 'warn', `[tela] ${details.message}`);
  });
  window.on('closed', () => { mainWindow = undefined; });
  void window.loadURL(`${hubUrl}/`).catch((error) => {
    writeLog('error', `Could not load the local interface: ${error instanceof Error ? error.message : String(error)}`);
  });
  if (SMOKE) window.webContents.once('did-finish-load', () => { setTimeout(() => { void finishSmoke(window); }, 500); });
  return window;
}

function openMainWindow() {
  if (!hubUrl) return;
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** Situação da ponte com a extensão do Chrome, para a aba Extensão das Configurações. Só leitura. */
function chromeExtensionState() {
  return chromeHelperState({
    resourcesPath: process.resourcesPath,
    fileExists: existsSync,
    readRegistry: () => new Promise((resolve) => {
      execFile('reg', ['query', NATIVE_REGISTRY_KEY, '/ve'], { windowsHide: true, timeout: 5000 }, (error, stdout) => {
        resolve(error ? undefined : registryDefaultValue(stdout));
      });
    }),
  });
}

/** Ícone ao lado do relógio enquanto o AIOffice roda sem janela: abrir a janela ou parar tudo. */
function createBackgroundTray() {
  if (tray) return;
  // Sessão sem tela (ensaio fora da tela, servidor): o ícone não tem onde aparecer e o sistema derruba o
  // aplicativo ao tentar desenhá-lo. Segue ligado sem ícone; abrir de novo mostra a janela e a extensão para.
  if (process.platform === 'linux' && app.commandLine.getSwitchValue('ozone-platform') === 'headless') {
    writeLog('info', 'Background tray icon skipped: this session has no screen.');
    return;
  }
  try {
    let icon = nativeImage.createFromPath(appFile(join('packages', 'pixel-art', 'client', 'public', 'assets', 'brand', 'icon-512.png')));
    if (!icon.isEmpty()) icon = icon.resize({ width: 16, height: 16 });
    tray = new Tray(icon);
    tray.setToolTip(`${PRODUCT} está ativo em segundo plano`);
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: `Abrir ${PRODUCT}`, click: () => openMainWindow() },
      { type: 'separator' },
      { label: `Parar ${PRODUCT}`, click: () => app.quit() },
    ]));
    tray.on('double-click', () => openMainWindow());
    tray.on('click', () => openMainWindow());
    writeLog('info', 'Background tray icon is ready.');
  } catch (error) {
    // Sem área de ícones neste sistema: o aplicativo segue ligado; abrir o atalho de novo mostra a janela.
    tray = undefined;
    writeLog('warn', `Background tray icon is unavailable: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Reinicia a central com a escolha nova e recarrega a tela. Se a central não voltar, o aplicativo avisa e fecha. */
async function restartHub() {
  const port = hubUrl ? Number(new URL(hubUrl).port) : undefined;
  await stopHub();
  isStopping = false;
  // A central volta na mesma porta: a janela guarda as escolhas da pessoa presas ao endereço.
  if (port && !(await waitForFreePort(port))) writeLog('warn', `A porta ${port} não ficou livre a tempo; a central volta em outra.`);
  try {
    await startHub();
  } catch (error) {
    showStartupError(error);
    return false;
  }
  if (mainWindow && !mainWindow.isDestroyed()) await mainWindow.loadURL(`${hubUrl}/`).catch(() => undefined);
  else createMainWindow();
  return true;
}

/** Liga ou desliga uma parte opcional. Sempre pergunta antes: a central reinicia e, ligada, a parte ganha alcance novo. */
async function setFeature(name, on) {
  if (!FEATURE_NAMES.includes(name) || typeof on !== 'boolean') return { ok: false, reason: 'invalid' };
  const now = effectiveFeatures(features, process.env);
  if (now.fixed[name]) return { ok: false, reason: 'fixed' };
  if (now[name] === on) return { ok: true, changed: false };
  if (restarting || quitPromise) return { ok: false, reason: 'busy' };
  const question = featureQuestion(name, on);
  const options = {
    type: on ? 'question' : 'warning',
    title: PRODUCT,
    message: question.message,
    detail: question.detail,
    buttons: [question.confirm, 'Cancelar'],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  };
  const { response } = mainWindow && !mainWindow.isDestroyed() ? await dialog.showMessageBox(mainWindow, options) : await dialog.showMessageBox(options);
  if (response !== 0 || restarting || quitPromise) return { ok: false, reason: 'cancelled' };
  const before = features;
  try {
    features = writeFeatures(settingsFile(app.getPath('userData')), { ...features, [name]: on });
  } catch (error) {
    writeLog('error', `Could not save the optional features: ${error instanceof Error ? error.message : String(error)}`);
    dialog.showErrorBox(PRODUCT, 'Não consegui gravar a escolha. Nada mudou.');
    return { ok: false, reason: 'not-saved' };
  }
  writeLog('info', `Optional feature "${name}" turned ${on ? 'on' : 'off'}; restarting the hub.`);
  installApplicationMenu();
  restarting = restartHub().catch((error) => {
    writeLog('error', `Hub restart failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    features = before;
    return false;
  }).finally(() => { restarting = undefined; });
  return { ok: await restarting, changed: true };
}

function bundledNpm() {
  return npmCliPath({ packaged: app.isPackaged, resourcesPath: process.resourcesPath, env: process.env });
}

function ask(options) {
  return mainWindow && !mainWindow.isDestroyed() ? dialog.showMessageBox(mainWindow, options) : dialog.showMessageBox(options);
}

function broadcastProviderToolsState(state) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('desktop:provider-tools-state', state);
  }
}

/** Instala ou atualiza uma ferramenta. Sempre pergunta antes; a tela só pede. */
async function installProviderTool(id) {
  if (!providerTools || !LOGIN_IDS.includes(id)) return { ok: false, error: 'Ferramenta não disponível.' };
  if (providerInstall) return { ok: false, error: 'Já existe uma instalação em andamento.' };
  // Reserva a vez antes da pergunta: dois cliques seguidos não abrem duas perguntas.
  const controller = new AbortController();
  providerInstall = controller;
  try {
    const { response } = await ask({
      type: 'question',
      title: `Instalar ${TOOL_NAMES[id]}`,
      message: `Instalar a versão oficial mais recente de ${TOOL_NAMES[id]}?`,
      detail: 'O programa fica só na pasta privada do AIOffice. O AIOffice não faz login nem tem acesso às suas credenciais. Depois de instalar, a central precisa reiniciar para usar o programa.',
      buttons: ['Instalar', 'Cancelar'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (response !== 0) return { ok: false, cancelled: true };
    writeLog('info', `Installing provider tool "${id}".`);
    const result = await providerTools.install(id, { signal: controller.signal });
    writeLog('info', `Provider tool "${id}" installed at version ${result.version}.`);
    broadcastProviderToolsState({ id, state: 'installed', version: result.version, restartRequired: true });
    return { ok: true, ...result };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'A instalação falhou. Confira a conexão e tente de novo.';
    writeLog('warn', `Provider tool "${id}" was not installed: ${error?.code ?? 'error'}.`);
    return { ok: false, error: message, ...(error?.code === 'CANCELLED' ? { cancelled: true } : {}) };
  } finally {
    providerInstall = undefined;
    broadcastProviderToolsState({ id, state: 'settled' });
  }
}

async function openProviderLogin(id) {
  if (!providerTools || !LOGIN_IDS.includes(id)) return { ok: false, error: 'Ferramenta não disponível.' };
  const executable = (await providerTools.executables())[id];
  if (!executable) return { ok: false, error: 'Instale a ferramenta antes de entrar na conta.' };
  const { response } = await ask({
    type: 'info',
    title: `Entrar em ${TOOL_NAMES[id]}`,
    message: `Abrir ${TOOL_NAMES[id]} num terminal para você entrar na sua conta?`,
    detail: 'O login acontece no programa oficial e no provedor. O AIOffice não pede, não lê e não guarda senhas nem tokens.',
    buttons: ['Abrir terminal', 'Cancelar'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0) return { ok: false, cancelled: true };
  return openProviderTerminal({ id, executable, toolsDir: providerToolsDir(app.getPath('userData')), openPath: (file) => shell.openPath(file) });
}

/** Depois de instalar: a central reinicia para achar o programa novo. A janela continua aberta. */
async function restartAfterProviderInstall() {
  if (providerInstall || restarting || quitPromise) return { ok: false, error: 'Aguarde o que está em andamento terminar.' };
  const { response } = await ask({
    type: 'question',
    title: PRODUCT,
    message: 'Reiniciar a central agora para ativar as ferramentas instaladas?',
    detail: 'A tela recarrega em alguns segundos. Terminais abertos dentro do AIOffice são encerrados.',
    buttons: ['Reiniciar', 'Mais tarde'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  });
  if (response !== 0 || providerInstall || restarting || quitPromise) return { ok: false, cancelled: true };
  writeLog('info', 'Restarting the hub to pick up installed provider tools.');
  restarting = restartHub().catch((error) => {
    writeLog('error', `Hub restart failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    return false;
  }).finally(() => { restarting = undefined; });
  return { ok: await restarting };
}

async function pickFolder() {
  const options = { title: 'Escolher a pasta do projeto', buttonLabel: 'Usar esta pasta', properties: ['openDirectory'] };
  const { canceled, filePaths } = mainWindow && !mainWindow.isDestroyed() ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options);
  const folder = canceled ? undefined : filePaths[0];
  return typeof folder === 'string' && isAbsolute(folder) ? folder : null;
}

function desktopStatus() {
  return {
    version: app.getVersion(),
    platform: process.platform,
    packaged: app.isPackaged,
    hub: !!hubUrl && !hubExit,
    update: updater?.state() ?? { state: 'idle', currentVersion: app.getVersion(), progress: 0 },
    updateMode: updater?.mode() ?? 'disabled',
  };
}

function setupIpc() {
  const trusted = (event) => {
    if (!hubUrl || !mainWindow || mainWindow.isDestroyed() || !validateDesktopRequest(event, hubUrl, mainWindow.webContents.mainFrame)) {
      throw new Error('Pedido recusado: ele não veio da tela do AIOffice.');
    }
  };
  ipcMain.handle('desktop:get-status', (event) => { trusted(event); return desktopStatus(); });
  ipcMain.handle('desktop:get-update-state', (event) => { trusted(event); return desktopStatus().update; });
  // `quiet`: pedido do bloco "Sobre" da tela, que já mostra o resultado. As perguntas de baixar e instalar continuam.
  ipcMain.handle('desktop:check-updates', (event, options) => {
    trusted(event);
    return updater ? updater.check(true, { quiet: options?.quiet === true }) : { ok: false, reason: 'updates-unavailable' };
  });
  ipcMain.handle('desktop:get-features', (event) => { trusted(event); return effectiveFeatures(features, process.env); });
  // A tela só pede; quem decide é a pessoa, na pergunta que o aplicativo mostra.
  ipcMain.handle('desktop:set-feature', (event, name, on) => { trusted(event); return setFeature(name, on); });
  ipcMain.handle('desktop:get-chrome-extension-state', (event) => { trusted(event); return chromeExtensionState(); });
  ipcMain.handle('desktop:pick-folder', (event) => { trusted(event); return pickFolder(); });
  // Ferramentas (Codex CLI, Claude Code, OMP): a tela lista e pede; instalar, entrar na conta e reiniciar passam por pergunta.
  ipcMain.handle('desktop:get-provider-tools', (event) => { trusted(event); return providerTools ? providerTools.list() : []; });
  ipcMain.handle('desktop:install-provider-tool', (event, id) => { trusted(event); return installProviderTool(id); });
  ipcMain.handle('desktop:cancel-provider-install', (event) => {
    trusted(event);
    providerInstall?.abort(new Error('Instalação cancelada.'));
    providerTools?.cancel();
    return { ok: true };
  });
  ipcMain.handle('desktop:open-provider-login', (event, id) => { trusted(event); return openProviderLogin(id); });
  ipcMain.handle('desktop:restart-after-provider-install', (event) => { trusted(event); return restartAfterProviderInstall(); });
}

async function showDiagnostics() {
  let health;
  try {
    health = hubUrl ? await (await fetch(`${hubUrl}/api/health`, { signal: AbortSignal.timeout(2000) })).json() : undefined;
  } catch { /* mostrado como indisponível */ }
  const lines = [
    `Central local: ${isHubHealth(health) ? `ligada em ${hubUrl} (só neste computador)` : 'indisponível'}`,
    `Agentes que a central sabe ler: ${Array.isArray(health?.adapters) && health.adapters.length ? health.adapters.join(', ') : 'nenhum encontrado'}`,
    `Terminal interativo: ${effectiveFeatures(features, process.env).terminal ? (Array.isArray(health?.features) && health.features.includes('pty') ? 'ligado' : 'ligado no menu, mas a central não conseguiu abrir') : 'desligado'}`,
    `Entrada de aparelhos (celular): ${effectiveFeatures(features, process.env).phone ? 'ligada (o endereço só abre quando você pedir na tela)' : 'desligada'}`,
    `Escritórios e prédio: ${hubDataDir(app.getPath('userData'), process.env)}`,
    `Log: ${logFile}`,
    '',
    'Claude Code e Codex são instalados e conectados à parte. O AIOffice só lê as sessões que eles deixam neste computador.',
  ];
  const options = {
    type: 'info',
    title: 'Diagnóstico do AIOffice',
    message: `AIOffice ${app.getVersion()}`,
    detail: lines.join('\n'),
    buttons: ['Abrir pasta de logs', 'Fechar'],
    defaultId: 0,
    cancelId: 1,
    noLink: true,
  };
  const { response } = mainWindow && !mainWindow.isDestroyed() ? await dialog.showMessageBox(mainWindow, options) : await dialog.showMessageBox(options);
  if (response === 0) openLogsFolder();
}

function installApplicationMenu() {
  const mac = process.platform === 'darwin';
  const on = effectiveFeatures(features, process.env);
  // A marca só muda depois da pergunta: até lá o menu volta ao que está valendo.
  const toggle = (name, label) => ({
    label,
    type: 'checkbox',
    checked: on[name],
    enabled: !on.fixed[name],
    click: () => { void setFeature(name, !on[name]).finally(() => installApplicationMenu()); },
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ label: PRODUCT, submenu: [{ role: 'about' }, { type: 'separator' }, { role: 'services' }, { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] }] : []),
    { label: 'Arquivo', submenu: [{ role: 'close', label: 'Fechar janela' }, ...(mac ? [] : [{ role: 'quit', label: 'Sair' }])] },
    { label: 'Editar', submenu: [{ role: 'undo', label: 'Desfazer' }, { role: 'redo', label: 'Refazer' }, { type: 'separator' }, { role: 'cut', label: 'Recortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Colar' }, { role: 'selectAll', label: 'Selecionar tudo' }] },
    { label: 'Exibir', submenu: [{ role: 'reload', label: 'Recarregar' }, { type: 'separator' }, { role: 'resetZoom', label: 'Tamanho normal' }, { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Tela cheia' }] },
    { label: 'Recursos', submenu: [
      toggle('terminal', 'Terminal interativo (Claude Code)'),
      toggle('phone', 'Entrada de aparelhos (celular)'),
    ] },
    { label: 'Ajuda', submenu: [
      { label: 'Verificar atualizações…', click: () => { void updater?.check(true); } },
      { label: 'Diagnóstico…', click: () => { void showDiagnostics(); } },
      { label: 'Abrir pasta de logs', click: openLogsFolder },
      { label: 'Abrir pasta dos escritórios', click: () => { void shell.openPath(hubDataDir(app.getPath('userData'), process.env)); } },
      { type: 'separator' },
      { label: 'Site do AIOffice', click: () => { void shell.openExternal(SITE_URL); } },
    ] },
  ]));
}

function broadcastUpdateState(state) {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed()) window.webContents.send('desktop:update-state', state);
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setProgressBar(state.state === 'downloading' ? Math.max(0.01, (state.progress ?? 0) / 100) : -1);
  }
}

const hasSingleInstance = app.requestSingleInstanceLock();
if (!hasSingleInstance || STOP_REQUESTED) {
  // Outra cópia já está aberta e recebeu o pedido (abrir a janela ou parar); ou pediram para parar e não havia nada aberto.
  quitAllowed = true;
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const args = Array.isArray(argv) ? argv : [];
    if (args.includes(STOP_FLAG)) {
      writeLog('info', 'Stop requested by another launch of the app.');
      app.quit();
      return;
    }
    // Pedido para ligar em segundo plano com o aplicativo já ligado: não há o que fazer.
    if (args.includes(BACKGROUND_FLAG)) return;
    openMainWindow();
  });
  app.on('before-quit', (event) => {
    if (quitAllowed) return;
    event.preventDefault();
    if (quitPromise) return;
    quitPromise = (async () => {
      updater?.stop();
      await stopHub();
    })().catch((error) => {
      writeLog('error', `Shutdown failed: ${error instanceof Error ? error.message : String(error)}`);
    }).finally(() => {
      quitAllowed = true;
      app.quit();
    });
  });
  app.on('window-all-closed', () => {
    // Ligado pelo painel do Chrome: fechar a janela deixa o AIOffice rodando no ícone ao lado do relógio.
    if (process.platform !== 'darwin' && !BACKGROUND) app.quit();
  });
  app.whenReady().then(async () => {
    app.setAppUserModelId('community.iapro.aioffice');
    writeLog('info', `Starting ${PRODUCT} ${app.getVersion()} (${app.isPackaged ? 'installed' : 'development'}${BACKGROUND ? ', background' : ''}).`);
    features = readFeatures(settingsFile(app.getPath('userData')));
    installApplicationMenu();
    try {
      providerTools = createProviderTools({
        rootDir: providerToolsDir(app.getPath('userData')),
        npmCli: bundledNpm(),
        executable: process.execPath,
        env: process.env,
        onProgress: broadcastProviderToolsState,
      });
    } catch (error) {
      writeLog('warn', `Provider tools are unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }
    setupIpc();
    await startHub();
    const closeCarry = await carryWindowMemory().catch(() => () => undefined);
    if (BACKGROUND) createBackgroundTray();
    else createMainWindow();
    // Só agora: fechar a única janela aberta encerraria o aplicativo.
    closeCarry();
    if (BACKGROUND) writeLog('info', 'Running in the background without a window.');
    const linuxInstall = process.platform === 'linux' && app.isPackaged ? detectLinuxInstall() : undefined;
    if (linuxInstall) writeLog('info', `Linux install kind: ${linuxInstall.kind}${linuxInstall.reason ? ` (${linuxInstall.reason})` : ''}.`);
    updater = createUpdater({
      app,
      dialog,
      shell,
      autoUpdater,
      getWindow: () => mainWindow,
      writeLog,
      onState: broadcastUpdateState,
      stopServices: stopHub,
      allowQuit: () => { quitAllowed = true; },
      release: readReleaseMetadata(),
      linuxInstall,
    });
    if (!SMOKE) updater.start();
    app.on('activate', () => openMainWindow());
  }).catch((error) => showStartupError(error));
}
