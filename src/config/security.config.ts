import { registerAs } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import * as crypto from 'crypto';

const getDatabasePasswordFromUrl = (
  value: string | undefined,
): string | null => {
  if (!value) {
    return null;
  }

  try {
    return new URL(value).password || null;
  } catch {
    return null;
  }
};

// ✅ CRITIQUE #1: Génération de secrets aléatoires en développement
const generateDevSecret = (): string => {
  return crypto.randomBytes(32).toString('hex');
};

export const securityConfig = registerAs('security', () => {
  // Vérification critique des secrets en production
  const nodeEnv = process.env.NODE_ENV || 'development';
  const databasePassword =
    process.env.DATABASE_PASSWORD ||
    getDatabasePasswordFromUrl(process.env.DATABASE_URL);

  if (nodeEnv === 'production') {
    const requiredSecrets = [
      'JWT_SECRET',
      'JWT_REFRESH_SECRET',
      'SMTP_PASS',
      'ENCRYPTION_KEY',
      'ENCRYPTION_SALT',
    ];

    const missingSecrets = requiredSecrets.filter(
      (secret) => !process.env[secret],
    );

    if (missingSecrets.length > 0) {
      throw new Error(
        `❌ CRITIQUE: Secrets manquants en production: ${missingSecrets.join(', ')}`,
      );
    }

    if (!databasePassword) {
      throw new Error(
        '❌ CRITIQUE: DATABASE_PASSWORD ou un DATABASE_URL avec mot de passe est requis en production',
      );
    }

    // ✅ Validation stricte de longueur minimale en production
    if (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32) {
      throw new Error(
        '❌ CRITIQUE: JWT_SECRET must be at least 32 characters in production',
      );
    }

    if (
      process.env.JWT_REFRESH_SECRET &&
      process.env.JWT_REFRESH_SECRET.length < 32
    ) {
      throw new Error(
        '❌ CRITIQUE: JWT_REFRESH_SECRET must be at least 32 characters in production',
      );
    }

    if (process.env.ENCRYPTION_KEY && process.env.ENCRYPTION_KEY.length < 32) {
      throw new Error(
        '❌ CRITIQUE: ENCRYPTION_KEY must be at least 32 characters in production',
      );
    }

    if (
      process.env.ENCRYPTION_SALT &&
      process.env.ENCRYPTION_SALT.length < 32
    ) {
      throw new Error(
        '❌ CRITIQUE: ENCRYPTION_SALT must be at least 32 characters in production',
      );
    }
  }

  return {
    jwt: {
      secret:
        process.env.JWT_SECRET ||
        (() => {
          if (nodeEnv === 'production') {
            throw new Error('JWT_SECRET is required in production');
          }
          const devSecret = generateDevSecret();
          Logger.warn(
            '⚠️ Using auto-generated JWT_SECRET in development. Change in production!',
          );
          return devSecret;
        })(),
      refreshSecret:
        process.env.JWT_REFRESH_SECRET ||
        (() => {
          if (nodeEnv === 'production') {
            throw new Error('JWT_REFRESH_SECRET is required in production');
          }
          const devSecret = generateDevSecret();
          Logger.warn(
            '⚠️ Using auto-generated JWT_REFRESH_SECRET in development. Change in production!',
          );
          return devSecret;
        })(),
      expiresIn: process.env.JWT_EXPIRATION || '3600s',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
    },
    bcrypt: {
      saltRounds: parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10),
    },
    database: {
      password:
        databasePassword ||
        (() => {
          if (nodeEnv === 'production') {
            throw new Error(
              'DATABASE_PASSWORD ou un DATABASE_URL avec mot de passe est requis en production',
            );
          }
          return 'dev-password-change-in-production';
        })(),
    },
    email: {
      password:
        process.env.SMTP_PASS ||
        (() => {
          if (nodeEnv === 'production') {
            throw new Error('SMTP_PASS is required in production');
          }
          return 'dev-email-password-change-in-production';
        })(),
    },
    rateLimit: {
      ttl: parseInt(process.env.THROTTLE_TTL || '900', 10),
      limit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
    },
    encryption: {
      provider: process.env.ENCRYPTION_PROVIDER || 'local-env',
      activeKeyVersion: process.env.ENCRYPTION_KEY_VERSION || 'local-v1',
      previousKeysJson: process.env.ENCRYPTION_PREVIOUS_KEYS_JSON || '{}',
      keyPresent: Boolean(process.env.ENCRYPTION_KEY),
      saltPresent: Boolean(process.env.ENCRYPTION_SALT),
    },
  };
});
