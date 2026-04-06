import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Identity } from '../auth/entities/identity.entity';
import { User } from '../user/user.entity';
import { Examen } from '../examens/examens.entity';
import { CloudflareR2Module } from '../cloudflare-r2/cloudflare-r2.module';
import { FileMigrationService } from './file-migration.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Identity, User, Examen]),
    CloudflareR2Module,
  ],
  providers: [FileMigrationService],
  exports: [FileMigrationService],
})
export class MigrationScriptsModule {}