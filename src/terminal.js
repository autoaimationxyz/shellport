// Live terminal: xterm.js in the window, an interactive shell (PTY) on
// the server. The shell starts the first time the panel is opened.

const term = new Terminal({
    fontFamily: "'JetBrains Mono', monospace",
    fontSize: 13,
    cursorBlink: true,
    scrollback: 5000,
    theme: { background: '#1E1E1E', foreground: '#E6E6E6', cursor: '#E6E6E6' },
});
const fitAddon = new FitAddon.FitAddon();
term.loadAddon(fitAddon);

let terminalOpen = false;
let terminalStarting = false;

window.electronAPI.onTerminalData((data) => term.write(data));
window.electronAPI.onTerminalExit(() => {
    terminalOpen = false;
    term.write('\r\n\x1b[90m[Session ended. Hide and show the terminal to start a new one.]\x1b[0m\r\n');
});

term.onData((data) => {
    if (terminalOpen) window.electronAPI.writeTerminal(data);
});
term.onResize(({ cols, rows }) => {
    if (terminalOpen) window.electronAPI.resizeTerminal(cols, rows);
});

const startTerminal = async () => {
    if (terminalStarting) return;

    if (!term.element) {
        terminalStarting = true;
        // The font must be loaded before xterm measures the character grid,
        // otherwise letters end up spaced for a different font.
        await Promise.all([
            document.fonts.load("13px 'JetBrains Mono'", 'abc'),
            document.fonts.load("bold 13px 'JetBrains Mono'", 'abc'),
        ]);
        term.open(document.getElementById('terminal'));
        terminalStarting = false;
    }
    fitAddon.fit();
    term.focus();

    if (terminalOpen) return;
    terminalStarting = true;

    const result = await window.electronAPI.openTerminal(term.cols, term.rows);
    terminalStarting = false;

    if (!result.ok) {
        showError(`Could not start the terminal: ${result.error}`);
        return;
    }
    terminalOpen = true;
};

document.addEventListener('terminal-shown', startTerminal);
window.addEventListener('resize', () => {
    if (showTerminal && term.element) fitAddon.fit();
});
