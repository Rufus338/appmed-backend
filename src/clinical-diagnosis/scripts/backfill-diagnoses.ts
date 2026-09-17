/**
 * 🔁 CLI de backfill des diagnostics historiques.
 *
 * Usage :
 *   ts-node src/clinical-diagnosis/scripts/backfill-diagnoses.ts \
 *     --source=CONSULTATION --batch=500 --dry-run
 *
 * Options :
 *   --source=<HOSPITALIZATION_FOLLOWUP|CONSULTATION|EXAMEN|DOSSIER_MEDICAL|ACTE_CHIRURGICAL|HOSPITALIZATION_ADMISSION_REASON>
 *   --tenantId=<int>   (optionnel : limite à un hôpital)
 *   --batch=<int>      (défaut 500)
 *   --dry-run          (défaut : true)
 *   --apply            (écriture réelle)
 *   --rollback=<runId> (supprime les lignes issues d'un lot)
 *
 * ⚠️ Non destructif : aucune table source n'est modifiée. Le rollback ne
 * supprime que les lignes `sourceType = 'BACKFILL'` du lot indiqué.
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../../app.module';
import {
  ClinicalDiagnosisBackfillService,
  BackfillSource,
} from '../clinical-diagnosis-backfill.service';

function readArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

async function main(): Promise<void> {
  const logger = new Logger('BackfillDiagnosesCli');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const service = app.get(ClinicalDiagnosisBackfillService);

    const rollbackRunId = readArg('rollback');
    if (rollbackRunId) {
      const result = await service.rollback(rollbackRunId);
      logger.log(`Rollback ${rollbackRunId} : ${result.deleted} lignes supprimées.`);
      return;
    }

    const source = (readArg('source') ?? 'CONSULTATION') as BackfillSource;
    const tenantId = readArg('tenantId') ? Number(readArg('tenantId')) : undefined;
    const batchSize = readArg('batch') ? Number(readArg('batch')) : 500;
    const dryRun = !hasFlag('apply');

    const report = await service.run({ source, tenantId, batchSize, dryRun });
    logger.log(`Rapport de backfill : ${JSON.stringify(report)}`);
  } finally {
    await app.close();
  }
}

main()
  .then(() => {
    // Les crons et le pool de connexions gardent la boucle active : on sort explicitement.
    process.exit(process.exitCode ?? 0);
  })
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exit(1);
  });
