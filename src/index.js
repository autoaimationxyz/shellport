let loadingPath = true;
let showTerminal = false;
let currentPath = '';

// Remembers a file picked with Copy or Cut until it is pasted.
let clipboard = null;

const terminalShown = new CustomEvent("terminal-shown");

document.addEventListener('drop', async (event) => {
    event.preventDefault();
    event.stopPropagation();
 
    updateTitle('Uploading…');
    for (const f of event.dataTransfer.files) {
        const result = await window.electronAPI.dragToServer(f);
        if (!result.ok) showError(`Could not upload ${f.name}: ${result.error}`);
    }

    loadingPath = false;
    refreshDirectory();
});
 
document.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.stopPropagation();
});

document.getElementById('back-logo').onclick = () => navigateBack();

document.getElementById('contents').onclick = (event) => {
    hideContextMenu();

    if (event.target.id !== 'contents') return;

    const selected = document.getElementsByClassName('selected');
    for (const element of selected) {
        element.classList.remove('selected');
    }
}

document.getElementById('contents').oncontextmenu = (event) => {
    if (event.target.id !== 'contents') return;

    const selected = document.getElementsByClassName('selected');
    for (const element of selected) {
        element.classList.remove('selected');
    }

    generateContextMenu(event);
}

const includesAny = (string, array) => {
    for (const item of array) {
        if (string.includes(item)) return true;
    }
    return false;
}

const GetImageByNameAndMime = (name, mime) => {
    if (mime === 'inode/directory') return 'folder';
    if (includesAny(name, ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'svg', 'webp'])) return 'image';
    return 'file';
}

const GetExecutionByMimeAndCharset = (name, mime, binary) => {
    if (mime === 'inode/directory') return navigateTo(name);
    if (mime === 'inode/x-empty' || mime.startsWith('text/') || includesAny(binary, ['ascii', 'utf-8', 'utf-16', 'unicode'])) return openTextFile(name);
    showError(`"${name}" isn't a text file, so it can't be opened in the editor. Drag it to your desktop to download it.`);
}

const updateTitle = (title) => {
    title === '...' ? loadingPath = true : loadingPath = false;
    document.getElementById('title-text').innerText = title;
}

const fetchRoot = async () => {
    const rootFolder = await window.electronAPI.fetchRoot();
    if (!rootFolder.ok) {
        updateTitle('Not connected');
        showError(`Could not connect: ${rootFolder.error}. Check ssh-config.js.`);
        return;
    }
    renderCurrentPath(rootFolder);
}

const navigateTo = async (folder) => {
    const contents = document.getElementById('contents');
    contents.innerHTML = '';
    updateTitle('...');

    const newFolder = await window.electronAPI.openFolder(folder);
    renderCurrentPath(newFolder);
}

const openTextFile = async (file) => {
    const result = await window.electronAPI.openTextFile(file);
    if (!result.ok) showError(`Could not open ${file}: ${result.error}`);
}

const navigateBack = async () => {
    if (loadingPath) return;

    const contents = document.getElementById('contents');
    contents.innerHTML = '';
    updateTitle('...');

    const newFolder = await window.electronAPI.openFolder('..');
    renderCurrentPath(newFolder);
}

const refreshDirectory = async () => {
    if (loadingPath) return;

    const contents = document.getElementById('contents');
    contents.innerHTML = '';
    updateTitle('...');

    const newFolder = await window.electronAPI.openFolder('.');
    renderCurrentPath(newFolder);
}

const renderCurrentPath = (pathObject) => {
    if (!pathObject.ok) {
        updateTitle(currentPath ? currentPath.split('/').pop() || '/' : 'Error');
        showError(pathObject.error);
        return;
    }

    currentPath = pathObject.fullPath;
    updateTitle(pathObject.path);

    const contents = document.getElementById('contents');

    for (const file of pathObject.files) {
        const fileElement = renderByMime(file);
        contents.appendChild(fileElement);
    }
}

