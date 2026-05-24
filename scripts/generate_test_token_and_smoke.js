/*
Generate a HS256 JWT from .env JWT_SECRET and call a few endpoints with Authorization header.
This script is for local dev smoke-testing only.
*/
const fs = require('fs');
const crypto = require('crypto');
const http = require('http');
const path = require('path');

function readEnv(envPath) {
  try {
    const s = fs.readFileSync(envPath, 'utf8');
    const lines = s.split(/\r?\n/);
    const env = {};
    for (const l of lines) {
      const m = l.match(/^\s*([^=#\s]+)\s*=\s*(.*)\s*$/);
      if (m) {
        let val = m[2].trim();
        if (
          (val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))
        ) {
          val = val.slice(1, -1);
        }
        env[m[1]] = val;
      }
    }
    return env;
  } catch (e) {
    return {};
  }
}

const env = readEnv(path.join(__dirname, '..', '.env'));
const secret = env.JWT_SECRET || 'secret_for_dev_purposes';

function base64url(input) {
  if (Buffer.isBuffer(input)) {
    return input
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

const header = { alg: 'HS256', typ: 'JWT' };
const payload = {
  sub: 'dev-owner',
  userId: 1,
  type: 'user', // owner bypass in guard
  structureId: 'dev-structure',
  email: 'dev@local.test',
  iat: Math.floor(Date.now() / 1000),
  exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24h
};

const signingInput =
  base64url(JSON.stringify(header)) + '.' + base64url(JSON.stringify(payload));
const signature = crypto
  .createHmac('sha256', secret)
  .update(signingInput)
  .digest('base64')
  .replace(/\+/g, '-')
  .replace(/\//g, '_')
  .replace(/=+$/, '');
const token = signingInput + '.' + signature;

console.log('=== Generated JWT (dev) ===');
console.log(token);
console.log('===========================\n');

function httpGet(pathname) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: pathname,
      method: 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/json',
      },
      timeout: 15000,
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () =>
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: data,
        }),
      );
    });
    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
    });
    req.end();
  });
}

(async () => {
  try {
    console.log('== GET /api/health ==');
    const h = await httpGet('/api/health');
    console.log(h.statusCode);
    console.log(h.body, '\n');

    console.log('== GET /api/waiting-queue/department/0 ==');
    const w = await httpGet('/api/waiting-queue/department/0');
    console.log(w.statusCode);
    console.log(w.body, '\n');

    console.log('== GET /api/patients?search=&page=1&limit=25 ==');
    const p = await httpGet('/api/patients?search=&page=1&limit=25');
    console.log(p.statusCode);
    console.log(p.body, '\n');

    console.log('== GET /api/feature-flags/clinical-context ==');
    const f = await httpGet('/api/feature-flags/clinical-context');
    console.log(f.statusCode);
    console.log(f.body, '\n');

    console.log('Smoke tests completed.');
    process.exit(0);
  } catch (err) {
    console.error(
      'Error during smoke tests:',
      err && err.message ? err.message : err,
    );
    process.exit(2);
  }
})();
