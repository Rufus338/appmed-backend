import { DataSource, DataSourceOptions } from 'typeorm';
import { config } from 'dotenv';
import path from 'path';

// Load environment variables
config();

const databaseUrl = process.env.DATABASE_URL;
let parsedDatabaseUrl: URL | null = null;

if (databaseUrl) {
  try {
    parsedDatabaseUrl = new URL(databaseUrl);
  } catch {
    throw new Error('❌ DATABASE_URL invalide');
  }
}

const databaseUrlSslMode = parsedDatabaseUrl?.searchParams.get('sslmode');
const databaseUrlRequiresSsl =
  databaseUrlSslMode === 'require' || databaseUrlSslMode === 'prefer';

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
const hasLocalConfig =
  process.env.DATABASE_HOST ||
  process.env.DATABASE_USERNAME ||
  process.env.DATABASE_NAME;

if (hasLocalConfig) {
  const host = process.env.DATABASE_HOST || 'localhost';
  const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(host);
  console.log(
    isLocalHost
      ? '🔧 Utilisation de la base PostgreSQL locale'
      : `☁️ Utilisation des variables DATABASE_* (host distant: ${host})`,
  );

  const shouldUseSsl =
    process.env.DATABASE_SSL === 'true' ||
    (!isLocalHost && (databaseUrlRequiresSsl || host.includes('neon.tech')));

  dbConfig = {
    host,
    port: parseInt(process.env.DATABASE_PORT || '5432', 10),
    username: process.env.DATABASE_USERNAME || 'postgres',
    password: process.env.DATABASE_PASSWORD || '',
    database: process.env.DATABASE_NAME || 'mediqora_db',
    // SSL auto-détecté pour Neon / DATABASE_URL avec sslmode=require|prefer
    ssl: shouldUseSsl ? { rejectUnauthorized: false } : false,
  };
} else if (parsedDatabaseUrl) {
  // Fallback: Parser l'URL de connexion Neon si aucune variable locale
  console.log('☁️ Utilisation de DATABASE_URL (Neon)');
  dbConfig = {
    host: parsedDatabaseUrl.hostname,
    port: parseInt(parsedDatabaseUrl.port || '5432', 10),
    username: parsedDatabaseUrl.username,
    password: parsedDatabaseUrl.password,
    database: parsedDatabaseUrl.pathname.slice(1),
    ssl: databaseUrlRequiresSsl ? { rejectUnauthorized: false } : false,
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
  // Requis pour les migrations qui utilisent CREATE INDEX CONCURRENTLY
  migrationsTransactionMode: 'each',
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
