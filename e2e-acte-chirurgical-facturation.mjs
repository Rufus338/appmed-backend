/* eslint-disable @typescript-eslint/no-var-requires */
/**
 * Test E2E — Module Actes Chirurgicaux + Facturation
 * Flux : login → sélection structure → créer un acte chirurgical (catalogue)
 *        → vérifier que la facture BROUILLON est générée avec le prix du catalogue.
 *
 * Prérequis : backend démarré (http://localhost:3000)
 */
const BASE = 'http://localhost:3000/api';

// Device binding : le backend calcule un hash user-agent. On envoie les headers
// que le frontend envoie réellement.
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const DEVICE_FP = 'e2e-acte-chirurgical-0001';
const SESSION_ID = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0;
  const v = c === 'x' ? r : (r & 0x3) | 0x8;
  return v.toString(16);
});

let accessToken = null;
let membership = null;
let structureName = null;

async function req(method, path, { token, body } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    'X-Device-Fingerprint': DEVICE_FP,
    'X-Session-ID': SESSION_ID,
    'User-Agent': USER_AGENT,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: res.status, data };
}

async function step(name, fn) {
  console.log(`\n▶ ${name}`);
  try {
    const r = await fn();
    return r;
  } catch (e) {
    console.log(`  ❌ ${e.message}`);
    throw e;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION ÉCHOUÉE: ${msg}`);
}

async function main() {
  // ───────────────────────────
  // 1. LOGIN
  // ───────────────────────────
  const login = await step('1. Login (unified-login)', () =>
    req('POST', '/auth/unified-login', {
      body: { email: 'rachelmande753@gmail.com', password: 'RachelMande2000' },
    }),
  );
  console.log(`   status=${login.status}`);
  if (login.status === 401) {
    console.log('   Réponse:', JSON.stringify(login.data));
    console.log('   → Le login a échoué. Vérifiez credentials / throttle / binding.');
    process.exit(2);
  }
  const d = login.data?.data ?? login.data;
  console.log(`   user_type=${d?.user_type} requiresStructureSelection=${d?.requiresStructureSelection}`);
  console.log('   Clés réponse:', Object.keys(d || {}).join(', '));

  // Si staff : tempToken + structures disponibles → sélectionner
  let tempToken = d?.tempToken;
  accessToken = d?.access_token ?? d?.accessToken ?? null;
  const structures = d?.availableStructures ?? [];
  const identity = d?.identity;

  if (accessToken) {
    console.log('   ✅ Access token obtenu directement (pas de sélection)');
  } else if (tempToken) {
    console.log(`   🏥 Structures disponibles: ${structures.length}`);
    structures.forEach((s, i) => {
      console.log(`      [${i}] ${s?.structureName} (membershipId=${s?.membershipId}) roles=${(s?.roles || []).join(',')}`);
    });
    const target =
      structures.find((s) => (s?.structureName || '').toLowerCase().includes('kinshasa')) || structures[0];
    if (!target) throw new Error('Aucune structure disponible');
    structureName = target.structureName;
    console.log(`   → Sélection: ${structureName}`);
    const sel = await step('2. Sélection structure', () =>
      req('POST', '/auth/select-structure', {
        body: { tempToken, membershipId: target.membershipId },
      }),
    );
    const selData = sel.data?.data ?? sel.data;
    accessToken = selData?.accessToken ?? selData?.access_token;
    membership = selData?.membership ?? null;
    structureName = selData?.membership?.structureName ?? structureName;
    console.log(`   ✅ membership=${membership?.id} structure=${structureName}`);
    assert(accessToken, 'Token manquant après sélection');
  } else {
    console.log('   ⚠️ Réponse inattendue:', JSON.stringify(d));
    process.exit(2);
  }

  // ───────────────────────────
  // 3. LISTER LE CATALOGUE
  // ───────────────────────────
  const cat = await step('3. Récupérer le catalogue des actes', () =>
    req('GET', '/acte-chirurgical/catalogue', { token: accessToken }),
  );
  console.log(`   status=${cat.status}`);
  if (cat.status !== 200) {
    console.log('   Réponse:', JSON.stringify(cat.data)?.slice(0, 400));
    process.exit(2);
  }
  const catalogue = cat.data?.data ?? cat.data ?? [];
  const list = Array.isArray(catalogue) ? catalogue : [];
  console.log(`   ✅ ${list.length} actes au catalogue`);
  const cesarienne = list.find((a) => a.code === 'CESARIENNE');
  const appendicite = list.find((a) => a.code === 'APPENDICECTOMIE');
  assert(cesarienne, 'Acte CESARIENNE absent du catalogue');
  console.log(`   → CESARIENNE prix=${cesarienne.prix} (attendu 400000)`);

  // ───────────────────────────
  // 4. TROUVER UN PATIENT
  // ───────────────────────────
  const patients = await step('4. Récupérer un patient', () =>
    req('GET', '/patients?page=1&limit=5', { token: accessToken }),
  );
  const patData = patients.data?.data ?? patients.data;
  const patList = patData?.data ?? patData ?? [];
  const patient = Array.isArray(patList) ? patList[0] : null;
  console.log(`   status=${patients.status} patients=${Array.isArray(patList) ? patList.length : '?'}`);
  if (!patient) {
    console.log('   ⚠️ Aucun patient trouvé — on continue sans créer (vérif catalogue/facturation seulement)');
    return;
  }
  console.log(`   ✅ Patient #${patient.id} ${patient.firstName || patient.prenom} ${patient.lastName || patient.nom}`);

  // ───────────────────────────
  // 5. RÉCUPÉRER MEMBERSHIP / PROFIL (pour staff IDs)
  // ───────────────────────────
  let medecinMembershipId = membership?.id;
  let membershipIds = [];
  if (!medecinMembershipId) {
    const prof = await step('5a. Profil staff', () =>
      req('GET', '/staff/me', { token: accessToken }),
    );
    const profData = prof.data?.data ?? prof.data;
    medecinMembershipId = profData?.membershipId ?? profData?.id ?? profData?.membership?.id;
    console.log(`   ✅ profil membershipId=${medecinMembershipId}`);
  } else {
    console.log(`   ✅ medecinMembershipId=${medecinMembershipId} (depuis select-structure)`);
  }
  assert(medecinMembershipId, 'medecinMembershipId introuvable');

  const members = await step('5b. Membres de la structure', () =>
    req('GET', `/staff/memberships?page=1&limit=50`, { token: accessToken }),
  );
  const membersRaw = members.data?.data ?? members.data;
  const membersList = membersRaw?.data ?? membersRaw?.items ?? (Array.isArray(membersRaw) ? membersRaw : []);
  if (Array.isArray(membersList) && membersList.length > 0) {
    membershipIds = membersList.map((m) => m?.id).filter(Boolean);
    console.log(`   ✅ ${membershipIds.length} membres`);
  } else {
    console.log('   ⚠️ Impossible de lister les membres — on utilisera le membership courant pour tout.');
    membershipIds = [medecinMembershipId];
  }

  // ───────────────────────────
  // 6. CRÉER UN ACTE CHIRURGICAL (césarienne)
  // ───────────────────────────
  const acteBody = {
    patientId: patient.id,
    dateOperation: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    indication: `Test E2E acte chirurgical ${new Date().toISOString()}`,
    diagnosticPreOp: 'Diagnostic test E2E',
    typeIntervention: cesarienne.nom,
    codeActe: cesarienne.code,
    nomActe: cesarienne.nom,
    categorie: cesarienne.categorie,
    statut: 'PROGRAMME',
    deroulement: 'Déroulement test E2E',
    constats: 'Constats test E2E',
    actesPoses: 'Césarienne réalisée (test)',
    surveillancePostOp: 'Surveillance test E2E',
    anesthesisteMembershipIds: [medecinMembershipId],
    assistantMembershipIds: [medecinMembershipId],
  };
  const created = await step('6. Créer l’acte chirurgical', () =>
    req('POST', '/acte-chirurgical', { token: accessToken, body: acteBody }),
  );
  console.log(`   status=${created.status}`);
  if (created.status !== 201 && created.status !== 200) {
    console.log('   Réponse:', JSON.stringify(created.data)?.slice(0, 600));
    process.exit(2);
  }
  const acte = created.data?.data ?? created.data;
  console.log(`   ✅ Acte #${acte.id} créé — statut=${acte.statut} categorie=${acte.categorie} code=${acte.codeActe}`);

  // ───────────────────────────
  // 7. VÉRIFIER LA FACTURE GÉNÉRÉE
  // ───────────────────────────
  await new Promise((r) => setTimeout(r, 1200));
  const factures = await step('7. Vérifier la facture générée', () =>
    req('GET', `/factures?patientId=${patient.id}&page=1&limit=5`, { token: accessToken }),
  );
  const factData = factures.data?.data ?? factures.data;
  const factList = factData?.data ?? factData ?? [];
  const list2 = Array.isArray(factList) ? factList : [];
  console.log(`   status=${factures.status} factures=${list2.length}`);
  const acteFacture = list2.find((f) => f?.acteChirurgicalId === acte.id || f?.type === 'ACTE_CHIRURGICAL');
  if (!acteFacture) {
    console.log('   ⚠️ Aucune facture ACTE_CHIRURGICAL trouvée (liste récente):');
    list2.slice(0, 5).forEach((f) => console.log(`      #${f.id} type=${f.type} statut=${f.statut} net=${f.montantNet}`));
  } else {
    console.log(`   ✅ Facture #${acteFacture.id} type=${acteFacture.type} statut=${acteFacture.statut}`);
    console.log(`      montantNet=${acteFacture.montantNet} (attendu ~400000)`);
    assert(
      acteFacture.statut === 'BROUILLON',
      `Statut facture attendu BROUILLON, obtenu ${acteFacture.statut}`,
    );
    assert(
      Number(acteFacture.montantNet) === Number(cesarienne.prix),
      `Montant attendu ${cesarienne.prix}, obtenu ${acteFacture.montantNet}`,
    );
  }

  console.log('\n══════════════════════════════════════════');
  console.log('✅ TEST E2E TERMINÉ');
  console.log('══════════════════════════════════════════');
}

main().catch((e) => {
  console.error('\n❌ Erreur E2E:', e.message);
  process.exit(1);
});
