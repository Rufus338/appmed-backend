import { DataSource } from 'typeorm';
import { config } from 'dotenv';
import path from 'path';

config();

const isTest = process.env.NODE_ENV === 'test';

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  username: process.env.DATABASE_USERNAME || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'RufusM',
  database: process.env.DATABASE_NAME || 'appmed_db',
  synchronize: false,
  migrationsRun: false,       // false PARTOUT (on lance migration:run manuellement !)
  entities: [path.join(__dirname, '/**/*.entity.{js,ts}')],
  migrations: [path.join(__dirname, '/migrations/*.{js,ts}')],
  logging: process.env.NODE_ENV !== 'production',
});
