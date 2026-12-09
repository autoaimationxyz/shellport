const fetchInfo = async () => {
    const info = await window.electronAPI.fetchInfo();
    if (!info.ok) {
        document.getElementById('info').innerText = info.error;
        return;
    }
    document.title = `${info.File} | Shellport Info`;
    renderInfo(info);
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

const renderByMime = (file) => {
    const fileElement = document.createElement('div');
    fileElement.classList.add('file-info');

    const fileIcon = document.createElement('img');
    fileIcon.classList.add('file-icon');
    fileIcon.src = `./assets/file-types/${GetImageByNameAndMime(file['File'], file['Mime'])}.svg`;
    fileIcon.alt = file['Mime'];

    fileIcon.width = 128;
    fileIcon.height = 128;

    const fileName = document.createElement('p');
    fileName.classList.add('file-name-info');
    fileName.innerText = file['File'];

    const fileSize = document.createElement('p');
    fileSize.classList.add('file-size-text');
    fileSize.innerText = `Size ${convertToHumanReadable(file['Size'])}`;

    const fileCreated = document.createElement('p');
    fileCreated.classList.add('file-info-text');
    fileCreated.innerText = `Created: ${file['Created'] ? formatTimestampToHumanReadable(file['Created']) : 'Not recorded by this server'}`;

    const fileModified = document.createElement('p');
    fileModified.classList.add('file-info-text');
    fileModified.innerText = `Modified: ${formatTimestampToHumanReadable(file['Modify'])}`;

    fileElement.appendChild(fileIcon);
    fileElement.appendChild(fileName);
    fileElement.appendChild(fileSize);
    fileElement.appendChild(fileCreated);
    fileElement.appendChild(fileModified);

    return fileElement;
}

const renderInfo = (info) => {
    const infoElement = document.getElementById('info');
    infoElement.innerHTML = '';

    infoElement.appendChild(renderByMime(info));
}

window.onload = () => {
    fetchInfo();
}

// Takes a size in kilobytes (as reported by `du -sk`).
const convertToHumanReadable = (kilobytes) => {
    if (!kilobytes || kilobytes < 1) return '0 KB';
    const units = ['KB', 'MB', 'GB', 'TB', 'PB'];
    const i = Math.min(Math.floor(Math.log(kilobytes) / Math.log(1024)), units.length - 1);
    return `${(kilobytes / Math.pow(1024, i)).toFixed(2) * 1} ${units[i]}`;
}

const formatHumanDate = (time) => {
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const month = months[time.getMonth()];
    const day = time.getDate();
    const year = time.getFullYear();

    return `${month} ${day}, ${year}`;
}

const formatTo12HourTime = (time) => {
    const hours = time.getHours();
    const minutes = time.getMinutes();
    //const seconds = time.getSeconds();
    
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const hours12 = hours % 12;
    
    const hours12String = hours12 ? hours12 : 12;
    const minutesString = minutes < 10 ? '0' + minutes : minutes;
    //const secondsString = seconds < 10 ? '0' + seconds : seconds;

    return `${hours12String}:${minutesString} ${ampm}`;
}

const formatTimestampToHumanReadable = (timestamp) => {
    const date = new Date(timestamp);
    return `${formatHumanDate(date)}, at ${formatTo12HourTime(date)}`;
}