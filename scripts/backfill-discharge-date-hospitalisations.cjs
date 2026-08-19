// Backfill : date de fin des hospitalisations terminées sans dischargeDate.
//
// Contexte (règle métier) : dès qu'une hospitalisation passe à un statut terminal
// (DISCHARGED / TRANSFERRED, ou Décès / Sortie forcée via dischargeType), le
// compteur des jours doit être arrêté à la date réelle de fin. Les anciennes
// hospitalisations marquées sorties/transférées mais SANS dischargeDate continuaient
// à compter les jours jusqu'à aujourd'hui. Ce script attribue une date de fin :
//   1. pendingDischargeDate si présente (date de mise en attente de sortie)
//   2. sinon updatedAt (dernière modification)
//
// Idempotent : seules les lignes sans dischargeDate sont mises à jour.
//
// Usage : node scripts/backfill-discharge-date-hospitalisations.cjs
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  // Détecter les noms réels des colonnes (synchronize peut avoir plié les camelCase).
  // information_schema renvoie le nom sans guillemets (ex: admissionDate) ;
  // l'accès SQL doit utiliser les guillemets doubles pour préserver la casse.
  const cols = await c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='hospitalization' ORDER BY ordinal_position"
  );
  const names = new Set(cols.rows.map((r) => r.column_name));
  const q = (col) => (names.has(col) ? `"${col}"` : null);

  const colDischargeDate = q('dischargeDate');
  const colDischargeType = q('dischargeType');
  const colPending = q('pendingDischargeDate');
  const colUpdated = q('updatedAt');
  const colStatus = q('status');
  if (!colDischargeDate || !colStatus) {
    console.error('Colonnes attendues absentes:', [...names].join(', '));
    process.exit(1);
  }
  console.log('hospitalization cols:', [...names].join(', '));

  // Hospitalisations terminales sans date de fin
  const rows = await c.query(`
    SELECT id, ${colStatus} AS status, ${colDischargeType} AS discharge_type,
           ${colPending} AS pending_date, ${colUpdated} AS updated_at
    FROM hospitalization
    WHERE ${colStatus} IN ('DISCHARGED', 'TRANSFERRED')
      AND (${colDischargeDate} IS NULL)
    ORDER BY id
  `);
  console.log(`\nHospitalisations terminales sans dischargeDate : ${rows.rows.length}`);

  if (rows.rows.length === 0) {
    console.log('Rien à faire.');
    await c.end();
    return;
  }

  let updated = 0;
  for (const r of rows.rows) {
    try {
      // Date de fin : pendingDischargeDate sinon updatedAt
      const endDate = r.pending_date || r.updated_at;
      if (!endDate) {
        console.log(`  ⚠️ Hospitalisation #${r.id} sans date de référence — ignorée`);
        continue;
      }
      await c.query(
        `UPDATE hospitalization SET ${colDischargeDate} = $1 WHERE id = $2`,
        [endDate, r.id],
      );
      console.log(
        `  ✅ #${r.id} (${r.status}${r.discharge_type ? '/' + r.discharge_type : ''}) → dischargeDate = ${new Date(endDate).toISOString()}`
      );
      updated++;
    } catch (err) {
      console.error(`  ❌ Erreur #${r.id}:`, err.message);
    }
  }

  console.log(`\nTerminé : ${updated}/${rows.rows.length} hospitalisations mises à jour.`);
  await c.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
