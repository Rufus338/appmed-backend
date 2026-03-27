import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import path from 'path';

// Load environment variables
config();

// ✅ PRIORITÉ: Variables locales PostgreSQL en premier, DATABASE_URL (Neon) en fallback
let dbConfig: {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
  ssl?: boolean | { rejectUnauthorized: boolean };
};

// Vérifier si les variables locales sont définies
const hasLocalConfig = process.env.DATABASE_HOST || 
                       process.env.DATABASE_USERNAME || 
                       process.env.DATABASE_NAME;

if (hasLocalConfig) {
  // ✅ UTILISER LA BASE LOCALE (PostgreSQL local)
  console.log('🔧 Utilisation de la base PostgreSQL locale');
  
  dbConfig = {
    host: process.env.DATABASE_HOST || 'localhost',
    port: parseInt(process.env.DATABASE_PORT || '5432', 10),
    username: process.env.DATABASE_USERNAME || 'postgres',
    password: process.env.DATABASE_PASSWORD || '',
    database: process.env.DATABASE_NAME || 'mediqora_db',
    // Pas de SSL pour la connexion locale
    ssl: process.env.DATABASE_SSL === 'true' 
      ? { rejectUnauthorized: false }
      : false,
  };
} else if (process.env.DATABASE_URL) {
  // Fallback: Parser l'URL de connexion Neon si aucune variable locale
  console.log('☁️ Utilisation de DATABASE_URL (Neon)');
  const url = new URL(process.env.DATABASE_URL);
  dbConfig = {
    host: url.hostname,
    port: parseInt(url.port || '5432', 10),
    username: url.username,
    password: url.password,
    database: url.pathname.slice(1),
    ssl: url.searchParams.get('sslmode') === 'require' || url.searchParams.get('sslmode') === 'prefer'
      ? { rejectUnauthorized: false }
      : false,
  };
} else {
  // Aucune configuration trouvée
  throw new Error(
    '❌ Aucune configuration de base de données trouvée. ' +
    'Veuillez définir DATABASE_HOST/DATABASE_USERNAME/DATABASE_NAME ou DATABASE_URL',
  );
}

const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  ...dbConfig,
  synchronize: false,
  migrationsRun: false,
  entities: [
    // Inclure toutes les entités SAUF celles du dossier offline (SQLite uniquement)
    // Les entités offline utilisent le suffixe .sqlite.ts au lieu de .entity.ts
    path.join(__dirname, '/**/*.entity.{js,ts}'),
  ],
  migrations: [path.join(__dirname, '/migrations/*.{js,ts}')],
  logging: process.env.NODE_ENV !== 'production',
  // ✅ FIX ENCODAGE: Forcer UTF-8 pour les caractères accentués
  extra: {
    // Forcer l'encodage UTF-8 dans la connexion PostgreSQL
    options: '-c client_encoding=UTF8',
  },
};

export const AppDataSource = new DataSource(dataSourceOptions);
