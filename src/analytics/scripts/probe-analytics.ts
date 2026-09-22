/**
 * Validation du SQL analytique contre la base réelle (lecture seule).
 * Les tests unitaires simulent `dataSource.query` : ils ne peuvent pas détecter
 * une erreur de syntaxe SQL. Cette sonde exécute réellement les requêtes.
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../../app.module';
import { AnalyticsQueryService } from '../services/analytics-query.service';
import {
  AnalyticsDimension,
  AnalyticsGranularity,
  AnalyticsMetric,
} from '../dto/analytics-query.dto';

async function main(): Promise<void> {
  const logger = new Logger('AnalyticsProbe');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const service = app.get(AnalyticsQueryService);
    const scope = { tenantId: 1, allowedDepartmentIds: null };

    for (const dimension of [
      AnalyticsDimension.DEPARTMENT,
      AnalyticsDimension.EXAM_NATURE,
      AnalyticsDimension.DCI,
      AnalyticsDimension.GENDER,
      AnalyticsDimension.AGE_BAND,
    ]) {
      try {
        const result = await service.getDistribution(scope, { dimension });
        logger.log(
          `[distribution ${dimension}] total=${result.total} lignes=${result.rows.length} ` +
            `premier=${JSON.stringify(result.rows[0] ?? null)}`,
        );
      } catch (error) {
        logger.error(
          `[distribution ${dimension}] ECHEC: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }

    try {
      const kpi = await service.getKpi(scope, {
        metric: AnalyticsMetric.CONSULTATIONS,
      });
      logger.log(`[kpi] ${JSON.stringify(kpi.metrics)}`);
    } catch (error) {
      logger.error(`[kpi] ECHEC: ${error instanceof Error ? error.message : String(error)}`);
    }

    try {
      const crosstab = await service.getCrosstab(scope, {
        dimension: AnalyticsDimension.DIAGNOSIS,
        dimensionB: AnalyticsDimension.AGE_BAND,
      });
      logger.log(
        `[crosstab] lignes=${crosstab.rows.length} colonnes=${crosstab.columns.length} cellules=${crosstab.cells.length}`,
      );
    } catch (error) {
      logger.error(`[crosstab] ECHEC: ${error instanceof Error ? error.message : String(error)}`);
    }

    try {
      const lab = await service.getLabTurnaround(scope, {});
      logger.log(`[lab] lignes=${lab.rows.length} premier=${JSON.stringify(lab.rows[0] ?? null)}`);
    } catch (error) {
      logger.error(`[lab] ECHEC: ${error instanceof Error ? error.message : String(error)}`);
    }

    try {
      const pharmacy = await service.getPharmacyTop(scope, {});
      logger.log(
        `[pharmacie] dci=${JSON.stringify(pharmacy.dci.slice(0, 2))} medicaments=${JSON.stringify(pharmacy.medicaments.slice(0, 2))}`,
      );
    } catch (error) {
      logger.error(`[pharmacie] ECHEC: ${error instanceof Error ? error.message : String(error)}`);
    }

    try {
      const series = await service.getTimeseries(scope, {
        metric: AnalyticsMetric.CONSULTATIONS,
        granularity: AnalyticsGranularity.MONTH,
      });
      logger.log(`[timeseries] points=${series.points.length}`);
    } catch (error) {
      logger.error(`[timeseries] ECHEC: ${error instanceof Error ? error.message : String(error)}`);
    }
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
