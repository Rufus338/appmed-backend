import { securityConfig } from './security.config';

type SecurityConfigShape = {
  jwt: {
    secret: string;
    refreshSecret: string;
  };
  database: {
    password: string;
  };
};

const getSecurityConfig = () =>
  (securityConfig as unknown as () => SecurityConfigShape)();

describe('security.config', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.NODE_ENV;
    delete process.env.JWT_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
    delete process.env.DATABASE_PASSWORD;
    delete process.env.DATABASE_URL;
    delete process.env.SMTP_PASS;
    delete process.env.ENCRYPTION_KEY;
    delete process.env.ENCRYPTION_SALT;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('accepts production config when DATABASE_URL embeds the password', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'a'.repeat(32);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
    process.env.SMTP_PASS = 'smtp-secret';
    process.env.ENCRYPTION_KEY = 'c'.repeat(32);
    process.env.ENCRYPTION_SALT = 'd'.repeat(32);
    process.env.DATABASE_URL =
      'postgresql://app_user:db_secret@ep-somewhere.neon.tech/neondb?sslmode=require';

    const config = getSecurityConfig();

    expect(config.database.password).toBe('db_secret');
  });

  it('prefers explicit DATABASE_PASSWORD over DATABASE_URL password', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'a'.repeat(32);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
    process.env.SMTP_PASS = 'smtp-secret';
    process.env.ENCRYPTION_KEY = 'c'.repeat(32);
    process.env.ENCRYPTION_SALT = 'd'.repeat(32);
    process.env.DATABASE_PASSWORD = 'explicit-secret';
    process.env.DATABASE_URL =
      'postgresql://app_user:url_secret@ep-somewhere.neon.tech/neondb?sslmode=require';

    const config = getSecurityConfig();

    expect(config.database.password).toBe('explicit-secret');
  });

  it('still rejects production config without any database credential', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'a'.repeat(32);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(32);
    process.env.SMTP_PASS = 'smtp-secret';
    process.env.ENCRYPTION_KEY = 'c'.repeat(32);
    process.env.ENCRYPTION_SALT = 'd'.repeat(32);

    expect(() => getSecurityConfig()).toThrow(
      'DATABASE_PASSWORD ou un DATABASE_URL avec mot de passe est requis en production',
    );
  });
});
