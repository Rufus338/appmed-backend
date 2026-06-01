const pg = require('pg');
const OrigPool = pg.Pool;
pg.Pool = function(options: any) {
  console.log('--- TypeORM Pool Options ---');
  console.dir(options, { depth: null });
  console.log('----------------------------');
  return new OrigPool(options);
};

const ds = require('./src/data-source');
const db = ds.AppDataSource || ds.default || ds;
console.log('Starting DB INIT test...');
db.initialize()
  .then(() => {
    console.log('DB INIT OK');
    return db.destroy();
  })
  .then(() => {
    console.log('DB DESTROY OK');
  })
  .catch((e: any) => {
    console.error('DB INIT ERR:', e);
  })
  .finally(() => {
    console.log('Done.');
    process.exit(0);
  });
