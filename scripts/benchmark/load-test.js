#!/usr/bin/env node
/**
 * 🧪 Harness de charge MediQora — SANS dépendance externe (Node >= 18, fetch natif).
 *
 * Mesure par endpoint : latence (p50/p95/p99/avg/max), débit (req/s), taux
 * d'erreur, timeouts, octets de réponse.
 *
 * ⚠️ Le benchmark ne doit être lancé QUE contre un environnement avec Neon + Redis
 * réellement accessibles. Aucun chiffre n'est produit ici.
 *
 * Variables d'environnement :
 *   BASE_URL              ex. https://staging.exemple.com  (défaut http://localhost:3000)
 *   TOKEN                 Bearer token JWT
 *   VUS                   utilisateurs virtuels simultanés (défaut 100)
 *   DURATION_S            durée par scénario en secondes (défaut 60)
 *   REQUEST_TIMEOUT_MS    timeout par requête (défaut 15000)
 *   PATIENT_ID / EXAMEN_ID / HOSPITALIZATION_ID / CONSULTATION_ID
 *   ALLOW_MUTATING=1      autorise POST/PUT/PATCH (défaut : GET uniquement)
 *   ALLOW_DESTRUCTIVE=1   autorise DELETE (défaut : interdit — supprime des données)
 *   SCENARIOS             liste CSV de scénarios à exécuter (défaut : GET sûrs)
 *   OUT                   chemin du rapport JSON (défaut benchmark-results/<ts>.json)
 */
const fs = require('fs');
const path = require('path');
const { performance } = require('perf_hooks');

const BASE_URL = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');
const TOKEN = process.env.TOKEN || '';
const VUS = Number(process.env.VUS || 100);
const DURATION_S = Number(process.env.DURATION_S || 60);
const TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || 15000);
const ALLOW_MUTATING = process.env.ALLOW_MUTATING === '1';
const ALLOW_DESTRUCTIVE = process.env.ALLOW_DESTRUCTIVE === '1';

const IDS = {
  patient: process.env.PATIENT_ID || '1',
  examen: process.env.EXAMEN_ID || '1',
  hospitalization: process.env.HOSPITALIZATION_ID || '1',
  consultation: process.env.CONSULTATION_ID || '1',
};

const SCENARIOS = {
  'patients-list': {
    method: 'GET',
    url: () => `/patients?page=1&limit=20`,
    tags: [],
  },
  'patients-search-advanced': {
    method: 'POST',
    url: () => `/patients/search/advanced`,
    body: () => ({ page: 1, limit: 20 }),
    mutating: true,
    tags: ['mutating'],
  },
  'consultations-create': {
    method: 'POST',
    url: () => `/consultations`,
    // ⚠️ Payload minimal à adapter (patientId valide requis). Crée une donnée.
    body: () => ({ patientId: Number(IDS.patient), motifEtPlaintes: 'bench' }),
    mutating: true,
    tags: ['mutating'],
  },
  'consultations-update': {
    method: 'PATCH',
    url: () => `/consultations/${IDS.consultation}`,
    body: () => ({ motifEtPlaintes: 'bench' }),
    mutating: true,
    tags: ['mutating'],
  },
  'examens-get': { method: 'GET', url: () => `/examens/${IDS.examen}`, tags: [] },
  'examens-delete': {
    method: 'DELETE',
    url: () => `/examens/${IDS.examen}`,
    destructive: true,
    tags: ['destructive'],
  },
  'hospitalization-clinical-context': {
    method: 'GET',
    url: () => `/hospitalizations/${IDS.hospitalization}/clinical-context`,
    tags: [],
  },
  'hospitalization-current-patients': {
    method: 'GET',
    url: () => `/hospitalizations/stats/current-patients`,
    tags: [],
  },
  'department-status': { method: 'GET', url: () => `/department/status`, tags: [] },
};

