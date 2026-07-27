const { Client } = require('pg');
const client = new Client({
  connectionString: 'postgresql://neondb_owner:npg_EA9MIfFu3xbm@ep-plain-rice-a2sb5v9x-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require',
});
async function main() {
  await client.connect();
  const r = await client.query("DELETE FROM tarif WHERE user_id=1 AND type='CONSULTATION_GENERALE' AND code='CG'");
  console.log(r.rowCount, 'ligne(s) supprimée(s)');
  await client.end();
}
main().catch(e => { console.error(e.message); process.exit(1); });
