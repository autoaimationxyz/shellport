const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    fetchInfo: () => ipcRenderer.invoke('fetch:info'),
});
