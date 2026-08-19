// Inspection : état réel de l'hospitalisation #29 (et des lignes terminales)
// Usage : node scripts/inspect-hospitalization-29.cjs
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  const cols = await c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='hospitalization' ORDER BY ordinal_position"
  );
  const names = new Set(cols.rows.map((r) => r.column_name));
  // information_schema renvoie le nom sans guillemets (ex: admissionDate).
  // L'accès SQL doit utiliser les guillemets doubles pour préserver la casse.
  const q = (col) => (names.has(col) ? `"${col}"` : null);
  const colDischargeDate = q('dischargeDate');
  const colDischargeType = q('dischargeType');
  const colDischargeSummary = q('dischargeSummary');
  const colStatus = q('status');
  const colPending = q('pendingDischargeDate');
  const colAdmission = q('admissionDate');
  const colTransfer = q('transferDetails');

  if (!colStatus || !colAdmission) {
    console.error('Colonnes attendues absentes:', [...names].join(', '));
    process.exit(1);
  }

  console.log('=== Hospitalisation #29 ===');
  const h = await c.query(
    `SELECT id, ${colAdmission} AS admission, ${colDischargeDate} AS discharge_date,
            ${colDischargeType} AS discharge_type, ${colStatus} AS status,
            ${colPending} AS pending_date, ${colTransfer} AS transfer_details,
            LEFT(${colDischargeSummary}, 80) AS summary
     FROM hospitalization WHERE id = 29`
  );
  console.dir(h.rows[0], { depth: null });

  console.log('\n=== Répartition des statuts / dischargeType (aperçu) ===');
  const dist = await c.query(
    `SELECT ${colStatus} AS status, ${colDischargeType} AS discharge_type, COUNT(*)::int AS n
     FROM hospitalization GROUP BY 1, 2 ORDER BY 3 DESC`
  );
  console.table(dist.rows);

  console.log('\n=== Lignes terminales avec dischargeType DECEASED/AGAINST_ADVICE mais statut non terminal ===');
  const half = await c.query(
    `SELECT id, ${colStatus} AS status, ${colDischargeType} AS discharge_type, ${colDischargeDate} AS discharge_date
     FROM hospitalization
     WHERE ${colDischargeType} IN ('DECEASED', 'AGAINST_ADVICE')
       AND ${colStatus} NOT IN ('DISCHARGED', 'TRANSFERRED')`
  );
  console.table(half.rows);

  console.log('\n=== Lignes DISCHARGED/TRANSFERRED SANS dischargeDate (backfill candidat) ===');
  const noEnd = await c.query(
    `SELECT id, ${colStatus} AS status, ${colDischargeType} AS discharge_type
     FROM hospitalization
     WHERE ${colStatus} IN ('DISCHARGED', 'TRANSFERRED') AND ${colDischargeDate} IS NULL`
  );
  console.table(noEnd.rows);

  await c.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
