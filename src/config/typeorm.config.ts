// ✅ Correction finale - typeorm.config.ts dynamique et sécurisé

import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { buildPostgresSslOptions } from './ssl';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';

export const typeOrmConfig = (
  configService: ConfigService,
): TypeOrmModuleOptions => {
  const dbUrl = configService.get<string>('DATABASE_URL');

  // Si on a l'URL, on l'utilise directement (Propriété de Railway/Neon)
  if (dbUrl) {
    return {
      type: 'postgres',
      url: dbUrl,
      autoLoadEntities: true, // ✅ CRITIQUE: Charge auto EmailToken, User, etc.
      synchronize: false,
      ssl: buildPostgresSslOptions(
        configService.get<string>('DATABASE_SSL_REJECT_UNAUTHORIZED'),
      ),
      // ✅ Fail-fast : 3 tentatives × 5s = 15s max au lieu de 150s
      retryAttempts: 3,
      retryDelay: 3000,
      extra: {
        connectionTimeoutMillis: 15000,
        idleTimeoutMillis: 30000,
      },
    };
  }

  // Fallback (Dev local)
  return {
    type: 'postgres',
    host: configService.get<string>('DATABASE_HOST') ?? 'localhost',
    port: parseInt(configService.get<string>('DATABASE_PORT') ?? '5432', 10),
    username: configService.get<string>('DATABASE_USERNAME') ?? 'postgres',
    password: configService.get<string>('DATABASE_PASSWORD') ?? '',
    database: configService.get<string>('DATABASE_NAME') ?? 'mediqora_db',
    autoLoadEntities: true,
    synchronize: false,
    retryAttempts: 3,
    retryDelay: 3000,
    extra: {
      connectionTimeoutMillis: 5000,
    },
  };
};
