let unsaved = false;
let saving = false;
let file = null;
let editor = null;

const updateTitle = () => {
    document.title = `${unsaved ? '● ' : ''}${file.name} | Shellport Editor`;
};

const showStatus = (message, isError = false) => {
    const status = document.getElementById('status');
    status.innerText = message;
    status.classList.toggle('error', isError);
    status.classList.add('visible');
    clearTimeout(showStatus.timer);
    showStatus.timer = setTimeout(() => status.classList.remove('visible'), isError ? 6000 : 2000);
};

const save = async () => {
    if (!editor || saving) return;
    saving = true;
    showStatus('Saving…');

    const result = await window.electronAPI.saveEditor(file.path, editor.getValue());
    saving = false;

    if (!result.ok) {
        showStatus(`Could not save: ${result.error}`, true);
        return;
    }

    unsaved = false;
    updateTitle();
    showStatus('Saved');
};

require.config({ paths: { vs: 'node_modules/monaco-editor/min/vs' } });

require(['vs/editor/editor.main'], async function () {
    const response = await window.electronAPI.fetchEditor();
    if (!response.ok) {
        document.getElementById('container').innerText = response.error;
        return;
    }
    file = response;

    editor = monaco.editor.create(document.getElementById('container'), {
        value: file.text,
        language: GetHighlightingByExtension(file.name),
        theme: 'vs-dark',
        automaticLayout: true,
    });

    editor.onDidChangeModelContent(() => {
        if (!unsaved) {
            unsaved = true;
            updateTitle();
        }
    });

    // Ctrl+S on Windows/Linux, Cmd+S on macOS.
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, save);

    updateTitle();
});

const GetHighlightingByExtension = (name) => {
    switch (name.split('.').pop()) {
        case 'asm':
            return 'asm';
        case 'bat':
            return 'bat';
        case 'c':
            return 'c';
        case 'cpp':
            return 'cpp';
        case 'cs':
            return 'csharp';
        case 'go':
            return 'go';
        case 'java':
            return 'java';
        case 'js':
            return 'javascript';
        case 'jsx':
            return 'javascriptreact';
        case 'lua':
            return 'lua';
        case 'php':
            return 'php';
        case 'pl':
            return 'perl';
        case 'ps1':
            return 'powershell';
        case 'rb':
            return 'ruby';
        case 'rs':
            return 'rust';
        case 'sql':
            return 'sql';
        case 'swift':
            return 'swift';
        case 'vb':
            return 'vb';
        case 'vue':
            return 'vue';
        case 'yaml':
            return 'yaml';
        case 'yml':
            return 'yaml';
        case 'txt':
            return 'plaintext';
        case 'text':
            return 'plaintext';
        case 'md':
            return 'markdown';
        case 'html':
            return 'html';
        case 'css':
            return 'css';
        case 'json':
            return 'json';
        case 'py':
            return 'python';
        case 'sh':
            return 'shell';
        case 'ts':
            return 'typescript';
        case 'tsx':
            return 'typescriptreact';
        case 'cjs':
            return 'javascript';
        case 'mjs':
            return 'javascript';
        case 'xml':
            return 'xml';
        default:
            return 'plaintext';
    }
}