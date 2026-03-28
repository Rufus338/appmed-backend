const { DataSource } = require('typeorm');
const { config } = require('dotenv');
const path = require('path');

config();

const isTest = process.env.NODE_ENV === 'test';

const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USERNAME || 'postgres',
  password: process.env.DATABASE_PASSWORD || '3220RufusM',
  database: process.env.DATABASE_NAME || 'mediqora_db',
  synchronize: false,
  migrationsRun: false, // false PARTOUT (on lance migration:run manuellement !)
  entities: [path.join(__dirname, '/**/*.entity.{js,ts}')],
  migrations: [path.join(__dirname, '/migrations/*.{js,ts}')],
  logging: process.env.NODE_ENV !== 'production',
});

module.exports = AppDataSource;
