// Inspection : contraintes NOT NULL / valeurs par défaut de la table tarif
require('dotenv').config({ path: 'C:/Users/Dell/Documents/Mediqora-backend/.env' });
const { Client } = require('pg');

async function main() {
  const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();

  const r = await c.query(`
    SELECT column_name, is_nullable, column_default, data_type
    FROM information_schema.columns
    WHERE table_name='tarif' AND is_nullable='NO'
    ORDER BY ordinal_position
  `);
  console.log('=== Colonnes NOT NULL de tarif ===');
  console.table(r.rows);

  const uniq = await c.query(`
    SELECT conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint WHERE conrelid='tarif'::regclass AND contype='u'
  `);
  console.log('=== Contraintes UNIQUE ===');
  console.table(uniq.rows);

  await c.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