function selectScenarios() {
  const requested = (process.env.SCENARIOS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const names = requested.length ? requested : Object.keys(SCENARIOS);
  const out = [];
  for (const name of names) {
    const sc = SCENARIOS[name];
    if (!sc) {
      console.warn(`⚠️ Scénario inconnu ignoré : ${name}`);
      continue;
    }
    if (sc.destructive && !ALLOW_DESTRUCTIVE) {
      console.warn(`⏭️  ${name} ignoré (destructif). ALLOW_DESTRUCTIVE=1 pour l'activer (SUPPRIME des données).`);
      continue;
    }
    if (sc.mutating && !ALLOW_MUTATING && sc.method !== 'GET') {
      console.warn(`⏭️  ${name} ignoré (mutant). ALLOW_MUTATING=1 pour l'activer (CRÉE/MODIFIE des données).`);
      continue;
    }
    out.push([name, sc]);
  }
  return out;
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function oneRequest(sc) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const start = performance.now();
  try {
    const res = await fetch(`${BASE_URL}${sc.url()}`, {
      method: sc.method,
      headers: {
        ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
        ...(sc.body ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(sc.body ? { body: JSON.stringify(sc.body()) } : {}),
      signal: controller.signal,
    });
    const buf = await res.arrayBuffer();
    return { ok: res.ok, status: res.status, ms: performance.now() - start, bytes: buf.byteLength, timeout: false };
  } catch (e) {
    const timeout = controller.signal.aborted || e.name === 'AbortError';
    return { ok: false, status: 0, ms: performance.now() - start, bytes: 0, timeout, error: e.message };
  } finally {
    clearTimeout(timer);
  }
}

async function runScenario(name, sc) {
  const latencies = [];
  const statuses = {};
  let errors = 0;
  let timeouts = 0;
  let bytes = 0;
  const deadline = Date.now() + DURATION_S * 1000;

  async function worker() {
    while (Date.now() < deadline) {
      const r = await oneRequest(sc);
      latencies.push(r.ms);
      bytes += r.bytes;
      statuses[r.status] = (statuses[r.status] || 0) + 1;
      if (!r.ok) errors++;
      if (r.timeout) timeouts++;
    }
  }

  await Promise.all(Array.from({ length: VUS }, () => worker()));

  latencies.sort((a, b) => a - b);
  const count = latencies.length;
  const totalMs = latencies.reduce((s, v) => s + v, 0);
  return {
    endpoint: `[${sc.method}] ${sc.url()}`,
    scenario: name,
    requests: count,
    rps: count / DURATION_S,
    errors,
    errorRatePct: count ? (errors / count) * 100 : 0,
    timeouts,
    avgMs: count ? totalMs / count : 0,
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
    maxMs: latencies.length ? latencies[latencies.length - 1] : 0,
    avgResponseBytes: count ? bytes / count : 0,
    statuses,
  };
}

(async () => {
  if (!TOKEN) console.warn('⚠️ TOKEN non fourni : les endpoints protégés répondront 401.');
  const scenarios = selectScenarios();
  if (scenarios.length === 0) {
    console.error('Aucun scénario à exécuter.');
    process.exit(1);
  }
  console.log(`🧪 Load test ${BASE_URL} — ${VUS} VU × ${DURATION_S}s`);
  const results = [];
  for (const [name, sc] of scenarios) {
    console.log(`\n▶️  ${name} [${sc.method} ${sc.url()}]`);
    const r = await runScenario(name, sc);
    results.push(r);
    console.log(
      `   req=${r.requests} rps=${r.rps.toFixed(1)} err=${r.errors} (${r.errorRatePct.toFixed(1)}%) ` +
        `p50=${r.p50Ms.toFixed(0)}ms p95=${r.p95Ms.toFixed(0)}ms p99=${r.p99Ms.toFixed(0)}ms ` +
        `bytes/req=${Math.round(r.avgResponseBytes)}`,
    );
  }

  const out = process.env.OUT || path.join('benchmark-results', `load-${Date.now()}.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    JSON.stringify({ baseUrl: BASE_URL, vus: VUS, durationS: DURATION_S, generatedAt: new Date().toISOString(), results }, null, 2),
  );
  console.log(`\n✅ Rapport écrit : ${out}`);
})().catch((e) => {
  console.error('ERR', e);
  process.exit(1);
});
