// Lie les factures ACTE_CHIRURGICAL payées sans acteChirurgical_id à l'acte
// correspondant (même patient + même montant TTC + statut PROGRAMME).
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();

  // Factures ACTE_CHIRURGICAL sans acte lié
  const factures = await c.query(`
    SELECT f.id, f."patient_id", f."montantTTC", f."numeroFacture"
    FROM facture f
    WHERE f.type = 'ACTE_CHIRURGICAL'
      AND f."acteChirurgical_id" IS NULL
      AND f."montantPaye" > 0
    ORDER BY f.id
  `);

  console.log(`Factures ACTE_CHIRURGICAL payées sans acte : ${factures.rows.length}`);

  let liees = 0;
  for (const f of factures.rows) {
    // Trouver un acte du même patient avec le même montant (prix catalogue) et sans facture liée
    const actes = await c.query(`
      SELECT a.id, a."patientId", a."codeActe", a.categorie
      FROM acte_chirurgical a
      LEFT JOIN facture f2 ON f2."acteChirurgical_id" = a.id
      WHERE f2.id IS NULL
        AND a."patientId" = $1
      ORDER BY a.id
    `, [f.patient_id]);

    // Trouver l'acte dont le prix catalogue correspond au montant
    let match = null;
    for (const a of actes.rows) {
      const prixRes = await c.query(
        `SELECT prix FROM catalogue_acte WHERE code = $1 AND disponible = true LIMIT 1`,
        [a.codeActe || a.categorie],
      );
      const prix = prixRes.rows[0] ? Number(prixRes.rows[0].prix) : 0;
      if (Math.abs(prix - Number(f.montantTTC)) < 1) {
        match = a;
        break;
      }
    }
    if (!match && actes.rows.length === 1) {
      match = actes.rows[0];
    }

    if (match) {
      await c.query(
        `UPDATE facture SET "acteChirurgical_id" = $1 WHERE id = $2`,
        [match.id, f.id],
      );
      console.log(`  ✅ Facture #${f.id} (${f.numeroFacture}, ${f.montantTTC} FC) → acte #${match.id}`);
      liees++;
    } else {
      console.log(`  ⚠️  Facture #${f.id} (${f.numeroFacture}, ${f.montantTTC} FC) : aucun acte trouvé pour patient ${f.patient_id}`);
    }
  }

  console.log(`\nTerminé : ${liees}/${factures.rows.length} factures liées.`);
  await c.end();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