const renderByMime = (file) => {
    const fileElement = document.createElement('div');
    fileElement.classList.add('file');
    fileElement.draggable = true;

    const fileIcon = document.createElement('img');
    fileIcon.classList.add('file-icon');
    fileIcon.src = `./assets/file-types/${GetImageByNameAndMime(file.name, file.mime)}.svg`;
    fileIcon.alt = file.mime;

    fileIcon.width = 80;
    fileIcon.height = 80;

    const fileName = document.createElement('p');
    fileName.classList.add('file-name');
    fileName.innerText = file.name;

    fileElement.appendChild(fileIcon);
    fileElement.appendChild(fileName);

    fileElement.onclick = async () => {
        const selectedFiles = document.querySelectorAll('.selected');
        for (const file of selectedFiles) {
            if (file !== fileElement) file.classList.remove('selected');
        }

        fileElement.classList.toggle('selected');
    }

    fileElement.oncontextmenu = async (event) => {
        const selectedFiles = document.querySelectorAll('.selected');
        for (const file of selectedFiles) {
            if (file !== fileElement) file.classList.remove('selected');
        }

        fileElement.classList.add('selected');
        generateContextMenu(event);
    }

    fileElement.ondblclick = async () => {
        GetExecutionByMimeAndCharset(file.name, file.mime, file.charset);
    }

    fileElement.ondragstart = (event) => {
        event.preventDefault();
        window.electronAPI.dragFromServer(file.name, file.mime);
    }

    return fileElement;
}

window.onload = () => {
    fetchRoot();
}

const generateContextMenu = (event) => {
    const contextMenu = document.getElementById('context-menu');

    contextMenu.style.position = 'fixed';
    contextMenu.style.display = 'block';

    contextMenu.style.top = `${event.clientY}px`;
    contextMenu.style.left = `${event.clientX}px`;

    const optionsList = generateOptionsListFromElement(event);
    const optionElements = generateContextMenuOptions(optionsList);
    
    contextMenu.innerHTML = '';
    for (const option of optionElements) {
        contextMenu.appendChild(option);
    }

    if (contextMenu.getBoundingClientRect().right > document.body.clientWidth) {
        contextMenu.style.left = `${event.clientX - contextMenu.getBoundingClientRect().width}px`;
    }

    if (contextMenu.getBoundingClientRect().bottom > document.body.clientHeight) {
        contextMenu.style.top = `${event.clientY - contextMenu.getBoundingClientRect().height}px`;
    }

    if (contextMenu.getBoundingClientRect().left < 0) {
        contextMenu.style.left = '0px';
    }

    if (contextMenu.getBoundingClientRect().top < 0) {
        contextMenu.style.top = '0px';
    }
}

const generateContextMenuOptions = (options) => {
    const optionElements = [];

    for (const option of options) {
        const optionElement = document.createElement('div');
        optionElement.classList.add('context-menu-option');
        optionElement.innerText = option.name;

        optionElement.onclick = () => option.action();
        optionElements.push(optionElement);
    }

    return optionElements;
}

const hideContextMenu = () => {
    const contextMenu = document.getElementById('context-menu');
    contextMenu.style.display = 'none';
}

// Runs a file action, then shows any error and refreshes the folder.
const runAction = async (action, failureMessage) => {
    hideContextMenu();
    const result = await action();
    if (result && !result.ok) showError(`${failureMessage}: ${result.error}`);
    refreshDirectory();
};

const isArchive = (name, mime) => includesAny(mime, ['zip', 'x-tar', 'gzip', 'x-bzip2', 'x-xz'])
    || /\.(zip|tar|tar\.gz|tgz|tar\.bz2|tar\.xz)$/i.test(name);

