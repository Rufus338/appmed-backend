// Inspecte les colonnes réelles des tables à risque de mapping camelCase
const { Client } = require('pg');
const url = 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require';

const TABLES = ['catalogue_acte', 'catalogue_examen', 'acte_chirurgical', 'devis', 'package_medical', 'tarif'];
const FIELDS_TO_CHECK = ['dureeestimee', 'typeanesthesie', 'blocoperatoire', 'isactive', 'duree_estimee', 'type_anesthesie', 'bloc_operatoire'];

async function main() {
  const c = new Client({ connectionString: url });
  await c.connect();
  for (const t of TABLES) {
    try {
      const r = await c.query(
        "SELECT column_name, udt_name FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position",
        [t]
      );
      const cols = r.rows.map((x) => x.column_name);
      const hits = cols.filter((col) => FIELDS_TO_CHECK.includes(col));
      console.log(`TABLE ${t}:`);
      console.log(`  colonnes camelCase pliées: ${hits.length ? hits.join(', ') : '(aucune)'}`);
    } catch (e) {
      console.log(`TABLE ${t}: ERREUR ${e.message}`);
    }
  }
  await c.end();
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1); });
