#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Mediqora — Diagnostic JWT (lecture seule, aucune donnée envoyée).
 *
 * Usage :
 *   node scripts/jwt-check.js "<LE_TOKEN>"
 *   # ou
 *   JWT_DEBUG_TOKEN="<LE_TOKEN>" node scripts/jwt-check.js
 *
 * Le token peut être préfixé par "Bearer " (il sera nettoyé).
 * Ne divulgue jamais la signature : on n'affiche que header/payload décodés.
 */
'use strict';

const jwt = require('jsonwebtoken');

function decodePart(part) {
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

function main() {
  let token = process.argv[2] || process.env.JWT_DEBUG_TOKEN || '';
  token = token.trim().replace(/^Bearer\s+/i, '').replace(/^"|"$/g, '');

  if (!token) {
    console.error('❌ Aucun token fourni. Usage: node scripts/jwt-check.js "<TOKEN>"');
    process.exit(2);
  }

  const parts = token.split('.');
  console.log(`🔎 Longueur token: ${token.length} | segments: ${parts.length}`);

  if (parts.length !== 3) {
    console.error('❌ Format JWT invalide (attendu 3 segments header.payload.signature).');
    process.exit(1);
  }

  const header = decodePart(parts[0]);
  const payload = decodePart(parts[1]);
  console.log('Header :', header);
  console.log('Payload:', payload);

  if (payload && payload.exp) {
    const exp = new Date(payload.exp * 1000);
    const expired = payload.exp * 1000 < Date.now();
    console.log(
      `Expiration: ${exp.toISOString()} → ${expired ? '⚠️ EXPIRÉ' : '✅ valide'}`,
    );
  }
  if (payload && payload.type) {
    console.log(`Type de token: ${payload.type}`);
  }

  const candidates = [
    ['JWT_SECRET', process.env.JWT_SECRET],
    ['JWT_REFRESH_SECRET', process.env.JWT_REFRESH_SECRET],
    ['JWT_SECRET_REFRESH', process.env.JWT_SECRET_REFRESH],
    ['dev fallback', 'dev-secret-change-in-production'],
  ].filter(([, value]) => Boolean(value));

  console.log('\n— Vérification contre les secrets disponibles —');
  let matched = false;
  for (const [name, secret] of candidates) {
    try {
      const decoded = jwt.verify(token, secret);
      console.log(`✅ VALIDE avec ${name}`);
      if (decoded && decoded.type) {
        console.log(`   (attention: token de type "${decoded.type}")`);
      }
      matched = true;
    } catch (error) {
      console.log(
        `❌ ${name}: ${error && error.name ? error.name : 'erreur'}`,
      );
    }
  }

  if (!matched) {
    console.log(
      '\n➜ Le token n’est valide avec AUCUN secret courant : il a été émis avec un autre secret (rotation) ou provient d’un autre environnement.\n' +
        '   Solution : se reconnecter pour obtenir un nouveau token d’accès.',
    );
    process.exit(1);
  }
}

main();
