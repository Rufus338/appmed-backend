#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Mediqora — Diagnostic de connexion PostgreSQL (lecture seule).
 *
 * Usage :
 *   DATABASE_URL="postgresql://..." node scripts/db-check.js
 *
 * Ne fait qu'un `SELECT version()` — aucune écriture.
 * N'affiche jamais les identifiants.
 */
'use strict';

const fs = require('fs');
const { Client } = require('pg');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('❌ DATABASE_URL manquant dans l’environnement.');
    process.exit(2);
  }

  const rejectUnauthorized =
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false';

  let ca;
  if (process.env.DATABASE_SSL_CA) {
    ca = process.env.DATABASE_SSL_CA.includes('BEGIN CERTIFICATE')
      ? process.env.DATABASE_SSL_CA
      : Buffer.from(process.env.DATABASE_SSL_CA, 'base64').toString('utf8');
  } else if (process.env.DATABASE_SSL_CA_FILE) {
    ca = fs.readFileSync(process.env.DATABASE_SSL_CA_FILE, 'utf8');
  }

  const host = (() => {
    try {
      return new URL(url).hostname;
    } catch {
      return 'inconnu';
    }
  })();

  console.log(`🔎 Test PostgreSQL — hôte=${host} | TLS verify=${rejectUnauthorized} | CA=${ca ? 'fourni' : 'aucun'}`);

  const client = new Client({
    connectionString: url,
    ssl: { rejectUnauthorized, ...(ca ? { ca } : {}) },
  });

  try {
    await client.connect();
    const result = await client.query('SELECT version() AS v');
    console.log('✅ Connexion PostgreSQL OK.');
    console.log(`   ${result.rows[0].v}`);
    await client.end();
    process.exit(0);
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    console.error(`❌ Échec de connexion : ${message}`);

    if (/certificate|self-signed|unable to verify|altname/i.test(message)) {
      console.error(
        '   → Cause TLS. Fournir le CA : DATABASE_SSL_CA_FILE=/chemin/ca.pem (ou DATABASE_SSL_CA).',
      );
      console.error(
        '     Dernier recours uniquement : DATABASE_SSL_REJECT_UNAUTHORIZED=false',
      );
    } else if (/password|authentication/i.test(message)) {
      console.error('   → Identifiants invalides (mot de passe rotaté ?).');
    } else if (/terminated|timeout|ECONN|ETIMEDOUT|ENOTFOUND/i.test(message)) {
      console.error(
        '   → Réseau / Neon suspendu / PgBouncer. Vérifier l’URL (pooler), le réveil du compute et les limites de connexions.',
      );
    }
    process.exit(1);
  }
}

main();
