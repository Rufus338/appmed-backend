const { DataSource } = require('typeorm');
require('dotenv').config();

const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USERNAME || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'RufusM',
  database: process.env.DATABASE_NAME || 'appmed_db',
  synchronize: false,
  migrationsRun: false,
  entities: ['dist/**/*.entity.js'],
  migrations: ['dist/migrations/*.js'],
  logging: true,
});

async function runMigrations() {
  try {
    console.log('Connexion à la base de données...');
    await AppDataSource.initialize();
    console.log('Exécution des migrations...');
    const migrations = await AppDataSource.runMigrations();
    console.log('Migrations exécutées:', migrations.length);
    migrations.forEach(m => console.log(' -', m.name));
  } catch (error) {
    console.error('Erreur:', error.message);
  } finally {
    if (AppDataSource.isInitialized) await AppDataSource.destroy();
  }
}

runMigrations();
