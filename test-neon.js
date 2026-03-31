const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://neondb_owner:npg_A8DN4heIwniz@ep-small-glitter-agdfewlx-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require',
});

async function testConnection() {
  try {
    await client.connect();
    const res = await client.query('SELECT NOW()');
    console.log('✅ Connexion Node.js à Neon réussie ! Serveur à:', res.rows[0].now);
  } catch (err) {
    console.error('❌ Erreur de connexion:', err.message);
  } finally {
    await client.end();
  }
}

testConnection();
