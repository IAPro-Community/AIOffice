const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aiofficeDesktop', Object.freeze({
  getStatus: () => ipcRenderer.invoke('desktop:get-status'),
  // `quiet: true`: a tela mostra o resultado; o aplicativo só abre as perguntas de baixar e instalar.
  checkForUpdates: (options) => ipcRenderer.invoke('desktop:check-updates', { quiet: options?.quiet === true }),
  getUpdateState: () => ipcRenderer.invoke('desktop:get-update-state'),
  // Partes opcionais (terminal e celular). Mudar sempre passa por uma pergunta do aplicativo.
  getFeatures: () => ipcRenderer.invoke('desktop:get-features'),
  setFeature: (name, on) => ipcRenderer.invoke('desktop:set-feature', String(name), on === true),
  pickFolder: () => ipcRenderer.invoke('desktop:pick-folder'),
  // Ferramentas (Codex CLI, Claude Code, OMP): instalar, entrar na conta e reiniciar passam por pergunta do aplicativo.
  getProviderTools: () => ipcRenderer.invoke('desktop:get-provider-tools'),
  installProviderTool: (id) => ipcRenderer.invoke('desktop:install-provider-tool', String(id)),
  cancelProviderInstall: () => ipcRenderer.invoke('desktop:cancel-provider-install'),
  openProviderLogin: (id) => ipcRenderer.invoke('desktop:open-provider-login', String(id)),
  restartAfterProviderInstall: () => ipcRenderer.invoke('desktop:restart-after-provider-install'),
  // Ponte com a extensão do Chrome: só a situação, para a aba Extensão das Configurações.
  getChromeExtensionState: () => ipcRenderer.invoke('desktop:get-chrome-extension-state'),
  onUpdateState: (listener) => {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    const wrapped = (_event, state) => listener(state);
    ipcRenderer.on('desktop:update-state', wrapped);
    return () => ipcRenderer.removeListener('desktop:update-state', wrapped);
  },
  onProviderToolsState: (listener) => {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    const wrapped = (_event, state) => listener(state);
    ipcRenderer.on('desktop:provider-tools-state', wrapped);
    return () => ipcRenderer.removeListener('desktop:provider-tools-state', wrapped);
  },
}));
