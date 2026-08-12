// Script de test backend acte-chirurgical fiable — écrit la sortie dans jest-acte.log
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const node = 'C:/Program Files/nodejs/node.exe';
const jest = path.join(root, 'node_modules', 'jest', 'bin', 'jest.js');
const config = path.join(root, 'jest.config.js');

const r = spawnSync(node, [jest, '--config', config, '--rootDir', root, '--testPathPattern="acte-chirurgical"', '--runInBand', '--silent', '--forceExit'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 200 * 1024 * 1024,
  env: { ...process.env, FORCE_COLOR: '0' },
  timeout: 600000,
});

const log = 'TIME:' + new Date().toISOString() + '\nEXIT:' + r.status + '\n' + (r.stdout || '') + '\n---ERR---\n' + (r.stderr || '');
fs.writeFileSync(path.join(root, 'jest-acte.log'), log);
console.log('JEST ACTE EXIT:' + r.status);
