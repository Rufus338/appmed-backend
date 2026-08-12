// Vérifie les factures récentes payées (potentiellement liées à des actes)
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();

  console.log('=== FACTURES RÉCENTES PAYÉES OU AVEC PAIEMENT ===');
  const r = await c.query(`
    SELECT f.id, f.type, f.statut, f."montantTTC", f."montantPaye", f."montantRestant",
           f."acteChirurgical_id", f."consultation_id", f."patient_id", f."numeroFacture",
           f."dateFacture"
    FROM facture f
    WHERE (f."montantPaye" > 0 OR f.statut IN ('PAYEE','PARTIELLE'))
      AND f."dateFacture" >= '2026-08-10'
    ORDER BY f.id DESC
    LIMIT 30
  `);
  r.rows.forEach((row) => {
    console.log(
      `facture#${row.id} [${row.type}] [${row.statut}] TTC=${row.montantTTC} paye=${row.montantPaye} ` +
      `acteId=${row.acteChirurgical_id ?? '-'} consultId=${row.consultation_id ?? '-'} patient=${row.patient_id} ${row.numeroFacture}`
    );
  });
  await c.end();
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
