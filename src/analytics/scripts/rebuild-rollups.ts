/**
 * 📦 CLI d'exploitation des rollups analytiques (palier 2).
 *
 * Usage :
 *   ts-node src/analytics/scripts/rebuild-rollups.ts --all-time --refresh-mv
 *   ts-node src/analytics/scripts/rebuild-rollups.ts --from=2026-01-01 --to=2026-07-01
 *   ts-node src/analytics/scripts/rebuild-rollups.ts --tenantId=7 --from=2026-01-01 --to=2026-07-01
 *   ts-node src/analytics/scripts/rebuild-rollups.ts --all-time --refresh-mv
 *   ts-node src/analytics/scripts/rebuild-rollups.ts --status --tenantId=7
 *
 * Options :
 *   --all-time            Détecte automatiquement la première donnée (recommandé pour l'amorçage)
 *   --from=<YYYY-MM-DD>   Début de fenêtre (défaut : 90 jours avant --to)
 *   --to=<YYYY-MM-DD>     Fin de fenêtre EXCLUE (défaut : demain)
 *   --tenantId=<int>      Limiter à un hôpital (défaut : tous les hôpitaux actifs)
 *   --dimensions=ALL,DEPARTMENT   (défaut : les deux)
 *   --metrics=CONSULTATIONS,...   (défaut : toutes les métriques couvertes)
 *   --refresh-mv          Rafraîchir aussi les vues matérialisées (CONCURRENTLY)
 *   --status              Afficher l'état des rollups d'un tenant et sortir
 *
 * ⚠️ Idempotent et non destructif pour l'OLTP : seules les lignes de la fenêtre
 * visée dans `analytics.analytics_daily_metric` sont remplacées. Aucune table
 * opérationnelle n'est jamais modifiée.
 */
import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../../app.module';
import { AnalyticsRollupService } from '../services/analytics-rollup.service';
import { AnalyticsRollupDimensionType } from '../entities/analytics-daily-metric.entity';
import { AnalyticsMetric } from '../dto/analytics-query.dto';

function readArg(name: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length) : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(`--${name}`);
}

function parseDimensions(): AnalyticsRollupDimensionType[] {
  const raw = readArg('dimensions');
  if (!raw) {
    // Défaut aligné sur le cron nocturne : ALL et DEPARTMENT, sinon les
    // utilisateurs scopés par service n'auraient jamais de rollup exploitable.
    return [
      AnalyticsRollupDimensionType.ALL,
      AnalyticsRollupDimensionType.DEPARTMENT,
    ];
  }
  const values = raw
    .split(',')
    .map((value) => value.trim().toUpperCase())
    .filter((value) =>
      Object.values(AnalyticsRollupDimensionType).includes(
        value as AnalyticsRollupDimensionType,
      ),
    );
  return values.length > 0
    ? (values as AnalyticsRollupDimensionType[])
    : [
        AnalyticsRollupDimensionType.ALL,
        AnalyticsRollupDimensionType.DEPARTMENT,
      ];
}

function parseMetrics(): AnalyticsMetric[] | undefined {
  const raw = readArg('metrics');
  if (!raw) {
    return undefined;
  }
  const values = raw
    .split(',')
    .map((value) => value.trim().toUpperCase())
    .filter((value) =>
      Object.values(AnalyticsMetric).includes(value as AnalyticsMetric),
    );
  return values.length > 0 ? (values as AnalyticsMetric[]) : undefined;
}

function defaultTo(): Date {
  const to = new Date();
  to.setUTCHours(0, 0, 0, 0);
  to.setUTCDate(to.getUTCDate() + 1);
  return to;
}

function defaultFrom(to: Date): Date {
  const from = new Date(to.getTime());
  from.setUTCDate(from.getUTCDate() - 90);
  return from;
}

async function main(): Promise<void> {
  const logger = new Logger('RebuildRollupsCli');
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });

  try {
    const service = app.get(AnalyticsRollupService);
    const tenantId = readArg('tenantId') ? Number(readArg('tenantId')) : undefined;

    if (hasFlag('status')) {
      if (!tenantId) {
        logger.error('--status exige --tenantId=<int>');
        process.exitCode = 1;
        return;
      }
      const status = await service.getStatus({
        tenantId,
        allowedDepartmentIds: null,
      });
      logger.log(`État des rollups : ${JSON.stringify(status, null, 2)}`);
      return;
    }

    if (!service.isEnabled()) {
      logger.warn(
        'ANALYTICS_ROLLUPS_ENABLED est désactivé : le rebuild va écrire des rollups ' +
          'qui ne seront pas lus par le moteur. Activez FEATURE_ANALYTICS_ROLLUPS_ENABLED=true.',
      );
    }

    const to = readArg('to') ? new Date(readArg('to') as string) : defaultTo();

    let from: Date;
    if (hasFlag('all-time')) {
      const earliest = await service.getEarliestEncounterDate(tenantId);
      if (!earliest) {
        logger.error(
          "Aucune rencontre trouvée dans analytics.v_encounter : rien à agréger (vérifiez que les vues sont créées et que des données existent).",
        );
        process.exitCode = 1;
        return;
      }
      // Marge d'un jour pour ne rien perdre au bord de fenêtre.
      from = new Date(earliest.getTime() - 24 * 3600 * 1000);
      logger.log(`Première donnée détectée : ${earliest.toISOString()}`);
    } else {
      from = readArg('from') ? new Date(readArg('from') as string) : defaultFrom(to);
    }

    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
      logger.error('Dates invalides : utilisez --from=YYYY-MM-DD et --to=YYYY-MM-DD');
      process.exitCode = 1;
      return;
    }

    logger.log(
      `Rebuild des rollups de ${from.toISOString()} à ${to.toISOString()} ` +
        `(${tenantId ? `hôpital ${tenantId}` : 'tous les hôpitaux'})`,
    );

    const result = await service.rebuild({
      tenantId,
      from: from.toISOString(),
      to: to.toISOString(),
      dimensionTypes: parseDimensions(),
      metrics: parseMetrics(),
    });

    logger.log(`Rollups écrits : ${JSON.stringify(result)}`);

    if (tenantId) {
      const rows = await service.countRollupRows(tenantId);
      logger.log(`Contrôle : ${rows} ligne(s) de rollup pour l'hôpital ${tenantId}.`);
    }

    if (hasFlag('refresh-mv')) {
      const refresh = await service.refreshMaterializedViews(true);
      logger.log(
        `Vues matérialisées rafraîchies : ${refresh.refreshed.join(', ') || 'aucune'}`,
      );
    }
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
