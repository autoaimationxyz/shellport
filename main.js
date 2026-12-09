const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

const { SSHConnection, quote } = require('./ssh.js');
const sshConnection = new SSHConnection();

const remote = path.posix;

// Downloads (for drag-out) and edited files are staged here. Using the OS
// temp folder keeps this working once the app is packaged (the app folder
// itself is read-only then).
const TEMP_DIR = path.join(app.getPath('temp'), 'shellport');

const resetTempDir = () => {
    fs.rmSync(TEMP_DIR, { recursive: true, force: true });
    fs.mkdirSync(TEMP_DIR, { recursive: true });
};

// Each child window gets its data keyed by its own webContents id, so two
// windows opened at the same moment can never receive each other's file.
const pendingWindowData = new Map();

const createWindow = () => {
    const win = new BrowserWindow({
        width: 900,
        height: 640,
        webPreferences: { preload: path.join(__dirname, 'preload.js') },
    });
    win.loadFile(path.join(__dirname, 'index.html'));
};

const createChildWindow = (page, preload, size, data) => {
    const win = new BrowserWindow({
        ...size,
        webPreferences: { preload: path.join(__dirname, preload) },
    });
    pendingWindowData.set(win.webContents.id, data);
    win.on('closed', () => pendingWindowData.delete(win.webContents.id));
    win.loadFile(path.join(__dirname, page));
};

const takeWindowData = (event) => pendingWindowData.get(event.sender.id);

// Every handler returns { ok: true, ... } or { ok: false, error }, so the
// UI can always show what went wrong instead of failing silently.
const handle = (channel, fn) => {
    ipcMain.handle(channel, async (event, ...args) => {
        try {
            return { ok: true, ...(await fn(event, ...args)) };
        }
        catch (error) {
            console.error(`[${channel}]`, error);
            return { ok: false, error: error.message || String(error) };
        }
    });
};

const remotePath = (name) => remote.join(sshConnection.cwd, name);

app.whenReady().then(() => {
    resetTempDir();

    handle('fetch:root', handleFetchRoot);
    handle('open:folder', (event, folder) => exploreDirectory(folder));
    handle('open:file-text', handleOpenTextFile);

    handle('fetch:editor', (event) => takeWindowData(event));
    handle('save:editor', handleSaveEditor);

    handle('load:info', handleLoadInfo);
    handle('fetch:info', (event) => takeWindowData(event));

    handle('terminal:open', handleTerminalOpen);
    ipcMain.on('terminal:input', (event, data) => shells.get(event.sender.id)?.write(data));
    ipcMain.on('terminal:resize', (event, cols, rows) => shells.get(event.sender.id)?.setWindow(rows, cols, 0, 0));

    ipcMain.on('drag:from-server', handleDragFromServer);
    handle('drag:to-server', handleDragToServer);

    handle('delete:file', handleDeleteFile);
    handle('rename:file', handleRename);
    handle('create:folder', (event, name) => sshConnection.run(`mkdir -- ${quote(name)}`).then(() => ({})));
    handle('create:file', handleCreateFile);
    handle('paste:file', handlePaste);
    handle('compress:file', handleCompress);
    handle('extract:file', handleExtract);

    createWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
    sshConnection.dispose();
    fs.rmSync(TEMP_DIR, { recursive: true, force: true });
});

// ---------- Browsing ----------

