const { NodeSSH } = require('node-ssh');
const config = require('./ssh-config');

// Quote a value so the remote shell treats it as one literal argument.
// Without this, a file named `a b.txt` breaks commands, and a name like
// `x; rm -rf ~` would run as a command.
const quote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;

class SSHConnection {
    cwd = '';

    constructor() {
        this.ssh = new NodeSSH();
    }

    async connect() {
        if (this.ssh.isConnected()) return;
        await this.ssh.connect(config);
    }

    // Runs a command and throws if it exits with a non-zero code.
    // (Checking the exit code is more reliable than checking stderr,
    // because many tools print warnings to stderr even when they succeed.)
    async run(command, options = {}) {
        const result = await this.ssh.execCommand(command, { cwd: this.cwd, ...options });
        if (result.code !== 0 && result.code !== null) {
            throw new Error(result.stderr || `Command failed with exit code ${result.code}`);
        }
        return result;
    }

    async execCommand(command, options) {
        return await this.ssh.execCommand(command, options);
    }

    async putFile(localPath, remotePath) {
        return await this.ssh.putFile(localPath, remotePath);
    }

    async getFile(localPath, remotePath) {
        return await this.ssh.getFile(localPath, remotePath);
    }

    async putDirectory(localPath, remotePath) {
        return await this.ssh.putDirectory(localPath, remotePath, { recursive: true });
    }

    dispose() {
        return this.ssh.dispose();
    }
}

module.exports = { SSHConnection, quote };
