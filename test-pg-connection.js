const pg = require('pg');

const client = new pg.Client({
  host: 'localhost',
  port: 5432,
  user: 'postgres',
  password: 'TshijibaTshamasanga',
  database: 'mediqora_db',
  statement_timeout: 5000,
  connectionTimeoutMillis: 5000,
});

console.log('Attempting to connect to PostgreSQL...');
const startTime = Date.now();

client.on('error', (err) => {
  console.error('Client error:', err);
  process.exit(1);
});

client.connect((err) => {
  const connectTime = Date.now() - startTime;
  console.log(`Connection attempt took ${connectTime}ms`);

  if (err) {
    console.error('Connection error:', err.message);
    process.exit(1);
  }

  console.log('✅ Connected successfully!');

  client.query('SELECT version()', (err, res) => {
    const queryTime = Date.now() - startTime - connectTime;
    console.log(`Query took ${queryTime}ms`);

    if (err) {
      console.error('Query error:', err.message);
      client.end();
      process.exit(1);
    }

    console.log('PostgreSQL version:', res.rows[0].version);
    client.end();
    process.exit(0);
  });

  setTimeout(() => {
    console.error('Query timeout - no response after 10 seconds');
    process.exit(1);
  }, 10000);
});
