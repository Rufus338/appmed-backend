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
      connectionTimeoutMs: parseInteger(
        process.env.DATABASE_CONNECTION_TIMEOUT_MS,
        usesNeon ? 15000 : 5000,
      ),
      retryAttempts: parseInteger(process.env.DATABASE_RETRY_ATTEMPTS, 3),
      retryDelayMs: parseInteger(process.env.DATABASE_RETRY_DELAY_MS, 3000),
    };
  }

  if (dbUrl) {
    const usesNeon = parsedDbUrl?.hostname.includes('neon.tech') ?? false;
    const usesSsl = databaseUrlRequiresSsl || usesNeon;

    return {
      url: dbUrl,
      ssl: usesSsl,
      poolSize: parseInteger(process.env.DATABASE_POOL_SIZE, 10),
      connectionTimeoutMs: parseInteger(
        process.env.DATABASE_CONNECTION_TIMEOUT_MS,
        usesNeon ? 15000 : 5000,
      ),
      retryAttempts: parseInteger(process.env.DATABASE_RETRY_ATTEMPTS, 3),
      retryDelayMs: parseInteger(process.env.DATABASE_RETRY_DELAY_MS, 3000),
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
    connectionTimeoutMs: parseInteger(
      process.env.DATABASE_CONNECTION_TIMEOUT_MS,
      usesNeon ? 15000 : 5000,
    ),
    retryAttempts: parseInteger(process.env.DATABASE_RETRY_ATTEMPTS, 3),
    retryDelayMs: parseInteger(process.env.DATABASE_RETRY_DELAY_MS, 3000),
  };
});
