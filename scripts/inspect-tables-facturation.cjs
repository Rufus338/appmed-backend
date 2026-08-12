// Inspecte les colonnes des tables facture et ligne_facture
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();
  for (const t of ['facture', 'ligne_facture', 'acte_chirurgical', 'catalogue_acte', 'tarif']) {
    const r = await c.query(
      "SELECT column_name, data_type FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position",
      [t]
    );
    console.log(`=== ${t} ===`);
    r.rows.forEach((x) => console.log(`  ${x.column_name} (${x.data_type})`));
  }
  await c.end();
}
main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
