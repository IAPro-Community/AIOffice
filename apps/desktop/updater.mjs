// Atualizações do aplicativo. Mesmo caminho da linha 2.x, para quem tem a 2.4.x instalada chegar à 3.x:
// - Windows: baixa o AIOffice-Setup.exe da release oficial, confere tamanho e SHA-256 e abre o instalador.
// - Linux AppImage: electron-updater, pelo latest-linux.yml da release.
// - Linux DEB instalado pelo sistema: baixa o DEB da release oficial, confere tamanho e SHA-256 e o sistema instala,
//   pedindo a senha de administrador.
// - Linux em pasta do usuário (DEB extraído): baixa e confere o mesmo DEB, troca a pasta e guarda a anterior ao lado.
// - Outro Linux sem caminho seguro: só o aviso com o link das releases. macOS sem assinatura: desligado.
// Nada é baixado nem instalado sem a pessoa confirmar.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { compareStableVersions, downloadVerifiedInstaller, fetchLatestAIOfficeRelease, LINUX_DEB, verifyDownloadedInstaller, WINDOWS_INSTALLER } from './github-release-updater.mjs';
import { installDebWithSystem, preparePortableUpdate, swapPortable } from './linux-install.mjs';
import { updateStrategy } from './update-policy.mjs';

const RELEASES_URL = 'https://github.com/IAPro-Community/AIOffice/releases/latest';
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;
/** Modos que baixam um arquivo da release oficial e conferem o SHA-256 antes de instalar. */
const VERIFIED_DOWNLOAD_MODES = new Set(['github-installer', 'linux-deb', 'linux-portable']);
const usesVerifiedDownload = (mode) => VERIFIED_DOWNLOAD_MODES.has(mode);
const releaseAssetFor = (mode) => (mode === 'github-installer' ? WINDOWS_INSTALLER : LINUX_DEB);
const INSTALL_DETAIL = {
  'github-installer': 'Instalar agora fecha a central local e abre o instalador oficial do AIOffice. Ele preserva seus dados e configurações; confirme as etapas no instalador para concluir.',
  'linux-deb': 'Instalar agora pede a senha de administrador do sistema, atualiza o pacote do AIOffice e reabre o aplicativo. Seus dados e configurações ficam preservados.',
  'linux-portable': 'Instalar agora troca a pasta do aplicativo pela versão nova, guarda a anterior ao lado (para voltar atrás) e reabre o aplicativo. Seus dados e configurações ficam preservados.',
};

function launchInstaller(installerPath) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(installerPath, [], { detached: true, stdio: 'ignore', windowsHide: false });
    } catch (error) {
      reject(error);
      return;
    }
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

/**
 * @param {object} deps
 * @param {import('electron').App} deps.app
 * @param {import('electron').Dialog} deps.dialog
 * @param {import('electron').Shell} deps.shell
 * @param {object} deps.autoUpdater  autoUpdater do electron-updater
 * @param {() => import('electron').BrowserWindow | undefined} deps.getWindow
 * @param {(level: string, message: string) => void} deps.writeLog
 * @param {(state: object) => void} deps.onState  recebe o estado a cada mudança
 * @param {() => Promise<void>} deps.stopServices  encerra a central antes de instalar
 * @param {() => void} deps.allowQuit  libera o fechamento do aplicativo
 * @param {object} deps.release  metadados gravados no pacote (assinatura)
 * @param {object} [deps.linuxInstall]  resultado de `detectLinuxInstall`; só no Linux
 * @param {NodeJS.ProcessEnv} [deps.env]  ambiente do aplicativo
 * @param {typeof fetch} [deps.fetchImpl]  troca a rede nos testes
 * @param {object} [deps.linuxTools]  troca a instalação no Linux nos testes
 */
