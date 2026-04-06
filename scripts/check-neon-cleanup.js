require('dotenv').config();
const { Client } = require('pg');

const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function cols(c, table) {
  const r = await c.query(
    'SELECT column_name FROM information_schema.columns WHERE table_name=$1 AND table_schema=$2',
    [table, 'public']
  );
  return r.rows.map(x => x.column_name);
}

c.connect().then(async () => {
  // Lister les tables
  const tables = await c.query(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename"
  );
  const names = tables.rows.map(x => x.tablename);
  console.log('Tables:', names.join(', '));
  console.log('');

  // email_tokens
  if (names.includes('email_tokens')) {
    const c1 = await cols(c, 'email_tokens');
    console.log('email_tokens colonnes:', c1.join(', '));
    const expCol = c1.find(x => x.includes('expir'));
    if (expCol) {
      const r = await c.query(`SELECT COUNT(*) FROM email_tokens WHERE "${expCol}" < NOW()`);
      console.log('email_tokens expirés:', r.rows[0].count);
    }
  }

  // identity
  if (names.includes('identity')) {
    const r1 = await c.query("SELECT COUNT(*) FROM identity WHERE deleted_at IS NOT NULL");
    console.log('identity soft-deleted:', r1.rows[0].count);
    const r2 = await c.query("SELECT COUNT(*) FROM identity WHERE photo_url = ''");
    console.log("identity photo_url vide (''):", r2.rows[0].count);
  }

  // notifications
  if (names.includes('notifications')) {
    const c1 = await cols(c, 'notifications');
    console.log('notifications colonnes:', c1.join(', '));
    const readCol = c1.find(x => x.toLowerCase().includes('read'));
    const dateCol = c1.find(x => x.toLowerCase().includes('creat') || x.toLowerCase().includes('date'));
    if (readCol && dateCol) {
      const r = await c.query(
        `SELECT COUNT(*) FROM notifications WHERE "${readCol}" = true AND "${dateCol}" < NOW() - INTERVAL '30 days'`
      );
      console.log('notifications lues > 30j:', r.rows[0].count);
    }
  }

  // password_history
  if (names.includes('password_history')) {
    const c1 = await cols(c, 'password_history');
    console.log('password_history colonnes:', c1.join(', '));
    const dateCol = c1.find(x => x.toLowerCase().includes('creat') || x.toLowerCase().includes('date'));
    if (dateCol) {
      const r = await c.query(
        `SELECT COUNT(*) FROM password_history WHERE "${dateCol}" < NOW() - INTERVAL '90 days'`
      );
      console.log('password_history > 90 jours:', r.rows[0].count);
    }
  }

  // audit_logs
  if (names.includes('audit_logs')) {
    const c1 = await cols(c, 'audit_logs');
    console.log('audit_logs colonnes:', c1.join(', '));
    const dateCol = c1.find(x => x.toLowerCase().includes('creat') || x.toLowerCase().includes('timestamp') || x.toLowerCase().includes('date'));
    if (dateCol) {
      const r = await c.query(
        `SELECT COUNT(*) FROM audit_logs WHERE "${dateCol}" < NOW() - INTERVAL '6 months'`
      );
      console.log('audit_logs > 6 mois:', r.rows[0].count);
    }
  }

  // developer_api_logs
  if (names.includes('developer_api_logs')) {
    const c1 = await cols(c, 'developer_api_logs');
    const dateCol = c1.find(x => x.toLowerCase().includes('creat') || x.toLowerCase().includes('timestamp'));
    if (dateCol) {
      const r = await c.query(
        `SELECT COUNT(*) FROM developer_api_logs WHERE "${dateCol}" < NOW() - INTERVAL '30 days'`
      );
      console.log('developer_api_logs > 30j:', r.rows[0].count);
    }
  }

  await c.end();
}).catch(e => { console.log('Erreur:', e.message); process.exit(1); });
