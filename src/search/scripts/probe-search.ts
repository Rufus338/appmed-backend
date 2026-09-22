/**
 * Sonde de validation du moteur de recherche contre la base réelle (lecture seule).
 * Vérifie aussi que le déchiffrement PHI fonctionne sur le chemin standard
 * (repository TypeORM + subscriber) — indispensable pour distinguer un bug de
 * code d'une incompatibilité de clé de chiffrement.
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';

import { AppModule } from '../../app.module';
import { MedicalSearchService } from '../services/medical-search.service';
import { SearchContext } from '../dto/medical-search.dto';


async function main(): Promise<void> {
  const logger = new Logger('SearchProbe');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const service = app.get(MedicalSearchService);
    const tenant = Number(process.env.SEARCH_PROBE_TENANT ?? 1);
    const scope = {
      tenantId: tenant,
      allowedDepartmentIds: null as number[] | null,
    };

    const facets = await service.facets(scope);
    logger.log(
      `FACETS: ${facets.contexts.length} contextes, ${facets.departments.length} service(s)`,
    );

    const contexts: SearchContext[] = [
      SearchContext.CONSULTATION,
      SearchContext.HOSPITALIZATION,
      SearchContext.HOSPITALIZATION_FOLLOWUP,
      SearchContext.EXAM,
      SearchContext.PRESCRIPTION,
    ];

    for (const context of contexts) {
      const summary = await service.search(scope, { context, topLimit: 5 });
      logger.log(
        `[${context}] enregistrements=${summary.totals.consultations} patients=${summary.totals.patients}`,
      );
      logger.log(`  genders=${JSON.stringify(summary.demographics.genders)}`);
      logger.log(`  topDiagnoses=${JSON.stringify(summary.topDiagnoses.slice(0, 3))}`);
      logger.log(`  topComplaints=${JSON.stringify(summary.topComplaints.slice(0, 3))}`);
      logger.log(`  topManagement=${JSON.stringify(summary.topManagement.slice(0, 3))}`);
      logger.log(`  topMedications=${JSON.stringify(summary.topMedications.slice(0, 3))}`);
    }

    // Recherche insensible aux accents : « fievre » doit trouver « Fièvre ».
    const accentTest = await service.search(scope, {
      context: SearchContext.CONSULTATION,
      text: 'fievre',
      topLimit: 5,
    });
    const accentTestAccented = await service.search(scope, {
      context: SearchContext.CONSULTATION,
      text: 'fièvre',
      topLimit: 5,
    });
    logger.log(
      `ACCENTS: sans accent=${accentTest.totals.consultations} avec accent=${accentTestAccented.totals.consultations} (doivent être égaux)`,
    );

    const patients = await service.listPatients(scope, { limit: 3 });
    logger.log(
      `PATIENTS: total=${patients.total} echantillon=${JSON.stringify(patients.patients)} nomsPresents=${JSON.stringify(patients).includes('firstName')}`,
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
