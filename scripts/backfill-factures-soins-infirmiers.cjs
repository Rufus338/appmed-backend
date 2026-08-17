// Backfill : génère les factures manquantes pour les actes infirmiers (nurse_actions)
// sans facture liée. Source de revenu SOINS_INFIRMIERS, tarif ACTE_INFIRMIER/CARE.
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  // Colonnes réelles de ligne_facture
  const cols = await c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='ligne_facture' ORDER BY ordinal_position"
  );
  console.log('ligne_facture cols:', cols.rows.map(r => r.column_name).join(', '));

  // Actes infirmiers sans facture
  const actes = await c.query(`
    SELECT a.id AS acte_id, p."userId" AS user_id, a.patient_id, a."typeAction" AS type_acte,
           a."dateTime", a.staff_membership_id, a.consultation_id, a.hospitalization_id
    FROM nurse_actions a
    LEFT JOIN patient p ON p.id = a.patient_id
    LEFT JOIN facture f ON f.acte_infirmier_id = a.id
    WHERE f.id IS NULL
    ORDER BY a.id
  `);
  console.log(`\nActes infirmiers sans facture : ${actes.rows.length}`);

  if (actes.rows.length === 0) {
    console.log('Rien à faire.');
    await c.end();
    return;
  }

  let created = 0;
  let counter = 0;
  const year = new Date().getFullYear();
  // Base du compteur : nb factures existantes de l'année (toutes user)
  const baseCount = await c.query(
    `SELECT COUNT(*)::int AS n FROM facture WHERE "dateFacture" >= $1`,
    [`${year}-01-01`],
  );
  let seq = Number(baseCount.rows[0].n) || 0;

  for (const acte of actes.rows) {
    try {
      const userId = Number(acte.user_id) || 1;
      const code = acte.type_acte || 'ACTE_INFIRMIER';

      // Tarif : code exact, puis générique ACTE_INFIRMIER
      let prix = 0;
      let tva = 0;
      const tarif = await c.query(
        `SELECT "prixHT", "tauxTVA" FROM tarif
         WHERE "user_id" = $1 AND "isActive" = true AND (code = $2 OR type = 'ACTE_INFIRMIER')
         ORDER BY (code = $2) DESC, id ASC LIMIT 1`,
        [userId, code],
      );
      if (tarif.rows[0]) {
        prix = Number(tarif.rows[0].prixHT) || 0;
        tva = Number(tarif.rows[0].tauxTVA) || 0;
      } else {
        console.log(`  ⚠️ Aucun tarif pour acte #${acte.acte_id} (${code}), prix=0`);
      }

      const montantHT = prix;
      const montantTVA = (montantHT * tva) / 100;
      const montantTTC = montantHT + montantTVA;

      // Numéro de facture UNIQUE (incrément séquentiel garanti)
      seq += 1;
      const numero = `FACT-${year}-${String(seq).padStart(5, '0')}`;

      // Créer la facture (BROUILLON, source SOINS_INFIRMIERS)
      const factureRes = await c.query(
        `INSERT INTO facture (
           "user_id", "patient_id", "numeroFacture", "dateFacture", "type", "statut",
           "montantHT", "montantTVA", "montantTTC", "montantNet", "montantPaye", "montantRestant",
           "source_revenu", "acte_infirmier_id", "consultation_id", "hospitalization_id", "cree_par_membership_id", "currency"
         ) VALUES ($1,$2,$3,$4,'CONSULTATION','BROUILLON',$5,$6,$7,$7,0,$7,'SOINS_INFIRMIERS',$8,$9,$10,$11,'FC')
         RETURNING id`,
        [userId, acte.patient_id, numero, acte.dateTime, montantHT, montantTVA, montantTTC,
         acte.acte_id, acte.consultation_id, acte.hospitalization_id, acte.staff_membership_id],
      );
      const factureId = factureRes.rows[0].id;

      // Ligne de facture
      await c.query(
        `INSERT INTO ligne_facture (
           "type", description, quantite, "prixUnitaire", "tauxTVA", "montantHT", "montantTVA", "montantTTC",
           "facture_id"
         ) VALUES ('ACTE_MEDICAL', $1, 1, $2, $3, $4, $5, $6, $7)`,
        [
          `Acte infirmier: ${code} #${acte.acte_id}`,
          prix, tva, montantHT, montantTVA, montantTTC, factureId,
        ],
      );

      console.log(`  ✅ Facture #${factureId} créée pour acte infirmier #${acte.acte_id} (${montantTTC} FC, ${code})`);
      created++;
    } catch (err) {
      console.error(`  ❌ Erreur pour acte #${acte.acte_id}: ${err.message}`);
    }
  }

  console.log(`\nTerminé : ${created}/${actes.rows.length} factures créées.`);
  await c.end();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