export function createUpdater({ app, dialog, shell, autoUpdater, getWindow, writeLog, onState, stopServices, allowQuit, release, linuxInstall, env = process.env, fetchImpl = fetch, linuxTools = { installDebWithSystem, preparePortableUpdate, swapPortable } }) {
  let state = { state: 'idle', currentVersion: app.getVersion(), progress: 0 };
  let checkPromise;
  let promptPromise;
  let downloaded;
  let dismissedVersion;
  let manualPending = false;
  let quietPending = false;
  let timer;

  const strategy = () => updateStrategy({ packaged: app.isPackaged, platform: process.platform, env, release, linux: linuxInstall });
  const box = (options) => {
    const window = getWindow();
    return window && !window.isDestroyed() ? dialog.showMessageBox(window, options) : dialog.showMessageBox(options);
  };
  function set(next) {
    state = { ...state, ...next, currentVersion: app.getVersion() };
    onState({ ...state });
  }
  function setProgress(percent) {
    const value = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
    set({ state: 'downloading', progress: value });
  }

  async function promptToInstall(info) {
    getWindow()?.setProgressBar(-1);
    set({ state: 'downloaded', latestVersion: info.version, progress: 100 });
    const { response } = await box({
      type: 'info',
      title: 'Atualização pronta',
      message: `A versão ${info.version} foi baixada e validada.`,
      detail: info.path
        ? INSTALL_DETAIL[strategy().mode] ?? INSTALL_DETAIL['github-installer']
        : 'Instalar agora fecha a central local e reinicia o aplicativo. As sessões dos agentes continuam nas ferramentas deles.',
      buttons: ['Instalar e reiniciar', 'Mais tarde'],
      defaultId: 0,
      cancelId: 1,
      noLink: true,
    });
    if (response !== 0) {
      dismissedVersion = info.version;
      return;
    }
    dismissedVersion = undefined;
    if (info.path) {
      if (!(await verifyDownloadedInstaller(info))) {
        downloaded = undefined;
        set({ state: 'error', latestVersion: info.version, message: 'A cópia baixada mudou depois da validação. Baixe a atualização novamente.' });
        return;
      }
      const mode = strategy().mode;
      if (mode === 'linux-deb' || mode === 'linux-portable') {
        await installOnLinux(info, mode);
        return;
      }
      try {
        await launchInstaller(info.path);
        set({ state: 'installing', latestVersion: info.version, releaseUrl: info.releaseUrl, progress: 100 });
        await stopServices();
        allowQuit();
        app.quit();
      } catch (error) {
        writeLog('error', `Could not start the verified update installer: ${error instanceof Error ? error.message : String(error)}`);
        set({ state: 'error', latestVersion: info.version, message: 'Não foi possível abrir o instalador. O AIOffice continua disponível.' });
        await box({ type: 'error', title: 'Atualização do AIOffice', message: 'Não foi possível abrir o instalador.', detail: 'O AIOffice continua disponível e seus dados não foram alterados.', buttons: ['Fechar'], noLink: true });
      }
      return;
    }
    await stopServices();
    allowQuit();
    autoUpdater.quitAndInstall(false, true);
  }

  /** Linux fora do AppImage: o DEB já está baixado e conferido. O aplicativo só fecha depois que a instalação deu certo. */
  async function installOnLinux(info, mode) {
    set({ state: 'installing', latestVersion: info.version, releaseUrl: info.releaseUrl, progress: 100 });
    let failure;
    try {
      if (mode === 'linux-deb') {
        const result = await linuxTools.installDebWithSystem(info.path);
        if (!result.ok) {
          failure = result.reason === 'not-authorized'
            ? { message: 'A instalação não foi autorizada.', detail: 'A senha de administrador não foi confirmada. O AIOffice continua na versão atual e nada foi alterado.' }
            : { message: 'O sistema não conseguiu instalar a atualização.', detail: 'O AIOffice continua disponível. Você também pode baixar o pacote DEB na página de releases e instalar pelo sistema.', log: result.detail ?? result.reason };
        }
      } else {
        const prepared = await linuxTools.preparePortableUpdate({ debPath: info.path, appDir: linuxInstall.appDir, exeName: linuxInstall.exeName });
        const { backupDir } = await linuxTools.swapPortable({ appDir: linuxInstall.appDir, ...prepared });
        writeLog('info', `Update ${info.version} installed in place; the previous copy was kept at ${backupDir}`);
      }
    } catch (error) {
      failure = { message: 'Não foi possível trocar a pasta do aplicativo pela versão nova.', detail: 'O AIOffice continua na versão atual e seus dados não foram alterados.', log: error instanceof Error ? error.message : String(error) };
    }
    if (failure) {
      if (failure.log) writeLog('error', `Linux update (${mode}) failed: ${failure.log}`);
      set({ state: 'error', latestVersion: info.version, message: failure.message });
      await box({ type: 'error', title: 'Atualização do AIOffice', message: failure.message, detail: failure.detail, buttons: ['Fechar'], noLink: true });
      return;
    }
    await stopServices();
    allowQuit();
    app.relaunch();
    app.quit();
  }

  async function promptToDownload(info, { manual = false } = {}) {
    if (!manual && dismissedVersion === info.version) return;
    if (downloaded?.version === info.version && await verifyDownloadedInstaller(downloaded)) return promptToInstall(downloaded);
    if (promptPromise) return promptPromise;
    const prompt = (async () => {
      set({ state: 'available', latestVersion: info.version, releaseUrl: info.releaseUrl, progress: 0 });
      const { response } = await box({
        type: 'info',
        title: 'Atualização do AIOffice',
        message: `A versão ${info.version} está disponível.`,
        detail: 'O AIOffice baixa a atualização em segundo plano, confere se ela é a publicada na release oficial e pede sua confirmação antes de instalar.',
        buttons: ['Baixar atualização', 'Mais tarde'],
        defaultId: 0,
        cancelId: 1,
        noLink: true,
      });
      if (response !== 0) {
        dismissedVersion = info.version;
        return;
      }
      set({ state: 'downloading', latestVersion: info.version, releaseUrl: info.releaseUrl, progress: 0 });
      try {
        if (usesVerifiedDownload(strategy().mode)) {
          downloaded = await downloadVerifiedInstaller(info, join(app.getPath('userData'), 'updates'), fetchImpl, setProgress);
          await promptToInstall(downloaded);
        } else {
          await autoUpdater.downloadUpdate();
        }
      } catch (error) {
        writeLog('error', `Update download failed: ${error instanceof Error ? error.message : String(error)}`);
        set({ state: 'error', latestVersion: info.version, message: 'Falha no download ou na validação da atualização.' });
        await box({ type: 'error', title: 'Atualização do AIOffice', message: 'Não foi possível baixar ou validar a atualização.', detail: 'Seus dados e a versão instalada não foram alterados.', buttons: ['Fechar'], noLink: true });
      }
    })();
    promptPromise = prompt.finally(() => { promptPromise = undefined; });
    return promptPromise;
  }

  async function explainManual(message, detail) {
    const { response } = await box({ type: 'info', title: 'Atualizações do AIOffice', message, detail, buttons: ['Abrir GitHub Releases', 'Fechar'], defaultId: 0, cancelId: 1, noLink: true });
    if (response === 0) void shell.openExternal(RELEASES_URL);
  }

  /**
   * `manual`: a pessoa pediu a verificação. `quiet`: o pedido veio do bloco "Sobre" da tela, que já mostra
   * o resultado; as janelas só de aviso ficam de fora. As perguntas de baixar e de instalar aparecem sempre.
   */
  async function check(manual = false, { quiet = false } = {}) {
    const current = strategy();
    const tell = manual && !quiet;
    if (current.mode === 'disabled') {
      if (tell && current.reason === 'unsigned-build') {
        await explainManual('Esta versão do macOS não recebe atualizações automáticas porque não tem assinatura Apple.', 'Baixe manualmente a versão mais recente na página oficial de releases do AIOffice.');
      } else if (tell) {
        await box({ type: 'info', title: 'Atualizações do AIOffice', message: 'Esta compilação não consulta releases automaticamente.', buttons: ['Fechar'], noLink: true });
      }
      return { ok: false, reason: current.reason };
    }
    if (current.mode === 'manual') {
      if (tell) {
        await explainManual('Esta instalação do AIOffice não pode se atualizar sozinha.', 'Baixe a versão mais recente em GitHub Releases: o AppImage se atualiza sozinho daí em diante; o DEB é instalado pelo sistema. Os dados do AIOffice ficam preservados na sua pasta de usuário.');
      }
      return { ok: false, reason: 'use-system-package-manager' };
    }
    if (checkPromise) return checkPromise;
    if (usesVerifiedDownload(current.mode)) {
      checkPromise = (async () => {
        set({ state: 'checking', message: undefined });
        try {
          const latest = await fetchLatestAIOfficeRelease(fetchImpl, releaseAssetFor(current.mode));
          const comparison = compareStableVersions(latest.version, app.getVersion());
          const available = comparison > 0;
          if (available) {
            void promptToDownload(latest, { manual });
          } else {
            const next = comparison < 0 ? 'ahead' : 'current';
            set({ state: next, latestVersion: latest.version, releaseUrl: latest.releaseUrl, progress: 0, message: undefined });
            if (tell) await box({ type: 'info', title: 'Atualizações', message: next === 'ahead' ? `Esta compilação (${app.getVersion()}) está à frente da última release pública (${latest.version}).` : 'Você está usando a versão estável mais recente do AIOffice.', buttons: ['Fechar'], noLink: true });
          }
          return { ok: true, available, version: latest.version };
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          writeLog('warn', `Stable GitHub release check failed: ${message}`);
          set({ state: 'error', message: 'Não foi possível consultar a release oficial do AIOffice.' });
          if (tell) await box({ type: 'error', title: 'Atualizações', message: 'Não foi possível consultar a release oficial do AIOffice.', detail: message, buttons: ['Fechar'], noLink: true });
          return { ok: false, reason: 'update-check-failed' };
        }
      })().finally(() => { checkPromise = undefined; });
      return checkPromise;
    }
    manualPending = manual;
    quietPending = quiet;
    checkPromise = autoUpdater.checkForUpdates()
      .then((result) => ({ ok: true, available: !!result?.isUpdateAvailable, version: result?.updateInfo?.version }))
      .catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        writeLog('warn', `Stable release check failed: ${message}`);
        set({ state: 'error', message: 'Não foi possível consultar o canal de atualizações.' });
        manualPending = false;
        return { ok: false, reason: 'update-check-failed' };
      })
      .finally(() => { checkPromise = undefined; });
    return checkPromise;
  }

  function schedule() {
    timer = setInterval(() => { void check(); }, CHECK_EVERY_MS);
    timer.unref();
    setTimeout(() => { void check(); }, 7_000).unref();
  }

  function start() {
    const current = strategy();
    if (current.mode === 'disabled') {
      set({ state: 'disabled', message: current.reason === 'updates-disabled-by-configuration' ? 'As atualizações automáticas foram desativadas nas configurações.' : 'Esta compilação não consulta releases automaticamente.' });
      return;
    }
    if (current.mode === 'manual') {
      set({ state: 'manual', message: 'Esta instalação não se atualiza sozinha. Baixe a versão nova na página de releases.' });
      return;
    }
    if (usesVerifiedDownload(current.mode)) {
      set({ state: 'idle', message: undefined });
      schedule();
      return;
    }
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    autoUpdater.allowDowngrade = false;
    autoUpdater.allowPrerelease = false;
    autoUpdater.channel = 'latest';
    autoUpdater.logger = {
      info: (message) => writeLog('info', `[updater] ${message}`),
      warn: (message) => writeLog('warn', `[updater] ${message}`),
      error: (message) => writeLog('error', `[updater] ${message}`),
      debug: (message) => writeLog('info', `[updater] ${message}`),
    };
    autoUpdater.on('checking-for-update', () => set({ state: 'checking' }));
    autoUpdater.on('update-available', (info) => {
      const manual = manualPending;
      manualPending = false;
      void promptToDownload(info, { manual });
    });
    autoUpdater.on('update-not-available', (info) => {
      set({ state: 'current', latestVersion: info.version, progress: 0 });
      if (manualPending && !quietPending) void box({ type: 'info', title: 'Atualizações', message: 'Você está usando a versão estável mais recente do AIOffice.', buttons: ['Fechar'], noLink: true });
      manualPending = false;
    });
    autoUpdater.on('download-progress', (progress) => setProgress(progress.percent));
    autoUpdater.on('update-downloaded', (info) => { void promptToInstall(info); });
    autoUpdater.on('error', (error) => {
      writeLog('error', `Automatic updater failed: ${error.message}`);
      getWindow()?.setProgressBar(-1);
      set({ state: 'error', message: 'A atualização não pôde ser instalada.' });
      if (manualPending && !quietPending) void box({ type: 'error', title: 'Atualizações', message: 'A atualização falhou. A versão instalada continua disponível.', detail: error.message, buttons: ['Fechar'], noLink: true });
      manualPending = false;
    });
    schedule();
  }

  return {
    start,
    check,
    state: () => ({ ...state }),
    /** Como esta instalação se atualiza: `automatic`, `github-installer`, `linux-deb`, `linux-portable`, `manual` ou `disabled`. */
    mode: () => strategy().mode,
    stop: () => clearInterval(timer),
  };
}
