const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('feimaoDesktop', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
  setFullscreen: (on) => ipcRenderer.invoke('set-fullscreen', on),
  onFullscreen: (cb) => {
    const listener = (_event, full) => cb(Boolean(full));
    ipcRenderer.on('fullscreen-change', listener);
    return () => ipcRenderer.removeListener('fullscreen-change', listener);
  },
});
