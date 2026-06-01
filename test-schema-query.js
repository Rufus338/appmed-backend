const pg = require('pg');

const client = new pg.Client({
  host: 'localhost',
  port: 5432,
  user: 'postgres',
  password: 'TshijibaTshamasanga',
  database: 'mediqora_db',
  statement_timeout: 10000,
  connectionTimeoutMillis: 5000,
});

console.log('Connecting...');
client.connect((err) => {
  if (err) {
    console.error('Connection error:', err.message);
    process.exit(1);
  }

  console.log('✅ Connected');
  console.log('Running: SELECT * FROM current_schema()');

  const startTime = Date.now();
  client.query('SELECT * FROM current_schema()', (err, res) => {
    const duration = Date.now() - startTime;
    console.log(`Query completed in ${duration}ms`);

    if (err) {
      console.error('Query error:', err.message);
      client.end();
      process.exit(1);
    }

    console.log('✅ Query result:', res.rows);
    client.end();
  });

  setTimeout(() => {
    console.error('❌ Query timeout after 15 seconds');
    process.exit(1);
  }, 15000);
});
