// Inspection : tarifs existants liés à l'hospitalisation / chambre / jour
// Usage : node scripts/inspect-tarifs-hospitalisation.cjs
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  const cols = await c.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='tarif' ORDER BY ordinal_position"
  );
  const names = new Set(cols.rows.map((r) => r.column_name));
  const q = (col) => (names.has(col) ? `"${col}"` : null);
  const colType = q('type');
  const colCode = q('code');
  const colLibelle = q('libelle');
  const colPrix = q('prixHT');
  const colTva = q('tauxTVA');
  const colUser = q('user_id');
  const colActive = q('isActive');

  console.log('tarif cols:', [...names].join(', '));

  console.log('\n=== Tarifs liés à l\'hospitalisation / chambre / jour ===');
  const rows = await c.query(
    `SELECT ${colUser} AS uid, ${colType} AS type_t, ${colCode} AS code_t, ${colLibelle} AS libelle_t,
            ${colPrix} AS prix_ht, ${colTva} AS tva, ${colActive} AS active_t
     FROM tarif
     WHERE ${colType} ILIKE '%HOSPITALISATION%'
        OR ${colType} ILIKE '%CHAMBRE%'
        OR ${colCode} ILIKE '%CHAMBRE%'
        OR ${colCode} ILIKE '%HOSPIT%'
        OR ${colCode} ILIKE '%JOUR%'
     ORDER BY ${colUser}, ${colCode}`
  );
  console.table(rows.rows);

  console.log('\n=== Tous les types de tarif distincts ===');
  const types = await c.query(`SELECT DISTINCT ${colType} AS type_t FROM tarif ORDER BY 1`);
  console.log(types.rows.map((r) => r.type_t).join(', '));

  await c.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
