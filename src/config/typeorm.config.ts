// ✅ Correction finale - typeorm.config.ts dynamique et sécurisé

import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Consultation } from '../consultation/consultation.entity';

export const typeOrmConfig = (
  configService: ConfigService,
): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: configService.get<string>('DATABASE_HOST') ?? 'localhost',
  port: parseInt(configService.get<string>('DATABASE_PORT') ?? '5432', 10),
  username: configService.get<string>('DATABASE_USERNAME') ?? 'postgres',
  password: configService.get<string>('DATABASE_PASSWORD') ?? '',
  // prefer mediqora_db as default; check multiple possible config keys for compatibility
  database:
    configService.get<string>('DATABASE_NAME') ??
    configService.get<string>('database.name') ??
    'mediqora_db',
  entities: [User, Patient, Consultation],
  synchronize: false,
});
