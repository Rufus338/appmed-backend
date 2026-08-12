// Inspecte les actes chirurgicaux, leurs factures liées et les paiements
// pour diagnostiquer pourquoi des actes payés affichent encore « Non payé ».
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();

  console.log('=== ACTES CHIRURGICAUX RÉCENTS + FACTURES LIÉES ===');
  const r = await c.query(`
    SELECT a.id AS acte_id, a.statut, a."dateOperation",
           f.id AS facture_id, f.statut AS fact_statut,
           f."montantTTC", f."montantPaye", f."montantRestant", f."acteChirurgical_id"
    FROM acte_chirurgical a
    LEFT JOIN facture f ON f."acteChirurgical_id" = a.id
    ORDER BY a.id DESC
    LIMIT 25
  `);
  r.rows.forEach((row) => {
    console.log(
      `acte#${row.acte_id} [${row.statut}] | facture#${row.facture_id ?? 'AUCUNE'} [${row.fact_statut ?? '-'}] ` +
      `TTC=${row.montantTTC} paye=${row.montantPaye} restant=${row.montantRestant}`
    );
  });

  console.log('\n=== PAIEMENTS DES FACTURES D\'ACTES ===');
  const p = await c.query(`
    SELECT f."acteChirurgical_id" AS acte_id, f.id AS facture_id, f.statut,
           COUNT(pa.id) AS nb_paiements, COALESCE(SUM(pa.montant), 0) AS total_paye
    FROM facture f
    LEFT JOIN paiement pa ON pa.facture_id = f.id
    WHERE f."acteChirurgical_id" IS NOT NULL
    GROUP BY f.id, f."acteChirurgical_id", f.statut
    ORDER BY f."acteChirurgical_id" DESC
    LIMIT 25
  `);
  p.rows.forEach((row) => {
    console.log(
      `acte#${row.acte_id} | facture#${row.facture_id} [${row.statut}] | ${row.nb_paiements} paiements | total=${row.total_paye}`
    );
  });

  await c.end();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
