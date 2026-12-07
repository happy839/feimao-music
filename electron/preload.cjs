const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('feimaoDesktop', {
  pickFolder: () => ipcRenderer.invoke('pick-folder'),
});
