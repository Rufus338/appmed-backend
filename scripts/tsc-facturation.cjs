// Script de build backend fiable — exécute tsc et écrit la sortie dans tsc-facturation.txt
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const node = 'C:/Program Files/nodejs/node.exe';
const tsc = path.join(root, 'node_modules', 'typescript', 'bin', 'tsc');

const r = spawnSync(node, [tsc, '--noEmit', '-p', path.join(root, 'tsconfig.json')], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 200 * 1024 * 1024,
  env: { ...process.env, FORCE_COLOR: '0' },
  timeout: 300000,
});

const log = 'TIME:' + new Date().toISOString() + '\nEXIT:' + r.status + '\n' + (r.stdout || '') + '\n---ERR---\n' + (r.stderr || '');
fs.writeFileSync(path.join(root, 'tsc-facturation.txt'), log);
console.log('TSC EXIT:' + r.status);
