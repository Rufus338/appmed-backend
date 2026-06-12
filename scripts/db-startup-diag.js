#!/usr/bin/env node
/**
 * Startup network diagnostic — runs BEFORE NestJS to verify DB reachability.
 * Exits 0 on success (continue to NestJS), exits 1 on failure (blocks startup).
 */
const dns = require('dns');
const net = require('net');
const tls = require('tls');

const DB_URL = process.env.DATABASE_URL || '';
const TIMEOUT_MS = 10000;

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

async function main() {
  log('INFO', '=== STARTUP NETWORK DIAGNOSTIC ===');

  if (!DB_URL) {
    log('WARN', 'DATABASE_URL not set — skipping connectivity test');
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
    log('HINT', 'Check that Cloud Run has outbound DNS access and the hostname is correct.');
    process.exit(1);
  }

  // Step 2: TCP connectivity
  try {
    await testTcp(host, port);
    log('INFO', `TCP connection to ${host}:${port} SUCCESS`);
  } catch (err) {
    log('ERROR', `TCP connection failed: ${err.message}`);
    log('HINT', 'Possible causes: VPC egress restricted, firewall blocking port 5432, Neon IP allow list.');
    process.exit(1);
  }

  // Step 3: TLS handshake
  try {
    const cn = await testTlsSocket(host, port);
    log('INFO', `TLS handshake SUCCESS — server cert CN: ${cn}`);
  } catch (err) {
    log('ERROR', `TLS handshake failed: ${err.message}`);
    log('HINT', 'SSL/TLS misconfiguration. Try removing ?sslmode=require or check certificates.');
    process.exit(1);
  }

  log('INFO', '=== ALL CHECKS PASSED — proceeding to NestJS ===');
  process.exit(0);
}

main();