import databaseConfig from './database.config';

type DatabaseConfigShape = {
  url?: string;
  host?: string;
  port?: number;
  username?: string;
  password?: string;
  name?: string;
  ssl?: boolean;
  poolSize: number;
  connectionTimeoutMs: number;
  retryAttempts: number;
  retryDelayMs: number;
};

const getDatabaseConfig = () =>
  (databaseConfig as unknown as () => DatabaseConfigShape)();

describe('database.config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_HOST;
    delete process.env.DATABASE_PORT;
    delete process.env.DATABASE_USERNAME;
    delete process.env.DATABASE_PASSWORD;
    delete process.env.DATABASE_NAME;
    delete process.env.DATABASE_SSL;
    delete process.env.DATABASE_POOL_SIZE;
    delete process.env.DATABASE_CONNECTION_TIMEOUT_MS;
    delete process.env.DATABASE_RETRY_ATTEMPTS;
    delete process.env.DATABASE_RETRY_DELAY_MS;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('prioritizes explicit DATABASE_* values over DATABASE_URL', () => {
    process.env.DATABASE_HOST = 'localhost';
    process.env.DATABASE_PORT = '5433';
    process.env.DATABASE_USERNAME = 'postgres';
    process.env.DATABASE_PASSWORD = 'secret';
    process.env.DATABASE_NAME = 'mediqora_db';
    process.env.DATABASE_URL =
      'postgresql://remote:secret@ep-somewhere.neon.tech/neondb?sslmode=require';

    const config = getDatabaseConfig();

    expect(config.url).toBeUndefined();
    expect(config.host).toBe('localhost');
    expect(config.port).toBe(5433);
    expect(config.username).toBe('postgres');
    expect(config.password).toBe('secret');
    expect(config.name).toBe('mediqora_db');
    expect(config.ssl).toBe(false);
    expect(config.connectionTimeoutMs).toBe(5000);
    expect(config.retryAttempts).toBe(5);
    expect(config.retryDelayMs).toBe(5000);
  });

  it('falls back to DATABASE_URL when explicit DATABASE_* values are absent', () => {
    process.env.DATABASE_URL =
      'postgresql://remote:secret@ep-somewhere.neon.tech/neondb?sslmode=require';

    const config = getDatabaseConfig();

    expect(config.url).toBe(process.env.DATABASE_URL);
    expect(config.ssl).toBe(true);
    expect(config.connectionTimeoutMs).toBe(15000);
    expect(config.retryAttempts).toBe(5);
    expect(config.retryDelayMs).toBe(5000);
  });

  it('enables ssl automatically for remote neon DATABASE_HOST values', () => {
    process.env.DATABASE_HOST = 'ep-somewhere.neon.tech';
    process.env.DATABASE_USERNAME = 'postgres';
    process.env.DATABASE_NAME = 'mediqora_db';

    const config = getDatabaseConfig();

    expect(config.url).toBeUndefined();
    expect(config.host).toBe('ep-somewhere.neon.tech');
    expect(config.ssl).toBe(true);
    expect(config.connectionTimeoutMs).toBe(15000);
    expect(config.retryAttempts).toBe(5);
    expect(config.retryDelayMs).toBe(5000);
  });

  it('uses 30s connection timeout in production regardless of Neon', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_URL =
      'postgresql://remote:secret@ep-somewhere.neon.tech/neondb?sslmode=require';

    const config = getDatabaseConfig();

    expect(config.connectionTimeoutMs).toBe(30000);
    expect(config.retryAttempts).toBe(5);
  });

  it('respects explicit DATABASE_CONNECTION_TIMEOUT_MS override', () => {
    process.env.NODE_ENV = 'production';
    process.env.DATABASE_CONNECTION_TIMEOUT_MS = '45000';
    process.env.DATABASE_HOST = 'db.example.com';
    process.env.DATABASE_USERNAME = 'postgres';
    process.env.DATABASE_NAME = 'mediqora_db';

    const config = getDatabaseConfig();

    expect(config.connectionTimeoutMs).toBe(45000);
  });
});