const exploreDirectory = async (directory = '') => {
    if (directory === '..') {
        sshConnection.cwd = remote.dirname(sshConnection.cwd);
    }
    else if (directory && directory !== '.') {
        sshConnection.cwd = remote.join(sshConnection.cwd, directory);
    }

    // `file -0` ends each file name with a NUL byte, so names containing
    // spaces, colons or semicolons are parsed correctly.
    // `|| true` because `file` returns non-zero for an empty folder.
    const { stdout } = await sshConnection.run("file -0 -i -N -n -- ./* 2>/dev/null || true");

    const files = [];
    for (const line of stdout.split('\n')) {
        const nul = line.indexOf('\0');
        if (nul === -1) continue;

        const name = line.slice(0, nul).replace(/^\.\//, '');
        if (!name || name === '*') continue;

        const details = line.slice(nul + 1).replace(/^:\s*/, '');
        const [mime = '', charsetPart = ''] = details.split(';').map((part) => part.trim());
        const charset = charsetPart.replace('charset=', '');

        files.push({ name, mime, charset });
    }

    return { path: remote.basename(sshConnection.cwd) || '/', fullPath: sshConnection.cwd, files };
};

const handleFetchRoot = async () => {
    await sshConnection.connect();
    const { stdout } = await sshConnection.run('pwd', { cwd: undefined });
    sshConnection.cwd = stdout.trim();
    return exploreDirectory();
};

// ---------- Editor ----------

const handleOpenTextFile = async (event, name) => {
    const fullPath = remotePath(name);
    const localPath = path.join(TEMP_DIR, `edit-${Date.now()}-${path.basename(name)}`);

    // SFTP download keeps the file byte-for-byte (cat over exec can mangle
    // trailing newlines and very large files).
    await sshConnection.getFile(localPath, fullPath);
    const text = fs.readFileSync(localPath, 'utf8');
    fs.rmSync(localPath, { force: true });

    createChildWindow('editor.html', 'editor-preload.js', { width: 760, height: 560 }, { name, path: fullPath, text });
    return {};
};

const handleSaveEditor = async (event, fullPath, text) => {
    const localPath = path.join(TEMP_DIR, `save-${Date.now()}-${remote.basename(fullPath)}`);
    fs.writeFileSync(localPath, text, 'utf8');
    try {
        await sshConnection.putFile(localPath, fullPath);
    }
    finally {
        fs.rmSync(localPath, { force: true });
    }
    return {};
};

// ---------- Drag and drop ----------

const handleDragFromServer = async (event, name, mime) => {
    try {
        let localPath;

        if (mime === 'inode/directory') {
            const archive = `${name}.tar`;
            await sshConnection.run(`tar -cf ${quote(archive)} -- ${quote(name)}`);
            localPath = path.join(TEMP_DIR, archive);
            await sshConnection.getFile(localPath, remotePath(archive));
            await sshConnection.run(`rm -f -- ${quote(archive)}`);
        }
        else {
            localPath = path.join(TEMP_DIR, name);
            await sshConnection.getFile(localPath, remotePath(name));
        }

        event.sender.startDrag({ file: localPath, icon: path.join(__dirname, 'copy-icon.png') });
    }
    catch (error) {
        console.error('[drag:from-server]', error);
    }
};

const handleDragToServer = async (event, localPath) => {
    const target = remotePath(path.basename(localPath));
    if (fs.statSync(localPath).isDirectory()) {
        await sshConnection.putDirectory(localPath, target);
    }
    else {
        await sshConnection.putFile(localPath, target);
    }
    return {};
};

// ---------- File actions ----------

const handleDeleteFile = async (event, name) => {
    await sshConnection.run(`rm -rf -- ${quote(name)}`);
    return {};
};

const handleRename = async (event, oldName, newName) => {
    await sshConnection.run(`mv -n -- ${quote(oldName)} ${quote(newName)}`);
    return {};
};

const handleCreateFile = async (event, name) => {
    // `set -C` makes `>` refuse to overwrite an existing file.
    await sshConnection.run(`set -C && : > ${quote(name)}`);
    return {};
};

// Copy or move a file/folder (remembered by the UI's clipboard) into the
// current folder.
const handlePaste = async (event, sourcePath, mode) => {
    const command = mode === 'cut' ? 'mv -n' : 'cp -rn';
    await sshConnection.run(`${command} -- ${quote(sourcePath)} .`);
    return {};
};

const handleCompress = async (event, name) => {
    await sshConnection.run(`tar -czf ${quote(`${name}.tar.gz`)} -- ${quote(name)}`);
    return {};
};

const handleExtract = async (event, name) => {
    const command = /\.zip$/i.test(name)
        ? `unzip -o -- ${quote(name)}`
        : `tar -xf ${quote(name)}`;
    await sshConnection.run(command);
    return {};
};

// ---------- Get Info ----------

const handleLoadInfo = async (event, name) => {
    // %s size in bytes, %W birth time, %Y modify time (both as Unix seconds).
    // Birth time is 0 or "-" on file systems that don't record it.
    const { stdout: statOut } = await sshConnection.run(`stat -c '%s|%W|%Y' -- ${quote(name)}`);
    const [bytes, birth, modified] = statOut.trim().split('|');

    const { stdout: duOut } = await sshConnection.run(`du -sk -- ${quote(name)}`);
    const kilobytes = Number(duOut.split('\t')[0]);

    const { stdout: fileOut } = await sshConnection.run(`file -b -i -- ${quote(name)}`);
    const [mime = '', charset = ''] = fileOut.trim().split(';').map((part) => part.trim());

    const toDate = (seconds) => (Number(seconds) > 0 ? Number(seconds) * 1000 : null);

    const info = {
        File: name,
        Mime: mime,
        Charset: charset.replace('charset=', ''),
        Bytes: Number(bytes),
        Size: kilobytes,
        Created: toDate(birth),
        Modify: toDate(modified),
    };

    createChildWindow('info.html', 'info-preload.js', { width: 320, height: 340 }, info);
    return {};
};

// ---------- Terminal ----------
// A real interactive shell (a PTY on the server), so full-screen programs
// such as vim, top and htop work. Bytes flow both ways over IPC:
// keystrokes from xterm.js -> shell, shell output -> xterm.js.

const shells = new Map(); // webContents id -> ssh2 channel

const closeShell = (id) => {
    const shell = shells.get(id);
    if (shell) {
        shells.delete(id);
        shell.removeAllListeners();
        shell.end();
    }
};

const handleTerminalOpen = async (event, cols, rows) => {
    const { sender } = event;
    closeShell(sender.id);

    const shell = await sshConnection.ssh.requestShell({ term: 'xterm-256color', cols, rows });
    shells.set(sender.id, shell);

    shell.on('data', (chunk) => !sender.isDestroyed() && sender.send('terminal:data', chunk.toString('utf8')));
    shell.stderr.on('data', (chunk) => !sender.isDestroyed() && sender.send('terminal:data', chunk.toString('utf8')));
    shell.on('close', () => {
        if (shells.get(sender.id) === shell) shells.delete(sender.id);
        if (!sender.isDestroyed()) sender.send('terminal:exit');
    });
    sender.once('destroyed', () => closeShell(sender.id));

    // Start in the folder being browsed. The leading space keeps the
    // command out of the shell history.
    if (sshConnection.cwd) shell.write(` cd ${quote(sshConnection.cwd)} && clear\n`);
    return {};
};
