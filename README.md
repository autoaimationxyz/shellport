# Shellport

**A Finder-style desktop app for the files on your remote servers.**

Connect to any Linux server over SSH, then browse folders as icons, open code in a VS Code-grade editor, drag files in and out, and run commands in a built-in terminal. No `scp`, no `vim`, no memorising paths.

![Browsing a server](docs/browser.png)

## Features

| | |
|---|---|
| **Browse** | Folders and files as an icon grid. Double-click to open, back arrow to go up. |
| **Edit** | Text and code open in [Monaco](https://microsoft.github.io/monaco-editor/) (the editor inside VS Code) with syntax highlighting for 30+ languages. `Ctrl/Cmd + S` saves straight back to the server. |
| **Drag and drop** | Drag files or whole folders from your desktop into the window to upload. Drag a file out of the window to download it (folders are packed into a `.tar` first). |
| **File actions** | Right-click for Get Info, Cut, Copy, Paste, Rename, Compress (`.tar.gz`), Extract (`.zip`, `.tar.*`), Delete, New File and New Folder. |
| **Terminal** | A real interactive shell on the server, opened in the folder you're browsing. Full-screen programs like `vim`, `top` and `htop` work, along with colours, tab completion and history. |
| **Get Info** | Type, size, created and modified dates in a small inspector window. |

<p>
  <img src="docs/context-menu.png" width="49%" alt="Right-click menu">
  <img src="docs/terminal.png" width="49%" alt="Built-in terminal">
</p>
<p>
  <img src="docs/terminal-vim.png" width="49%" alt="vim running in the built-in terminal">
  <img src="docs/editor.png" width="49%" alt="Code editor">
</p>
<p>
  <img src="docs/info.png" width="30%" alt="Get Info window">
</p>

## Getting started

Requires [Node.js](https://nodejs.org/) 20 or newer, and a server you can reach over SSH.

```bash
git clone https://github.com/autoaimationxyz/shellport.git
cd shellport
npm install

cp ssh-config.example.js ssh-config.js   # then fill in your server details
npm start
```

`ssh-config.js` is git-ignored, so your host and credentials never get committed. Key-based login is recommended; password login works too.

## How it works

```
┌──────────────────────────── Electron app ────────────────────────────┐
│                                                                      │
│  Renderer windows (HTML/CSS/JS)          Main process (Node.js)      │
│  ┌──────────────────────────┐   IPC    ┌───────────────────────────┐ │
│  │ index.html   file browser│ ───────▶ │ main.js   IPC handlers    │ │
│  │   + xterm.js terminal    │ ◀─────── │ ssh.js    one SSH session │─┼──▶ Server
│  │ editor.html  Monaco      │  {ok,…}  │       (exec, SFTP, PTY)   │ │    (SSH)
│  │ info.html    Get Info    │          │                           │ │
│  └──────────────────────────┘          └───────────────────────────┘ │
│        ▲ preload.js exposes a small, fixed API (contextBridge)       │
└──────────────────────────────────────────────────────────────────────┘
```

- **Process split.** Electron runs a Node.js *main process* and one Chromium *renderer* per window. Only the main process holds the SSH connection. The windows are plain web pages with no Node access (context isolation). They can only call the handful of functions that `preload.js` exposes through `contextBridge`, such as `openFolder`, `renameFile` or `saveEditor`.
- **One connection, two channels.** [`node-ssh`](https://github.com/steelbrain/node-ssh) (built on `ssh2`) runs shell commands for listing and file actions, and uses **SFTP** for byte-exact uploads, downloads and saves.
- **Detecting file types.** Each folder listing runs `file -0 -i` on the server, which returns every entry's MIME type and charset. The UI uses that to pick the icon and decide whether a double-click opens a folder or the editor. The `-0` flag NUL-terminates names, so names with spaces, colons or semicolons parse correctly.
- **Safe commands.** Every file name is single-quoted for the remote shell (`quote()` in `ssh.js`) and placed after `--`. A file called `x; rm -rf ~` is treated as a name, never run as a command. Failures are detected by **exit code**, not by "anything on stderr".
- **Consistent errors.** Every IPC handler returns `{ ok: true, … }` or `{ ok: false, error }`, and the UI shows errors in a toast instead of failing silently.
- **Window data.** The editor and info windows get their data keyed by their own `webContents.id`, so two windows opened at once can't swap contents.
- **The terminal.** Opening the panel requests a **PTY shell** on the server (`xterm-256color`) over the same SSH connection. Keystrokes from [xterm.js](https://xtermjs.org/) are sent to the shell over IPC, and the shell's output is streamed back and rendered by xterm.js. Resizing the window resizes the remote terminal, so full-screen programs redraw correctly. Each window gets its own shell, which is closed when the window closes.

## Project structure

```
main.js              Electron main process: windows + all IPC handlers
ssh.js               SSH/SFTP connection wrapper and shell quoting
preload.js           API exposed to the browser window
editor-preload.js    API exposed to the editor window
info-preload.js      API exposed to the info window
index.html / src/index.js     File browser, context menu, dialogs
src/terminal.js               xterm.js terminal wired to the remote shell
editor.html / src/editor.js   Monaco editor + save
info.html / src/info.js       Get Info window
styles/              CSS
ssh-config.example.js
```

## Limitations and roadmap

- One server per session. Next step: a connection screen with saved hosts.
- Hidden (dot) files aren't listed yet.
- Packaged installers (`electron-builder`) for macOS, Windows and Linux.

## Tech

Electron · Node.js · SSH / SFTP / PTY (`node-ssh`, `ssh2`) · xterm.js · Monaco Editor · vanilla JavaScript, HTML and CSS

Terminal font: [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (SIL Open Font License), installed from npm via Fontsource.
