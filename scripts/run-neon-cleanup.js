require('dotenv').config();
const { Client } = require('pg');

const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

c.connect().then(async () => {
  console.log('Nettoyage Neon en cours...\n');

  const r1 = await c.query("DELETE FROM email_tokens WHERE expires_at < NOW()");
  console.log('email_tokens expirés supprimés:', r1.rowCount);

  const r2 = await c.query(
    'DELETE FROM notifications WHERE "read" = true AND "createdAt" < NOW() - INTERVAL \'30 days\''
  );
  console.log('notifications lues > 30j supprimées:', r2.rowCount);

  const r3 = await c.query(
    'DELETE FROM audit_logs WHERE "createdAt" < NOW() - INTERVAL \'6 months\''
  );
  console.log('audit_logs > 6 mois supprimés:', r3.rowCount);

  console.log('\nNettoyage terminé.');
  await c.end();
}).catch(e => { console.log('Erreur:', e.message); process.exit(1); });
