import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { AppModule } from '../app.module';
import { Staff } from '../staff/staff.entity';
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';
import { Identity } from '../auth/entities/identity.entity';
import { ProfessionalCredential } from '../auth/entities/professional-credential.entity';

/**
 * Script CLI pour analyser les conflits de numeroOrdre
 * entre Staff legacy et Identity.
 *
 * Utilisation :
 *   npm run audit:staff-numero-ordre
 *
 * But :
 * - Lister les Staff non migrés qui ont un numeroOrdre
 * - Afficher les Identity qui portent déjà ce numeroOrdre
 * - Aider à décider manuellement quoi faire pour les cas ambigus
 */

const logger = new Logger('StaffNumeroOrdreAuditCLI');

async function run() {
  logger.log('🔎 Analyse des conflits de numeroOrdre Staff / Identity...');

  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'error', 'warn'],
  });

  try {
    const staffRepo = app.get<Repository<Staff>>(getRepositoryToken(Staff));
    const mappingRepo = app.get<Repository<StaffIdentityMapping>>(
      getRepositoryToken(StaffIdentityMapping),
    );
    const identityRepo = app.get<Repository<Identity>>(
      getRepositoryToken(Identity),
    );
    const credentialRepo = app.get<Repository<ProfessionalCredential>>(
      getRepositoryToken(ProfessionalCredential),
    );

    // 1) Staff non migrés (pas de mapping ou fullyMigrated=false) avec numeroOrdre renseigné
    const nonMigratedWithNumeroOrdre = await staffRepo
      .createQueryBuilder('s')
      .leftJoin(
        StaffIdentityMapping,
        'm',
        'm.legacy_staff_id = s.id',
      )
      .where('(m.id IS NULL OR m.fully_migrated = false)')
      .andWhere('s."numeroOrdre" IS NOT NULL')
      .andWhere('s."numeroOrdre" <> \'\'')
      .orderBy('s."numeroOrdre"', 'ASC')
      .addOrderBy('s.id', 'ASC')
      .getMany();

    if (!nonMigratedWithNumeroOrdre.length) {
      logger.log(
        '✅ Aucun Staff non migré avec numeroOrdre détecté. Pas de conflit critique.',
      );
      return;
    }

    logger.log(
      `⚠️ ${nonMigratedWithNumeroOrdre.length} Staff non migrés ont un numeroOrdre. Détail ci‑dessous :`,
    );

    for (const s of nonMigratedWithNumeroOrdre) {
      const numeroOrdre = (s as any).numeroOrdre;

      // ✅ Chercher dans ProfessionalCredential au lieu de Identity
      const credentials = await credentialRepo.find({
        where: { numeroOrdre },
        relations: ['identity'],
      });

      const mapping = await mappingRepo.findOne({
        where: { legacyStaffId: s.id },
      });

      // Affichage structuré dans la console
      // (facile à lire / copier)
      // eslint-disable-next-line no-console
      console.log('----------------------------------------');
      // eslint-disable-next-line no-console
      console.log('STAFF NON MIGRÉ AVEC NUMERO_ORDRE');
      // eslint-disable-next-line no-console
      console.log({
        staffId: s.id,
        staffEmail: s.email,
        staffRole: s.role,
        staffNom: (s as any).nom,
        staffPrenom: (s as any).prenom,
        staffNumeroOrdre: numeroOrdre,
        hasMapping: !!mapping,
        fullyMigrated: mapping?.fullyMigrated ?? false,
      });

      if (!credentials.length) {
        // eslint-disable-next-line no-console
        console.log('➡ Aucun ProfessionalCredential trouvé avec ce numeroOrdre.');
      } else {
        // eslint-disable-next-line no-console
        console.log('➡ ProfessionalCredentials existants avec ce numeroOrdre :');
        for (const cred of credentials) {
          // eslint-disable-next-line no-console
          console.log({
            credentialId: cred.id,
            identityId: cred.identity?.id,
            identityEmail: cred.identity?.email,
            identityFullName: cred.identity?.fullName,
            credentialNumeroOrdre: cred.numeroOrdre,
            credentialType: cred.type,
            credentialCountry: cred.country,
          });
        }
      }
    }

    // 2) Optionnel : aperçu global des numeroOrdre dupliqués dans ProfessionalCredential
    const duplicates = await credentialRepo
      .createQueryBuilder('pc')
      .select('pc.numero_ordre', 'numeroOrdre')
      .addSelect('COUNT(*)', 'count')
      .where('pc.numero_ordre IS NOT NULL')
      .andWhere('pc.numero_ordre <> \'\'')
      .groupBy('pc.numero_ordre')
      .having('COUNT(*) > 1')
      .orderBy('count', 'DESC')
      .getRawMany();

    if (duplicates.length) {
      logger.warn(
        `⚠️ ${duplicates.length} numeroOrdre apparaissent plusieurs fois dans ProfessionalCredential (conflits globaux).`,
      );
      // eslint-disable-next-line no-console
      console.log('DUPLICATES_NUMERO_ORDRE_IN_PROFESSIONAL_CREDENTIAL = ', duplicates);
    } else {
      logger.log('✅ Aucun numeroOrdre dupliqué dans ProfessionalCredential.');
    }

    logger.log(
      '🔍 Analyse terminée. Utiliser ces informations pour corriger manuellement les cas ambigus (numéros d’ordre partagés).',
    );
  } catch (error) {
    logger.error(
      `❌ Erreur durant l’analyse des numeroOrdre: ${(error as Error).message}`,
      (error as Error).stack,
    );
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('❌ Erreur inattendue dans le script d’audit numeroOrdre:', err);
  process.exit(1);
});

