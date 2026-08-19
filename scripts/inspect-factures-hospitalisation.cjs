// Inspection : factures des hospitalisations terminées (jours/chambre/admission)
// Usage : node scripts/inspect-factures-hospitalisation.cjs
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  const cols = await c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='facture' ORDER BY ordinal_position"
  );
  const names = new Set(cols.rows.map((r) => r.column_name));
  // Colonnes réelles de facture (snake_case : hospitalization_id, billing_anchor, ...)
  const colBilling = names.has('billing_anchor') ? 'billing_anchor' : 'billingAnchor';
  const colHosp = names.has('hospitalization_id') ? 'hospitalization_id' : 'hospitalizationId';
  const colMontant = names.has('montantHT') ? '"montantHT"' : 'montant_ht';
  const colStatut = names.has('statut') ? 'statut' : 'status';
  const colDate = names.has('dateFacture') ? '"dateFacture"' : 'date_facture';
  const colUser = names.has('user_id') ? 'user_id' : 'userId';

  console.log('facture cols:', [...names].join(', '));

  // Factures liées à une hospitalisation (admission, jours, sortie)
  const rows = await c.query(
    `SELECT ${colHosp} AS hospid, ${colBilling} AS anchor, ${colMontant} AS montant_ht,
            ${colStatut} AS st, ${colDate} AS dt, ${colUser} AS uid
     FROM facture
     WHERE ${colHosp} IS NOT NULL
     ORDER BY ${colHosp}, ${colBilling}`
  );
  console.log(`\n=== Factures liées à des hospitalisations : ${rows.rows.length} ===`);
  console.table(rows.rows);

  // Factures de jours à 0 (anomalie avant le seed des tarifs)
  const zero = await c.query(
    `SELECT ${colHosp} AS hospid, ${colBilling} AS anchor, ${colMontant} AS montant_ht
     FROM facture
     WHERE ${colHosp} IS NOT NULL AND ${colBilling} LIKE 'JOUR_%' AND ${colMontant} <= 0`
  );
  console.log(`\n=== Factures JOUR_* à 0 FC (anomalie) : ${zero.rows.length} ===`);
  console.table(zero.rows);

  await c.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
