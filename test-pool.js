const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 60000,
});

pool.query('SELECT current_schema()')
  .then(res => {
    console.log('OK', res.rows);
    process.exit(0);
  })
  .catch(e => {
    console.error('ERR', e);
    process.exit(1);
  });
