import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { Repository } from 'typeorm';

import { AppModule } from '../app.module';
import { Staff } from '../staff/staff.entity';
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { MembershipRole } from '../staff/entities/membership-role.entity';
import { StaffMigrationService } from '../staff/services/staff-migration.service';

/**
 * Script CLI NestJS pour migration massive des Staff legacy
 * vers Identity + StaffMembership + MembershipRole.
 *
 * Utilisation :
 *   npm run migrate:staff-batch -- --limit=50
 *
 * Caractéristiques :
 * - Idempotent (rejouable sans doublons)
 * - Parcours par batches (limit configurable)
 * - Laisse active la migration on-the-fly (login)
 * - Génère un rapport d'audit de fin de migration
 * - Log les erreurs dans un fichier dédié
 */

const logger = new Logger('StaffMigrationBatchCLI');

type ArgMap = {
  limit: number;
  maxBatches?: number;
};

function parseArgs(argv: string[]): ArgMap {
  const args: ArgMap = {
    limit: 100,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg) continue;

    if (arg.startsWith('--limit=')) {
      const [, raw] = arg.split('=');
      const value = raw ? parseInt(raw, 10) : NaN;
      if (!isNaN(value) && value > 0) {
        args.limit = value;
      }
    } else if (arg === '--limit') {
      const next = argv[i + 1];
      if (next) {
        const value = parseInt(next, 10);
        if (!isNaN(value) && value > 0) {
          args.limit = value;
          i++;
        }
      }
    } else if (arg.startsWith('--max-batches=')) {
      const [, raw] = arg.split('=');
      const value = raw ? parseInt(raw, 10) : NaN;
      if (!isNaN(value) && value > 0) {
        args.maxBatches = value;
      }
    }
  }

  return args;
}

function appendErrorLog(line: string) {
  try {
    const logsDir = path.join(process.cwd(), 'logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    const filePath = path.join(logsDir, 'staff-migration-errors.log');
    fs.appendFileSync(filePath, line + '\n', { encoding: 'utf8' });
  } catch (err) {
    logger.error(
      `Impossible d'écrire dans le fichier d'erreurs de migration: ${
        (err as Error).message
      }`,
    );
  }
}

async function run() {
  const argv = process.argv.slice(2);
  const { limit, maxBatches } = parseArgs(argv);

  logger.log(
    `🚀 Lancement de la migration massive des Staff legacy (limit=${limit}, maxBatches=${maxBatches ?? '∞'})`,
  );

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'error', 'warn'],
  });

  try {
    const migrationService = app.get(StaffMigrationService);

    const staffRepo = app.get<Repository<Staff>>(getRepositoryToken(Staff));
    const mappingRepo = app.get<Repository<StaffIdentityMapping>>(
      getRepositoryToken(StaffIdentityMapping),
    );
    const identityRepo = app.get<Repository<Identity>>(
      getRepositoryToken(Identity),
    );
    const membershipRepo = app.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );
    const roleRepo = app.get<Repository<MembershipRole>>(
      getRepositoryToken(MembershipRole),
    );

    let totalMigrated = 0;
    let batchIndex = 0;

    // Boucle de batches jusqu'à épuisement des Staff non migrés
    while (true) {
      batchIndex++;
      if (maxBatches && batchIndex > maxBatches) {
        logger.log(
          `🟡 Arrêt après ${maxBatches} batches comme demandé (totalMigrated=${totalMigrated}).`,
        );
        break;
      }

      // Staff sans mapping ou mapping non entièrement migré
      const staffs = await staffRepo
        .createQueryBuilder('staff')
        .leftJoinAndSelect('staff.user', 'user')
        .leftJoin(
          StaffIdentityMapping,
          'm',
          'm.legacy_staff_id = staff.id',
        )
        .where('m.id IS NULL OR m.fully_migrated = false')
        .orderBy('staff.id', 'ASC')
        .take(limit)
        .getMany();

      if (!staffs.length) {
        logger.log(
          `✅ Aucun Staff legacy restant à migrer. Fin de la migration (totalMigrated=${totalMigrated}).`,
        );
        break;
      }

      logger.log(
        `📦 Batch #${batchIndex} - ${staffs.length} Staff à migrer (limit=${limit})`,
      );

      for (const staff of staffs) {
        try {
          await migrationService.migrateOneStaff(staff);
          totalMigrated++;
        } catch (error) {
          const err = error as Error;
          const message = `❌ Erreur migration staff id=${staff.id}, email=${staff.email}: ${err.message}`;
          logger.error(message);
          appendErrorLog(
            JSON.stringify(
              {
                staffId: staff.id,
                email: staff.email,
                error: err.message,
                stack: err.stack,
                timestamp: new Date().toISOString(),
              },
              null,
              2,
            ),
          );
        }
      }

      if (staffs.length < limit) {
        logger.log(
          `✅ Dernier batch traité (${staffs.length} Staff). Fin de la migration.`,
        );
        break;
      }
    }

    // Génération du rapport d'audit
    logger.log('🧾 Génération du rapport d’audit de migration...');

    const nonMigratedCount = await staffRepo
      .createQueryBuilder('staff')
      .leftJoin(
        StaffIdentityMapping,
        'm',
        'm.legacy_staff_id = staff.id',
      )
      .where('m.id IS NULL OR m.fully_migrated = false')
      .getCount();

    const duplicateNumeroOrdre = await identityRepo
      .createQueryBuilder('i')
      .select('i.numeroOrdre', 'numeroOrdre')
      .addSelect('COUNT(*)', 'count')
      .where('i.numeroOrdre IS NOT NULL AND i.numeroOrdre <> \'\'')
      .groupBy('i.numeroOrdre')
      .having('COUNT(*) > 1')
      .getRawMany();

    const membershipsWithoutActiveRole = await membershipRepo
      .createQueryBuilder('m')
      .leftJoin(
        MembershipRole,
        'r',
        'r.membership_id = m.id AND r.isRevoked = false',
      )
      .where('r.id IS NULL')
      .getCount();

    const totalMappings = await mappingRepo.count({
      where: { fullyMigrated: true },
    });

    const report = {
      generatedAt: new Date().toISOString(),
      totalMigrated,
      totalMappings,
      nonMigratedCount,
      duplicateNumeroOrdre,
      membershipsWithoutActiveRole,
    };

    const logsDir = path.join(process.cwd(), 'logs');
    if (!fs.existsSync(logsDir)) {
      fs.mkdirSync(logsDir, { recursive: true });
    }
    const reportPath = path.join(logsDir, 'staff-migration-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), {
      encoding: 'utf8',
    });

    logger.log('✅ Rapport de migration écrit dans: ' + reportPath);
    logger.log(
      `📊 Résumé: totalMigrated=${totalMigrated}, mappings= ${totalMappings}, nonMigrés=${nonMigratedCount}, membershipsSansRôleActif=${membershipsWithoutActiveRole}, doublonsNumeroOrdre=${duplicateNumeroOrdre.length}`,
    );
  } catch (error) {
    logger.error(
      `❌ Erreur critique pendant la migration massive: ${(error as Error).message}`,
      (error as Error).stack,
    );
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  logger.error(
    `❌ Erreur inattendue dans le script de migration Staff: ${err.message}`,
    err.stack,
  );
  process.exit(1);
});

