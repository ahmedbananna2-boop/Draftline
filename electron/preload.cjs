const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('draftlineDesktop', {
  platform: process.platform,
  saveFile: (filename, data, mime) =>
    ipcRenderer.invoke('file:save', { filename, data, mime }),
});
