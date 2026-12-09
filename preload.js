const { contextBridge, ipcRenderer, webUtils } = require('electron');

// Only these named functions are exposed to the page. The page itself never
// gets Node.js or the SSH connection (Electron's context isolation).
contextBridge.exposeInMainWorld('electronAPI', {
    fetchRoot: () => ipcRenderer.invoke('fetch:root'),
    openFolder: (folder) => ipcRenderer.invoke('open:folder', folder),

    dragFromServer: (name, mime) => ipcRenderer.send('drag:from-server', name, mime),
    // Newer Electron no longer puts a `path` on dropped File objects;
    // webUtils is the supported way to get it.
    dragToServer: (file) => ipcRenderer.invoke('drag:to-server', webUtils.getPathForFile(file)),

    getInfo: (name) => ipcRenderer.invoke('load:info', name),
    openTextFile: (name) => ipcRenderer.invoke('open:file-text', name),

    deleteFile: (name) => ipcRenderer.invoke('delete:file', name),
    renameFile: (oldName, newName) => ipcRenderer.invoke('rename:file', oldName, newName),
    createFolder: (name) => ipcRenderer.invoke('create:folder', name),
    createFile: (name) => ipcRenderer.invoke('create:file', name),
    pasteFile: (sourcePath, mode) => ipcRenderer.invoke('paste:file', sourcePath, mode),
    compressFile: (name) => ipcRenderer.invoke('compress:file', name),
    extractFile: (name) => ipcRenderer.invoke('extract:file', name),

    openTerminal: (cols, rows) => ipcRenderer.invoke('terminal:open', cols, rows),
    writeTerminal: (data) => ipcRenderer.send('terminal:input', data),
    resizeTerminal: (cols, rows) => ipcRenderer.send('terminal:resize', cols, rows),
    onTerminalData: (callback) => ipcRenderer.on('terminal:data', (event, data) => callback(data)),
    onTerminalExit: (callback) => ipcRenderer.on('terminal:exit', () => callback()),
});
