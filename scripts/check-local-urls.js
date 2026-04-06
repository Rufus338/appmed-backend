require('dotenv').config();
const { Client } = require('pg');

const c = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

c.connect().then(async () => {
  const r1 = await c.query(
    "SELECT COUNT(*) FROM identity WHERE photo_url LIKE '/uploads/%' OR photo_url LIKE './uploads/%'"
  );
  console.log('identity photo_url locales:', r1.rows[0].count);

  const r2 = await c.query(
    'SELECT COUNT(*) FROM "user" WHERE "profilePhoto" LIKE \'/uploads/%\' OR "profilePhoto" LIKE \'./uploads/%\''
  );
  console.log('user profilePhoto locales:', r2.rows[0].count);

  const r3 = await c.query(
    'SELECT COUNT(*) FROM examens WHERE "fichiersResultats" IS NOT NULL AND "fichiersResultats"::text LIKE \'%uploads/%\''
  );
  console.log('examens fichiers locaux:', r3.rows[0].count);

  await c.end();
}).catch(e => { console.log('Erreur:', e.message); process.exit(1); });
