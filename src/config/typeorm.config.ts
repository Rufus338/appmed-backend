// ✅ Correction finale - typeorm.config.ts dynamique et sécurisé

import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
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
      ssl: {
        rejectUnauthorized: false, // ✅ INDISPENSABLE pour Neon/Railway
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
  };
};
