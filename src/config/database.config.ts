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
    databaseUrlSslMode === 'require' || databaseUrlSslMode === 'prefer';
  const hasExplicitDatabaseConfig =
    !!process.env.DATABASE_HOST ||
    !!process.env.DATABASE_USERNAME ||
    !!process.env.DATABASE_NAME;

  // Cloud Run / production : timeout plus long pour les cold starts et les handshakes SSL.
  // En non-production, un timeout plus court suffit sauf pour Neon (serverless cold start).
  const isProduction = process.env.NODE_ENV === 'production';

  const computeConnectionTimeout = (usesNeon: boolean) => {
    const envOverride = process.env.DATABASE_CONNECTION_TIMEOUT_MS;
    if (envOverride) {
      return parseInteger(envOverride, 5000);
    }
    if (isProduction) {
      // Neon pooler cold starts can take 30-45s during NestJS module init.
      // 60s gives enough headroom while still failing fast enough for crash-loop detection.
      return 60000;
    }
    return usesNeon ? 15000 : 5000;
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
    const usesSsl = databaseUrlRequiresSsl || usesNeon;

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
