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
    ssl: shouldUseSsl
      ? {
          rejectUnauthorized:
            process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
        }
      : false,
  };
} else if (parsedDatabaseUrl) {
  // Fallback: Parser l'URL de connexion Neon si aucune variable locale
  console.log('☁️ Utilisation de DATABASE_URL (Neon)');
  dbConfig = {
    url: databaseUrl,
    ssl: databaseUrlRequiresSsl
      ? {
          rejectUnauthorized:
            process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false',
        }
      : false,
  } as any;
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
  migrationsTransactionMode: 'each',
  entities: [path.join(__dirname, '/**/*.entity.{js,ts}')],
  migrations: [path.join(__dirname, '/migrations/*.{js,ts}')],
  // 🧪 Instrumentation benchmark (défaut INCHANGÉ = ['error']).
  // DB_LOGGING=query,error permet de compter/profiler les requêtes SQL.
  logging: (process.env.DB_LOGGING
    ? (process.env.DB_LOGGING.split(',')
        .map((s) => s.trim())
        .filter(Boolean) as any)
    : ['error']),
  useUTC: true,
  uuidExtension: 'uuid-ossp',
  extra: {
    // options: '-c client_encoding=UTF8 -c statement_timeout=30000',
    max: 5, // Reduce pool size to avoid resource issues
    min: 1,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 60000,
    // application_name: 'mediqora-app',
  },
};

const AppDataSource = new DataSource(dataSourceOptions);

export default AppDataSource;
