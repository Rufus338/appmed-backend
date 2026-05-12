// NOTE:
// `src/data-source.js` exists alongside `src/data-source.ts`, so an extension-less
// import can resolve to the stale JS file when running under ts-node. Load the TS
// datasource explicitly for diagnostics.
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppDataSource } = require('./src/data-source.ts');

async function checkHospitalizationSchema() {
  try {
    await AppDataSource.initialize();
    console.log('✅ Connected to database');

    const result = await AppDataSource.query(`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = 'hospitalization'
      ORDER BY ordinal_position;
    `);

    console.log('\n📋 Hospitalization table columns:');
    console.table(result);

    // Check specifically for userId
    const userIdColumn = result.find(
      (col: any) =>
        col.column_name === 'userId' || col.column_name === 'user_id',
    );
    if (userIdColumn) {
      console.log('\n✅ userId column EXISTS:', userIdColumn);
    } else {
      console.log('\n⚠️  WARNING: No userId column found!');
    }

    await AppDataSource.destroy();
  } catch (error) {
    console.error('❌ Error:', error);
    process.exit(1);
  }
}

checkHospitalizationSchema();
