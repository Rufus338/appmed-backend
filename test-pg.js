const { Client } = require('pg');
require('dotenv').config();

async function testPg() {
  console.log('Connecting to', process.env.DATABASE_URL);
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    statement_timeout: 5000,
    connectionTimeoutMillis: 5000
  });

  try {
    await client.connect();
    console.log('Connected!');
    const res = await client.query('SELECT current_schema()');
    console.log('Schema:', res.rows);
  } catch (err) {
    console.error('Error:', err);
  } finally {
    await client.end();
  }
}

testPg();
