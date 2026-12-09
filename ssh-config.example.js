// Copy this file to ssh-config.js and fill in your server's details.
// ssh-config.js is git-ignored, so your credentials never get committed.
// All options: https://github.com/mscdex/ssh2#client-methods (connect)

const os = require('os');
const path = require('path');

module.exports = {
    host: 'your-server.example.com',
    port: 22,
    username: 'ubuntu',

    // Recommended: log in with an SSH key.
    privateKeyPath: path.join(os.homedir(), '.ssh', 'id_ed25519'),
    // passphrase: 'only-if-your-key-has-one',

    // Or, with a password instead of a key:
    // password: 'your-password',
};
