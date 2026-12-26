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
  onUpdateState: (listener) => {
    if (typeof listener !== 'function') throw new TypeError('listener must be a function');
    const wrapped = (_event, state) => listener(state);
    ipcRenderer.on('desktop:update-state', wrapped);
    return () => ipcRenderer.removeListener('desktop:update-state', wrapped);
  },
}));
