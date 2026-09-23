#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Mediqora — Contrôle de posture sécurité (lecture seule).
 *
 * Usage:
 *   node scripts/security-check.js
 *   npm run security:check
 *
 * Sortie: tableau PASS/WARN/FAIL + code de sortie
 *   0 = aucun FAIL (les WARN sont informatifs)
 *   1 = au moins un FAIL
 *
 * Ce script ne modifie AUCUN fichier et n'ouvre AUCUNE connexion réseau
 * (hors `npm audit`).
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

const results = [];
const record = (level, id, message, detail) =>
  results.push({ level, id, message, detail });

function walk(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', '.git', 'coverage'].includes(entry.name)) {
        continue;
      }
      walk(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

function read(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

const rel = (file) => path.relative(ROOT, file).replace(/\\/g, '/');

// ─────────────────────────────────────────────────────────────
// 1) Audit des dépendances de production
// ─────────────────────────────────────────────────────────────
function checkAudit() {
  try {
    let raw = '';
    try {
      raw = execFileSync('npm', ['audit', '--omit=dev', '--json'], {
        cwd: ROOT,
        encoding: 'utf8',
        shell: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch (err) {
      // npm exit != 0 quand des vulnérabilités existent : la sortie reste valide.
      raw = err.stdout ? err.stdout.toString() : '';
    }

    const report = JSON.parse(raw);
    const v = report.metadata.vulnerabilities;
    const detail = `critical=${v.critical} high=${v.high} moderate=${v.moderate} low=${v.low}`;

    if (v.critical > 0) {
      record('FAIL', 'deps.critical', 'Vulnérabilité(s) critique(s) en production', detail);
    } else {
      record('PASS', 'deps.critical', 'Aucune vulnérabilité critique en production', detail);
    }

    if (v.high > 0) {
      record('WARN', 'deps.high', `${v.high} vulnérabilité(s) élevée(s) restante(s)`, detail);
    } else {
      record('PASS', 'deps.high', 'Aucune vulnérabilité élevée en production', detail);
    }
  } catch (err) {
    record('WARN', 'deps.audit', 'Audit npm indisponible', String(err.message || err));
  }
}

// ─────────────────────────────────────────────────────────────
// 2) Secrets en dur / identifiants exposés
// ─────────────────────────────────────────────────────────────
const HARD_SECRET_PATTERNS = [
  { re: /npg_[A-Za-z0-9]{8,}/, label: 'identifiant Neon (npg_)' },
  { re: /AKIA[0-9A-Z]{16}/, label: 'clé AWS (AKIA)' },
  { re: /sk_live_[0-9A-Za-z]{16,}/, label: 'clé Stripe live' },
  { re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/, label: 'clé privée PEM' },
  {
    re: /(postgres(ql)?|redis):\/\/[^/\s'"]+:[^@/\s'"]+@/,
    label: 'URL de connexion avec mot de passe en dur',
  },
];

function checkHardcodedSecrets() {
  // Les specs contiennent des URL fictives : hors périmètre de ce contrôle.
  const files = walk(SRC).filter((f) => !f.includes('.spec.'));
  const hits = [];

  for (const file of files) {
    const content = read(file);
    for (const { re, label } of HARD_SECRET_PATTERNS) {
      if (re.test(content)) {
        hits.push(`${rel(file)} → ${label}`);
      }
    }
  }

  if (hits.length > 0) {
    record('FAIL', 'secrets.hardcoded', 'Identifiant(s) en dur détecté(s)', hits.join(' | '));
  } else {
    record('PASS', 'secrets.hardcoded', 'Aucun identifiant en dur détecté dans src/');
  }
}

// ─────────────────────────────────────────────────────────────
// 3) TLS non vérifié
// ─────────────────────────────────────────────────────────────
function checkTls() {
  const files = walk(SRC);
  const hits = [];
  for (const file of files) {
    const content = read(file);
    if (content.includes('rejectUnauthorized: false')) {
      hits.push(rel(file));
    }
  }
  if (hits.length > 0) {
    record('FAIL', 'config.tls', 'Vérification TLS désactivée en dur', hits.join(' | '));
  } else {
    record('PASS', 'config.tls', 'Aucune désactivation TLS en dur');
  }
}

// ─────────────────────────────────────────────────────────────
// 4) Aléa non cryptographique dans les modules sensibles
// ─────────────────────────────────────────────────────────────
function checkWeakRandomness() {
  const sensitiveDirs = ['security', 'auth', 'clinical-context', 'staff'];
  const hits = [];
  for (const dir of sensitiveDirs) {
    const full = path.join(SRC, dir);
    if (!fs.existsSync(full)) continue;
    for (const file of walk(full)) {
      if (file.includes('.spec.')) continue;
      const content = read(file);
      if (content.includes('Math.random(')) {
        hits.push(rel(file));
      }
    }
  }
  if (hits.length > 0) {
    record('WARN', 'crypto.random', 'Math.random() dans un module sensible', hits.join(' | '));
  } else {
    record('PASS', 'crypto.random', 'Aléa cryptographique dans les modules sensibles');
  }
}

// ─────────────────────────────────────────────────────────────
// 5) console.* (contourne le logger assaini)
// ─────────────────────────────────────────────────────────────
function checkConsole() {
  const files = walk(SRC);
  const hits = [];
  // Les points d'entrée bootstrap (avant l'initialisation du logger Nest) et
  // les scripts CLI écrivent légitimement sur stdout/stderr.
  const bootstrap = /src[\\/](main|app\.module|data-source|data-source-cli)\.ts$/;
  for (const file of files) {
    if (file.includes('.spec.') || file.includes('scripts')) continue;
    if (file.includes('migrations')) continue; // sorties de migration (CLI)
    if (file.includes('seeds')) continue; // scripts de seed (CLI)
    if (file.includes('sqlite-data-source')) continue; // bootstrap datasource
    if (bootstrap.test(file)) continue;
    const content = read(file);
    const matches = content.match(/\bconsole\.(log|warn|error|debug)\(/g);
    if (matches) {
      hits.push(`${rel(file)} (${matches.length})`);
    }
  }
  if (hits.length > 0) {
    record('WARN', 'logs.console', 'Appels console.* hors logger', hits.slice(0, 8).join(' | '));
  } else {
    record('PASS', 'logs.console', 'Aucun console.* applicatif');
  }
}

// ─────────────────────────────────────────────────────────────
// 6) Présence des protections clés (non-régression sécurité)
// ─────────────────────────────────────────────────────────────
function requireMarker(id, label, file, needles) {
  const content = read(path.join(ROOT, file));
  const ok = needles.every((n) => content.includes(n));
  record(
    ok ? 'PASS' : 'FAIL',
    id,
    ok ? `${label} en place` : `${label} MANQUANT`,
    rel(path.join(ROOT, file)),
  );
}

function checkMarkers() {
  requireMarker('2fa.challenge', 'Challenge 2FA serveur', 'src/auth/auth.service.ts', [
    'createMfaChallenge',
    'MFA_MAX_ATTEMPTS',
  ]);
  requireMarker(
    'errors.sanitized',
    'Assainissement des erreurs',
    'src/common/filters/all-exceptions.filter.ts',
    ['toSafeMessage', 'describeValidationError'],
  );
  requireMarker('onboarding.resume', 'Blocage invitation RESUME', 'src/staff/services/invitation.service.ts', [
    "'RESUME'",
  ]);
  requireMarker(
    'ws.clinical.auth',
    'Authentification WebSocket clinique',
    'src/clinical-context/gateways/clinical-context-websocket.gateway.ts',
    ['verifyAsync', 'resolveAuthorizedTenantIds'],
  );
  requireMarker(
    'crypto.2fa.atrest',
    'Chiffrement 2FA au repos',
    'src/user/user.entity.ts',
    ['EncryptionTransformer'],
  );
  requireMarker('tenant.scope', 'Scoping tenant IA', 'src/ia/ia.service.ts', [
    'id: consultationId, userId',
  ]);
}

// ─────────────────────────────────────────────────────────────
// 7) Hygiène des fichiers d'infrastructure
// ─────────────────────────────────────────────────────────────
function checkInfra() {
  const gitignore = read(path.join(ROOT, '.gitignore'));
  record(
    gitignore.includes('.env') ? 'PASS' : 'FAIL',
    'infra.gitignore',
    gitignore.includes('.env') ? '.env ignoré par git' : '.env NON ignoré par git',
  );

  const dockerignore = read(path.join(ROOT, '.dockerignore'));
  record(
    dockerignore.includes('.env*') ? 'PASS' : 'WARN',
    'infra.dockerignore',
    dockerignore.includes('.env*')
      ? '.env* exclu du contexte Docker'
      : '.env.* non exclu du contexte Docker',
  );

  const dockerfile = read(path.join(ROOT, 'Dockerfile'));
  record(
    /USER\s+[a-z]/i.test(dockerfile) && dockerfile.includes('NODE_ENV=production')
      ? 'PASS'
      : 'WARN',
    'infra.dockerfile',
    /USER\s+[a-z]/i.test(dockerfile)
      ? 'Conteneur non-root + NODE_ENV=production'
      : 'Conteneur potentiellement root',
  );
}

// ─────────────────────────────────────────────────────────────
// Exécution
// ─────────────────────────────────────────────────────────────
console.log('\n🔒 Mediqora — Contrôle de posture sécurité\n');

checkAudit();
checkHardcodedSecrets();
checkTls();
checkWeakRandomness();
checkConsole();
checkMarkers();
checkInfra();

const icon = { PASS: '✅', WARN: '⚠️ ', FAIL: '❌' };
for (const r of results) {
  console.log(`${icon[r.level]} [${r.id}] ${r.message}${r.detail ? ` — ${r.detail}` : ''}`);
}

const fails = results.filter((r) => r.level === 'FAIL');
const warns = results.filter((r) => r.level === 'WARN');
console.log(
  `\nRésultat: ${results.length - fails.length - warns.length} PASS, ${warns.length} WARN, ${fails.length} FAIL\n`,
);

process.exit(fails.length > 0 ? 1 : 0);
