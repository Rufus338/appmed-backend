// Inspecte la structure réelle de la table catalogue_acte en base
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();
  const r = await c.query(
    "SELECT column_name, data_type, udt_name FROM information_schema.columns WHERE table_name = 'catalogue_acte' ORDER BY ordinal_position"
  );
  console.log('COLONNES DE catalogue_acte :');
  r.rows.forEach((x) => console.log(`  ${x.column_name}  (${x.udt_name})`));
  await c.end();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
