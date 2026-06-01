async function testTypeORMConnection() {
  try {
    console.log('Loading data-source module...');
    const dsModule = await import('./src/data-source');
    console.log('Module loaded');
    console.log('Module keys:', Object.keys(dsModule));

    // Access the DataSource (it might be default or named export)
    const AppDataSource =
      (dsModule as any).AppDataSource || (dsModule as any).default;

    if (!AppDataSource) {
      throw new Error('AppDataSource not found');
    }

    console.log('AppDataSource obtained, attempting initialize...');

    const initPromise = AppDataSource.initialize();
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(
        () => reject(new Error('TypeORM init timeout after 10s')),
        10000,
      );
    });

    await Promise.race([initPromise, timeoutPromise]);

    console.log('✅ TypeORM initialized!');

    // Try a simple query
    console.log('Running test query...');
    const result = await AppDataSource.query('SELECT 1 as test');
    console.log('✅ Query successful:', result);

    await AppDataSource.destroy();
    console.log('✅ Connection closed');
  } catch (error) {
    console.error('❌ Error:', error instanceof Error ? error.message : error);
    if (error instanceof Error) {
      console.error('Stack:', error.stack);
    }
    process.exit(1);
  }
}

testTypeORMConnection();
