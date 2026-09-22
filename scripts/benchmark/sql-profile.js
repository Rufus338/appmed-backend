#!/usr/bin/env node
/**
 * 🧪 Profil SQL par endpoint MediQora — via `pg_stat_statements`.
 *
 * Pour chaque endpoint : envoie UNE requête HTTP (séquentiel) et mesure le DELTA
 * de `pg_stat_statements` → nombre de requêtes SQL et temps SQL cumulé attribués
 * à cette requête HTTP.
 *
 * Prérequis :
 *   - L'extension `pg_stat_statements` doit être INSTALLÉE dans la base
 *     (`CREATE EXTENSION pg_stat_statements;`). À VALIDER avant toute exécution
 *     sur un environnement partagé (c'est une modification de configuration DB).
 *   - Environnement ISOLÉ : aucun autre trafic ne doit toucher la base pendant la
 *     mesure, sinon les deltas sont pollués.
 *   - Serveur lancé (BASE_URL) et TOKEN valide.
 *
 * Variables : BASE_URL, TOKEN, PATIENT_ID, EXAMEN_ID, HOSPITALIZATION_ID, CONSULTATION_ID
 * Ce script est en LECTURE SEULE côté application (GET uniquement).
 */
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
require(path.join(ROOT, 'node_modules', 'dotenv')).config({ path: path.join(ROOT, '.env') });
const { Client } = require(path.join(ROOT, 'node_modules', 'pg'));

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOKEN = process.env.TOKEN || '';
const IDS = {
  patient: process.env.PATIENT_ID || '1',
  examen: process.env.EXAMEN_ID || '1',
  hospitalization: process.env.HOSPITALIZATION_ID || '1',
};

const GET_ENDPOINTS = [
  ['patients-list', () => `/patients?page=1&limit=20`],
  ['examens-get', () => `/examens/${IDS.examen}`],
  ['hospitalization-clinical-context', () => `/hospitalizations/${IDS.hospitalization}/clinical-context`],
  ['hospitalization-current-patients', () => `/hospitalizations/stats/current-patients`],
  ['department-status', () => `/department/status`],
];

/**
 * Snapshot filtré sur NOTRE rôle uniquement : exclut les requêtes internes de
 * surveillance Neon (rôle `cloud_admin`), sinon les deltas sont pollués.
 */
async function snapshot(client) {
  const r = await client.query(
    `SELECT COALESCE(SUM(calls),0)::bigint AS calls,
            COALESCE(SUM(total_exec_time),0)::float AS ms
     FROM pg_stat_statements
     WHERE userid = (SELECT oid FROM pg_roles WHERE rolname = current_user)`,
  );
  return { calls: Number(r.rows[0].calls), ms: Number(r.rows[0].ms) };
}

(async () => {
  const client = new Client({
    host: process.env.DATABASE_HOST,
    port: +process.env.DATABASE_PORT,
    user: process.env.DATABASE_USERNAME,
    password: process.env.DATABASE_PASSWORD,
    database: process.env.DATABASE_NAME,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
  await client.connect();

  const ext = await client.query(`SELECT 1 FROM pg_extension WHERE extname='pg_stat_statements'`);
  if (ext.rows.length === 0) {
    console.error(
      '❌ pg_stat_statements ABSENT. Installez-le (CREATE EXTENSION pg_stat_statements;) — validation requise — puis relancez.',
    );
    await client.end();
    process.exit(2);
  }

  console.log(`🧪 Profil SQL ${BASE_URL} (1 requête par endpoint, séquentiel)`);
  console.log('   endpoint'.padEnd(42) + 'SQL queries   SQL cumulé (ms)   HTTP');
  const results = [];
  for (const [name, urlFn] of GET_ENDPOINTS) {
    const before = await snapshot(client);
    const t0 = Date.now();
    let status = 0;
    try {
      const res = await fetch(`${BASE_URL}${urlFn()}`, {
        headers: TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {},
      });
      await res.arrayBuffer();
      status = res.status;
    } catch (e) {
      status = -1;
    }
    const httpMs = Date.now() - t0;
    // Laisser le collecteur pg_stat_statements se mettre à jour.
    await new Promise((r) => setTimeout(r, 300));
    const after = await snapshot(client);
    const delta = { name, sqlQueries: after.calls - before.calls, sqlMs: after.ms - before.ms, httpMs, status };
    results.push(delta);
    console.log(
      `   ${name.padEnd(40)}${String(delta.sqlQueries).padStart(6)}${delta.sqlMs.toFixed(1).padStart(16)}${String(status).padStart(8)}`,
    );
  }

  const top = await client.query(
    `SELECT LEFT(query, 90) AS q, calls, ROUND(total_exec_time::numeric,1) AS ms
     FROM pg_stat_statements
     WHERE userid = (SELECT oid FROM pg_roles WHERE rolname = current_user)
     ORDER BY total_exec_time DESC LIMIT 10`,
  );
  console.log('\nTop 10 requêtes applicatives (temps total cumulé, notre rôle) :');
  top.rows.forEach((r) => console.log(`   ${String(r.calls).padStart(8)}  ${String(r.ms).padStart(10)} ms  ${r.q.replace(/\s+/g, ' ')}`));

  await client.end();
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
