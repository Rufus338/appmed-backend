import { registerAs } from '@nestjs/config';

const parseInteger = (value: string | undefined, fallback: number) => {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isNaN(parsed) ? fallback : parsed;
};

const parseDatabaseUrl = (value: string | undefined) => {
  if (!value) {
    return null;
  }

  try {
    return new URL(value);
  } catch {
    return null;
  }
};

export default registerAs('database', () => {
  const dbUrl = process.env.DATABASE_URL;
  const parsedDbUrl = parseDatabaseUrl(dbUrl);
  const databaseUrlSslMode = parsedDbUrl?.searchParams.get('sslmode');
  const databaseUrlRequiresSsl =
    databaseUrlSslMode === 'require' || databaseUrlSslMode === 'prefer' || databaseUrlSslMode === 'no-verify';
  const hasExplicitDatabaseConfig =
    !!process.env.DATABASE_HOST ||
    !!process.env.DATABASE_USERNAME ||
    !!process.env.DATABASE_NAME;

  // Cloud Run / production : timeout plus long pour les cold starts et les handshakes SSL.
  // En non-production, un timeout plus court suffit sauf pour Neon (serverless cold start).
  const isProduction = process.env.NODE_ENV === 'production';

  const computeConnectionTimeout = (usesNeon: boolean) => {
    const isProd =
      process.env.NODE_ENV === 'production' ||
      Boolean(process.env.K_SERVICE || process.env.K_REVISION);
    const envOverride = process.env.DATABASE_CONNECTION_TIMEOUT_MS;
    // ⚠️ CRITIQUE Cloud Run : en production on impose UN MINIMUM de 60s,
    // même si DATABASE_CONNECTION_TIMEOUT_MS est défini à une valeur plus
    // courte (ex: 15000). Un cold start Neon + handshake TLS + CPU throttling
    // au démarrage dépasse souvent 15s → TypeORM timeout → mode dégradé → 503.
    if (isProd) {
      const override = envOverride ? parseInteger(envOverride, 60000) : 60000;
      return Math.max(override, 60000);
    }
    if (envOverride) {
      return parseInteger(envOverride, 5000);
    }
    // For Cloud Run, give it a longer timeout to survive cold starts and network routing
    return usesNeon ? 60000 : 5000;
  };

  if (hasExplicitDatabaseConfig) {
    const host = process.env.DATABASE_HOST || 'localhost';
    const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(host);
    const usesNeon = host.includes('neon.tech');
    const usesSsl =
      process.env.DATABASE_SSL === 'true' ||
      (!isLocalHost && (databaseUrlRequiresSsl || usesNeon));

    return {
      host,
      port: parseInteger(process.env.DATABASE_PORT, 5432),
      username: process.env.DATABASE_USERNAME || 'postgres',
      password: process.env.DATABASE_PASSWORD || 'password',
      name: process.env.DATABASE_NAME || 'mediqora_db',
      poolSize: parseInteger(process.env.DATABASE_POOL_SIZE, 10),
      ssl: usesSsl,
      connectionTimeoutMs: computeConnectionTimeout(usesNeon),
      retryAttempts: parseInteger(process.env.DATABASE_RETRY_ATTEMPTS, 5),
      retryDelayMs: parseInteger(process.env.DATABASE_RETRY_DELAY_MS, 5000),
    };
  }

  if (dbUrl) {
    const usesNeon = parsedDbUrl?.hostname.includes('neon.tech') ?? false;
    const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(parsedDbUrl?.hostname || '');
    // Toujours utiliser SSL pour les BDD distantes (Supabase, Neon, Cloud SQL, etc.)
    const usesSsl = !isLocalHost;

    return {
      url: dbUrl,
      ssl: usesSsl,
      poolSize: parseInteger(process.env.DATABASE_POOL_SIZE, 10),
      connectionTimeoutMs: computeConnectionTimeout(usesNeon),
      retryAttempts: parseInteger(process.env.DATABASE_RETRY_ATTEMPTS, 5),
      retryDelayMs: parseInteger(process.env.DATABASE_RETRY_DELAY_MS, 5000),
    };
  }

  const host = process.env.DATABASE_HOST || 'localhost';
  const usesNeon = host.includes('neon.tech');
  const usesSsl = process.env.DATABASE_SSL === 'true' || usesNeon;

  return {
    host,
    port: parseInteger(process.env.DATABASE_PORT, 5432),
    username: process.env.DATABASE_USERNAME || 'postgres',
    password: process.env.DATABASE_PASSWORD || 'password',
    name: process.env.DATABASE_NAME || 'mediqora_db',
    poolSize: parseInteger(process.env.DATABASE_POOL_SIZE, 10),
    ssl: usesSsl,
    connectionTimeoutMs: computeConnectionTimeout(usesNeon),
    retryAttempts: parseInteger(process.env.DATABASE_RETRY_ATTEMPTS, 5),
    retryDelayMs: parseInteger(process.env.DATABASE_RETRY_DELAY_MS, 5000),
  };
});
