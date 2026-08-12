// Génère les factures manquantes pour les actes chirurgicaux sans facture liée.
// Utilise la même logique que genererFactureDepuisActeChirurgical : prix depuis le
// catalogue, sinon tarif par type, sinon 0.
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();

  // Trouver les actes sans facture liée
  const actes = await c.query(`
    SELECT a.id AS acte_id, a."userId", a."patientId" AS patient_id, a."codeActe", a.categorie,
           a."typeIntervention", a."consultationId", a."createdByMembershipId"
    FROM acte_chirurgical a
    LEFT JOIN facture f ON f."acteChirurgical_id" = a.id
    WHERE f.id IS NULL
    ORDER BY a.id
  `);

  console.log(`Actes sans facture : ${actes.rows.length}`);
  if (actes.rows.length === 0) {
    console.log('Rien à faire.');
    await c.end();
    return;
  }

  let created = 0;
  for (const acte of actes.rows) {
    try {
      // 1. Prix depuis le catalogue (code exact, puis catégorie)
      let prix = 0;
      let tva = 0;
      const code = acte.codeActe || acte.typeIntervention || '';
      const catRes = await c.query(
        `SELECT prix FROM catalogue_acte WHERE code = $1 AND disponible = true LIMIT 1`,
        [code],
      );
      if (catRes.rows[0]) {
        prix = Number(catRes.rows[0].prix) || 0;
      } else {
        const catFallback = await c.query(
          `SELECT prix FROM catalogue_acte WHERE categorie = $1 AND disponible = true LIMIT 1`,
          [acte.categorie || 'CHIRURGIE'],
        );
        if (catFallback.rows[0]) {
          prix = Number(catFallback.rows[0].prix) || 0;
        }
      }
      if (prix <= 0) {
        // Tarif manuel fallback (table tarif : colonne user_id en snake_case)
        const tarif = await c.query(
          `SELECT "prixHT", "tauxTVA" FROM tarif WHERE "user_id" = $1 AND (code = $2 OR type = 'ACTE_CHIRURGICAL') AND "isActive" = true LIMIT 1`,
          [acte.userId, code],
        );
        if (tarif.rows[0]) {
          prix = Number(tarif.rows[0].prixHT) || 0;
          tva = Number(tarif.rows[0].tauxTVA) || 0;
        }
      }

      const montantHT = prix;
      const montantTVA = (montantHT * tva) / 100;
      const montantTTC = montantHT + montantTVA;

      // 2. Numéro de facture unique
      const year = new Date().getFullYear();
      const countRes = await c.query(
        `SELECT COUNT(*)::int AS n FROM facture WHERE "user_id" = $1 AND "dateFacture" >= $2`,
        [acte.userId, `${year}-01-01`],
      );
      const numero = `FACT-${year}-${String(countRes.rows[0].n + 1).padStart(5, '0')}`;

      // 3. Créer la facture
      const factureRes = await c.query(
        `INSERT INTO facture (
           "user_id", "patient_id", "numeroFacture", "dateFacture", "type", "statut",
           "montantHT", "montantTVA", "montantTTC", "montantNet", "montantPaye", "montantRestant",
           "source_revenu", "acteChirurgical_id", "consultation_id", "cree_par_membership_id", "currency"
         ) VALUES ($1,$2,$3,NOW(),'ACTE_CHIRURGICAL','BROUILLON',$4,$5,$6,$6,0,$6,'ACTES_CHIRURGICAUX',$7,$8,$9,'FC')
         RETURNING id`,
        [acte.userId, acte.patient_id, numero, montantHT, montantTVA, montantTTC, acte.acte_id, acte.consultationId, acte.createdByMembershipId],
      );
      const factureId = factureRes.rows[0].id;

      // 4. Ligne de facture
      await c.query(
        `INSERT INTO ligne_facture (
           "type", description, quantite, "prixUnitaire", "tauxTVA", "montantHT", "montantTVA", "montantTTC",
           "facture_id", "acteChirurgical_id", "consultation_id"
         ) VALUES ('ACTE_CHIRURGICAL', $1, 1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          `Intervention ${code} #${acte.acte_id}` || `Intervention #${acte.acte_id}`,
          prix,
          tva,
          montantHT,
          montantTVA,
          montantTTC,
          factureId,
          acte.acte_id,
          acte.consultationId,
        ],
      );

      console.log(`  ✅ Facture #${factureId} créée pour acte #${acte.acte_id} (${montantTTC} FC)`);
      created++;
    } catch (err) {
      console.error(`  ❌ Erreur pour acte #${acte.acte_id}: ${err.message}`);
    }
  }

  console.log(`\nTerminé : ${created}/${actes.rows.length} factures créées.`);
  await c.end();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
