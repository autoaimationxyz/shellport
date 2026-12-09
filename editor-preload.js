const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    fetchEditor: () => ipcRenderer.invoke('fetch:editor'),
    saveEditor: (path, text) => ipcRenderer.invoke('save:editor', path, text),
});
