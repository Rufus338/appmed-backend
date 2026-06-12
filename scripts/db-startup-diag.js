#!/usr/bin/env node
/**
 * Startup PostgreSQL diagnostic — runs BEFORE NestJS to:
 * 1. Verify DB reachability (DNS, TCP, TLS)
 * 2. Warm the Neon compute node with a real PostgreSQL connection (SELECT 1)
 * 3. Block startup if DB is unreachable
 *
 * WHY: The Neon pooler accepts TCP+TLS instantly, but the actual PostgreSQL
 * compute node may be cold. A cold Neon compute can take 30-45s to spin up.
 * By doing a real pg connection here, we force the compute to wake up BEFORE
 * TypeORM tries to connect during NestJS init (which can be 60s later).
 */

const dns = require('dns');
const net = require('net');
const tls = require('tls');
const { Client } = require('pg');

const DB_URL = process.env.DATABASE_URL || '';
const TIMEOUT_MS = 15000;

function log(level, msg) {
  console.error(`[DB-DIAG][${level}] ${new Date().toISOString()} ${msg}`);
}

async function resolveDns(hostname) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`DNS timeout for ${hostname}`)), TIMEOUT_MS);
    dns.resolve4(hostname, (err, addrs) => {
      clearTimeout(timer);
      if (err) return reject(err);
      resolve(addrs);
    });
  });
}

async function testTcp(host, port) {
  return new Promise((resolve, reject) => {
    const socket = new net.Socket();
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`TCP timeout to ${host}:${port}`));
    }, TIMEOUT_MS);

    socket.connect(port, host, () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(true);
    });
    socket.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function testTlsSocket(host, port) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host, port, servername: host, rejectUnauthorized: false }, () => {
      const cert = socket.getPeerCertificate();
      socket.end();
      resolve(cert?.subject?.CN || 'unknown');
    });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error(`TLS handshake timeout to ${host}:${port}`));
    }, TIMEOUT_MS);
    socket.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
    socket.on('end', () => clearTimeout(timer));
  });
}

/**
 * Step 4: Real PostgreSQL connection with SELECT 1.
 * This is the KEY step that wakes up the Neon compute node.
 * Without this, the TypeORM pool connections will hit a cold compute
 * and timeout even though TCP+TLS worked fine.
 */
async function testPostgresConnection(connectionString, host, port) {
  return new Promise((resolve, reject) => {
    log('INFO', `Opening real PostgreSQL connection to warm Neon compute...`);

    const cleanUrl = connectionString.replace(/[&?]channel_binding=[^&]*/g, '');

    const client = new Client({
      connectionString: cleanUrl,
      connectionTimeoutMillis: 60000, // 60s for Neon compute cold start
      ssl: { rejectUnauthorized: false },
    });

    const timer = setTimeout(() => {
      client.end().catch(() => {});
      reject(new Error(`PostgreSQL connection timeout to ${host}:${port} (60s)`));
    }, 65000);

    client.connect()
      .then(() => {
        log('INFO', 'PostgreSQL connected — running SELECT 1...');
        return client.query('SELECT 1 AS warm');
      })
      .then((result) => {
        clearTimeout(timer);
        log('INFO', `SELECT 1 returned: ${JSON.stringify(result.rows[0])}`);
        return client.end();
      })
      .then(() => {
        log('INFO', 'PostgreSQL connection closed cleanly — Neon compute is now WARM');
        resolve(true);
      })
      .catch((err) => {
        clearTimeout(timer);
        client.end().catch(() => {});
        reject(err);
      });
  });
}

async function main() {
  log('INFO', '=== STARTUP POSTGRESQL DIAGNOSTIC ===');

  if (!DB_URL) {
    log('WARN', 'DATABASE_URL not set — skipping diagnostic');
    process.exit(0);
  }

  let parsed;
  try {
    parsed = new URL(DB_URL);
  } catch {
    log('ERROR', `Failed to parse DATABASE_URL: ${DB_URL.substring(0, 60)}...`);
    process.exit(1);
  }

  const host = parsed.hostname;
  const port = parseInt(parsed.port || '5432', 10);

  log('INFO', `Target: ${host}:${port}`);

  // Step 1: DNS resolution
  try {
    const addrs = await resolveDns(host);
    log('INFO', `DNS resolved to: ${addrs.join(', ')}`);
  } catch (err) {
    log('ERROR', `DNS resolution failed: ${err.message}`);
    process.exit(1);
  }

  // Step 2: TCP connectivity
  try {
    await testTcp(host, port);
    log('INFO', `TCP connection to ${host}:${port} SUCCESS`);
  } catch (err) {
    log('ERROR', `TCP connection failed: ${err.message}`);
    process.exit(1);
  }

  // Step 3: TLS handshake
  try {
    const cn = await testTlsSocket(host, port);
    log('INFO', `TLS handshake SUCCESS — server cert CN: ${cn}`);
  } catch (err) {
    log('ERROR', `TLS handshake failed: ${err.message}`);
    process.exit(1);
  }

  // Step 4: Real PostgreSQL connection + SELECT 1 → WARMS NEON COMPUTE
  try {
    await testPostgresConnection(DB_URL, host, port);
  } catch (err) {
    log('ERROR', `PostgreSQL authentication/query failed: ${err.message}`);
    log('HINT', 'Neon compute node may be unreachable. Check DATABASE_URL credentials and Neon dashboard.');
    process.exit(1);
  }

  log('INFO', '=== ALL CHECKS PASSED (Neon compute WARM) — proceeding to NestJS ===');
  process.exit(0);
}

main();