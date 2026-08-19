// Seed : tarifs nommés pour le JOUR d'hospitalisation par type de chambre.
//
// Contexte : le jour d'hospitalisation est facturé par le listener
// `genererFactureJourHospitalisation` qui cherche un tarif par code `CHAMBRE_<TYPE>`
// puis par type `CHAMBRE_SIMPLE|CHAMBRE_VIP|CHAMBRE_VVIP`. Aucun tarif de ce type
// n'existait → les jours étaient facturés à 0 FC.
//
// Ce script crée, par utilisateur (structure) :
//   code CHAMBRE_STANDARD / CHAMBRE_VIP / CHAMBRE_VVIP (type CHAMBRE_SIMPLE/VIP/VVIP)
//   + codes ADMISSION_STANDARD / ADMISSION_VIP / ADMISSION_VVIP (tarifs d'admission par chambre)
//
// Idempotent : INSERT ... ON CONFLICT (user_id, type, code) DO NOTHING.
// Prix par défaut (modifiables ensuite dans l'UI tarifs) :
//   Jour : Standard 20 000 / VIP 40 000 / VVIP 60 000 (FC)
//   Admission : Standard 10 000 / VIP 20 000 / VVIP 30 000 (FC)
// TVA : 1.5% (cohérent avec les tarifs admission/suivi existants)
//
// Usage : node scripts/seed-tarifs-jour-hospitalisation.cjs
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

const TVA = 1.5;

// Définition des tarifs par type de chambre.
// key = code, type = type tarif, libelle, prixHT
const TARIFS = [
  // Jour d'hospitalisation par chambre
  { code: 'CHAMBRE_STANDARD', type: 'CHAMBRE_SIMPLE', libelle: 'Jour d\'hospitalisation - Chambre standard', prixHT: 20000 },
  { code: 'CHAMBRE_VIP', type: 'CHAMBRE_VIP', libelle: 'Jour d\'hospitalisation - Chambre VIP', prixHT: 40000 },
  { code: 'CHAMBRE_VVIP', type: 'CHAMBRE_VVIP', libelle: 'Jour d\'hospitalisation - Chambre VVIP', prixHT: 60000 },
  // Admission par type de chambre (fallback des frais d'admission)
  { code: 'ADMISSION_STANDARD', type: 'HOSPITALISATION_ADMISSION', libelle: 'Admission hospitalisation - Chambre standard', prixHT: 10000 },
  { code: 'ADMISSION_VIP', type: 'HOSPITALISATION_ADMISSION', libelle: 'Admission hospitalisation - Chambre VIP', prixHT: 20000 },
  { code: 'ADMISSION_VVIP', type: 'HOSPITALISATION_ADMISSION', libelle: 'Admission hospitalisation - Chambre VVIP', prixHT: 30000 },
];

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  // Tous les users (structures) existants
  const users = await c.query('SELECT id FROM "user" ORDER BY id');
  if (users.rows.length === 0) {
    console.log('Aucun utilisateur (structure) trouvé.');
    await c.end();
    return;
  }
  console.log(`Structures : ${users.rows.length}`);

  let created = 0;
  let skipped = 0;
  for (const u of users.rows) {
    for (const t of TARIFS) {
      const prixTTC = Math.round(t.prixHT * (1 + TVA / 100) * 100) / 100;
      const res = await c.query(
        `INSERT INTO tarif (user_id, type, code, libelle, "prixHT", "tauxTVA", "prixTTC", "isActive", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6, $7, true, now(), now())
         ON CONFLICT (user_id, type, code) DO NOTHING
         RETURNING id`,
        [u.id, t.type, t.code, t.libelle, t.prixHT, TVA, prixTTC],
      );
      if (res.rows.length > 0) {
        created++;
        console.log(`  ✅ user#${u.id} : ${t.code} (${t.type}) = ${t.prixHT} FC`);
      } else {
        skipped++;
        console.log(`  ⏭️  user#${u.id} : ${t.code} existe déjà`);
      }
    }
  }

  console.log(`\nTerminé : ${created} créés, ${skipped} déjà présents.`);
  await c.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
