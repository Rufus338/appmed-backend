/**
 * Sonde de validation du moteur de recherche contre la base réelle (lecture seule).
 * Vérifie aussi que le déchiffrement PHI fonctionne sur le chemin standard
 * (repository TypeORM + subscriber) — indispensable pour distinguer un bug de
 * code d'une incompatibilité de clé de chiffrement.
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AppModule } from '../../app.module';
import { MedicalSearchService } from '../services/medical-search.service';
import { Consultation } from '../../consultation/consultation.entity';

async function main(): Promise<void> {
  const logger = new Logger('SearchProbe');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const dataSource = app.get(DataSource);
    const tenant = 1;

    // 1) Le déchiffrement standard fonctionne-t-il ? (chemin TypeORM + subscriber)
    const repo = dataSource.getRepository(Consultation);
    const sample = await repo.findOne({
      where: { userId: tenant },
      order: { createdAt: 'DESC' },
    });
    if (!sample) {
      logger.warn('Aucune consultation pour ce tenant.');
    } else {
      const motif = sample.motifEtPlaintes ?? '';
      logger.log(
        `REPOSITORY: consultation #${sample.id} — motif=${JSON.stringify(
          String(motif).slice(0, 60),
        )} dechiffre=${!String(motif).startsWith('mediqora:enc')}`,
      );
    }

    const service = app.get(MedicalSearchService);
    const scope = { tenantId: tenant, allowedDepartmentIds: null };

    const facets = await service.facets(scope);
    logger.log(
      `FACETS: ${facets.departments.length} service(s) — ${JSON.stringify(
        facets.departments.slice(0, 5),
      )}`,
    );

    const broad = await service.search(scope, { topLimit: 8 });
    logger.log(
      `SANS FILTRE: consultations=${broad.totals.consultations} patients=${broad.totals.patients} textBreakdown=${broad.textBreakdown.performed} encryptedRx=${broad.encryptedPrescriptionsInScope} decryptionFailures=${broad.decryptionFailures}`,
    );
    logger.log(`  NOTES=${JSON.stringify(broad.notes)}`);
    const suspect =
      broad.topDiagnoses.find((row) => (row.label ?? '').includes('??')) ??
      broad.topManagement.find((row) => (row.label ?? '').includes('??'));
    if (suspect?.label) {
      logger.log(
        `  CODEPOINTS(label suspect)=${Array.from(suspect.label)
          .slice(0, 40)
          .map((char) => char.codePointAt(0))
          .join(',')}`,
      );
    }
    logger.log(`  genders=${JSON.stringify(broad.demographics.genders)}`);
    logger.log(`  ageBands=${JSON.stringify(broad.demographics.ageBands)}`);
    logger.log(`  topMedications=${JSON.stringify(broad.topMedications.slice(0, 5))}`);
    logger.log(`  topDiagnoses=${JSON.stringify(broad.topDiagnoses.slice(0, 5))}`);
    logger.log(`  topManagement=${JSON.stringify(broad.topManagement.slice(0, 5))}`);

    const patients = await service.listPatients(scope, { limit: 5 });
    logger.log(
      `PATIENTS: total=${patients.total} echantillon=${JSON.stringify(
        patients.patients.slice(0, 3),
      )} nomsPresents=${JSON.stringify(patients).includes('firstName')}`,
    );
  } finally {
    await app.close();
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  });