const generateOptionsListFromElement = (event) => {
    const file = getFileFromClickPosition(event);

    if (file) {
        const mime = file.querySelector('.file-icon').alt;
        const name = file.querySelector('.file-name').innerText;
        const fullPath = `${currentPath.replace(/\/$/, '')}/${name}`;

        const options = [
            {
                name: 'Get Info',
                action: async () => {
                    hideContextMenu();
                    const result = await window.electronAPI.getInfo(name);
                    if (!result.ok) showError(`Could not read info: ${result.error}`);
                },
            },
            { name: 'Cut', action: () => { clipboard = { path: fullPath, name, mode: 'cut' }; hideContextMenu(); } },
            { name: 'Copy', action: () => { clipboard = { path: fullPath, name, mode: 'copy' }; hideContextMenu(); } },
            {
                name: 'Rename',
                action: async () => {
                    hideContextMenu();
                    const newName = await askForText('Rename', name);
                    if (!newName || newName === name) return;
                    if (newName.includes('/')) return showError('A name cannot contain "/".');
                    runAction(() => window.electronAPI.renameFile(name, newName), 'Could not rename');
                },
            },
        ];

        if (isArchive(name, mime)) {
            options.push({ name: 'Extract', action: () => runAction(() => window.electronAPI.extractFile(name), 'Could not extract') });
        }
        else {
            options.push({ name: 'Compress', action: () => runAction(() => window.electronAPI.compressFile(name), 'Could not compress') });
        }

        options.push({
            name: 'Delete',
            action: async () => {
                hideContextMenu();
                if (!window.confirm(`Delete "${name}"? This is permanent and cannot be undone.`)) return;
                runAction(() => window.electronAPI.deleteFile(name), 'Could not delete');
            },
        });

        return options;
    }

    const options = [
        {
            name: 'New Folder',
            action: async () => {
                hideContextMenu();
                const name = await askForText('New folder name', 'untitled folder');
                if (!name) return;
                if (name.includes('/')) return showError('A name cannot contain "/".');
                runAction(() => window.electronAPI.createFolder(name), 'Could not create folder');
            },
        },
        {
            name: 'New File',
            action: async () => {
                hideContextMenu();
                const name = await askForText('New file name', 'untitled.txt');
                if (!name) return;
                if (name.includes('/')) return showError('A name cannot contain "/".');
                runAction(() => window.electronAPI.createFile(name), 'Could not create file');
            },
        },
    ];

    if (clipboard) {
        options.push({
            name: `Paste "${clipboard.name}"`,
            action: () => {
                const { path, mode } = clipboard;
                if (mode === 'cut') clipboard = null;
                runAction(() => window.electronAPI.pasteFile(path, mode), 'Could not paste');
            },
        });
    }

    options.push({
        name: showTerminal ? 'Hide Terminal' : 'Show Terminal',
        action: () => {
            showTerminal ? document.body.classList.remove('terminal-shown') : document.body.classList.add('terminal-shown');
            showTerminal = !showTerminal;
            showTerminal && document.dispatchEvent(terminalShown);
            hideContextMenu();
        },
    });

    return options;
}

// ---------- Small dialogs ----------
// Electron does not support window.prompt(), so names are asked for with
// this in-page dialog instead.
const askForText = (label, defaultValue = '') => new Promise((resolve) => {
    const dialog = document.getElementById('dialog');
    const input = document.getElementById('dialog-input');
    document.getElementById('dialog-label').innerText = label;
    input.value = defaultValue;
    dialog.classList.add('visible');
    input.focus();

    // Select the name without its extension, like Finder does.
    const dot = defaultValue.lastIndexOf('.');
    input.setSelectionRange(0, dot > 0 ? dot : defaultValue.length);

    const finish = (value) => {
        dialog.classList.remove('visible');
        document.getElementById('dialog-ok').onclick = null;
        document.getElementById('dialog-cancel').onclick = null;
        input.onkeydown = null;
        resolve(value === null ? null : value.trim());
    };

    document.getElementById('dialog-ok').onclick = () => finish(input.value);
    document.getElementById('dialog-cancel').onclick = () => finish(null);
    input.onkeydown = (event) => {
        event.stopPropagation();
        if (event.key === 'Enter') finish(input.value);
        if (event.key === 'Escape') finish(null);
    };
});

const isDialogOpen = () => document.getElementById('dialog').classList.contains('visible');

const showError = (message) => {
    const toast = document.getElementById('toast');
    toast.innerText = message;
    toast.classList.add('visible');
    clearTimeout(showError.timer);
    showError.timer = setTimeout(() => toast.classList.remove('visible'), 6000);
};

const getFileFromClickPosition = (event) => {
    const elements = document.elementsFromPoint(event.clientX, event.clientY);

    for (const element of elements) {
        if (element.classList.contains('file')) return element;
    }
}