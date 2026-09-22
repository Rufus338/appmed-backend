import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createHash } from 'crypto';
import { AnalyticsScope } from './analytics-query.service';
import { AnalyticsRollupDimensionType } from '../entities/analytics-daily-metric.entity';
import { FeatureFlagService } from '../../common/services/feature-flag.service';
import { AnalyticsMetric } from '../dto/analytics-query.dto';

interface RollupMetricPlan {
  metricCode: AnalyticsMetric;
  from: string;
  alias: string;
  dateColumn: string;
  valueExpression: string;
  sampleExpression: string;
  extraFilter: string;
}

/**
 * 📦 Rollups journaliers (palier 2) — **opt-in** via `ANALYTICS_ROLLUPS_ENABLED`.
 *
 * Idempotence : un rebuild d'une fenêtre commence par supprimer les lignes de
 * la fenêtre concernée pour les métriques visées, puis réinsère. Le contrat de
 * résultat est identique au calcul direct sur les vues ; le moteur ne bascule
 * sur les rollups que si des lignes existent réellement pour la période.
 *
 * Isolation : chaque requête écrit et lit `tenant_id`, jamais fourni par le client.
 */
@Injectable()
export class AnalyticsRollupService {
  private readonly logger = new Logger(AnalyticsRollupService.name);

  private static readonly METRIC_PLANS: RollupMetricPlan[] = [
    {
      metricCode: AnalyticsMetric.CONSULTATIONS,
      from: 'analytics.v_encounter',
      alias: 'e',
      dateColumn: 'e.occurred_at',
      valueExpression: 'COUNT(*)::numeric',
      sampleExpression: '0::bigint',
      extraFilter: " AND e.encounter_type = 'CONSULTATION'",
    },
    {
      metricCode: AnalyticsMetric.HOSPITALIZATIONS,
      from: 'analytics.v_encounter',
      alias: 'e',
      dateColumn: 'e.occurred_at',
      valueExpression: 'COUNT(*)::numeric',
      sampleExpression: '0::bigint',
      extraFilter: " AND e.encounter_type = 'HOSPITALIZATION'",
    },
    {
      metricCode: AnalyticsMetric.PATIENTS,
      from: 'analytics.v_encounter',
      alias: 'e',
      dateColumn: 'e.occurred_at',
      valueExpression: 'COUNT(DISTINCT e.patient_id)::numeric',
      sampleExpression: '0::bigint',
      extraFilter: '',
    },
    {
      metricCode: AnalyticsMetric.AVG_LOS,
      from: 'analytics.v_encounter',
      alias: 'e',
      dateColumn: 'e.occurred_at',
      valueExpression: 'COALESCE(SUM(e.los_days), 0)::numeric',
      sampleExpression: 'COUNT(e.los_days)::bigint',
      extraFilter: " AND e.encounter_type = 'HOSPITALIZATION'",
    },
    {
      metricCode: AnalyticsMetric.EXAMS,
      from: 'analytics.v_exam',
      alias: 'x',
      dateColumn: 'x.prescribed_at',
      valueExpression: 'COUNT(*)::numeric',
      sampleExpression: '0::bigint',
      extraFilter: '',
    },
    {
      metricCode: AnalyticsMetric.PRESCRIPTIONS,
      from: 'analytics.v_prescription_line',
      alias: 'r',
      dateColumn: 'r.prescribed_at',
      valueExpression: 'COUNT(*)::numeric',
      sampleExpression: '0::bigint',
      extraFilter: '',
    },
    {
      metricCode: AnalyticsMetric.DISPENSATIONS,
      from: 'analytics.v_prescription_line',
      alias: 'r',
      dateColumn: 'r.prescribed_at',
      valueExpression: 'COUNT(*)::numeric',
      sampleExpression: '0::bigint',
      extraFilter: ' AND r.quantite_delivree > 0',
    },
  ];

  constructor(
    private readonly dataSource: DataSource,
    private readonly featureFlags?: FeatureFlagService,
  ) {}

  /** Les rollups ne sont jamais utilisés implicitement : opt-in explicite. */
  isEnabled(): boolean {
    return this.featureFlags?.isEnabled('ANALYTICS_ROLLUPS_ENABLED') ?? false;
  }

  /**
   * Reconstruit une fenêtre `[from, to)` pour un hôpital ou tous les hôpitaux.
   * Les dates doivent être fournies : on ne reconstruit jamais tout l'historique
   * par accident.
   */
  async rebuild(options: {
    tenantId?: number;
    from: string;
    to: string;
    dimensionTypes?: AnalyticsRollupDimensionType[];
    metrics?: AnalyticsMetric[];
  }): Promise<{
    tenants: number;
    rowsWritten: number;
    from: string;
    to: string;
    dimensionTypes: AnalyticsRollupDimensionType[];
  }> {
    const { from, to } = options;
    if (!from || !to) {
      throw new BadRequestException('`from` et `to` sont requis pour un rebuild');
    }
    const fromDate = new Date(from);
    const toDate = new Date(to);
    if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
      throw new BadRequestException('Dates de rebuild invalides');
    }
    if (toDate <= fromDate) {
      throw new BadRequestException('`to` doit être postérieur à `from`');
    }

    const dimensionTypes =
      options.dimensionTypes ?? [AnalyticsRollupDimensionType.ALL];
    const metrics =
      options.metrics ?? AnalyticsRollupService.METRIC_PLANS.map((p) => p.metricCode);

    const tenants = options.tenantId
      ? [options.tenantId]
      : await this.listTenants();

    let rowsWritten = 0;
    for (const tenantId of tenants) {
      rowsWritten += await this.rebuildTenant(
        tenantId,
        fromDate,
        toDate,
        dimensionTypes,
        metrics,
      );
    }

    this.logger.log(
      `Rollups reconstruits : ${tenants.length} hôpital(aux), ${rowsWritten} ligne(s)`,
    );
    return {
      tenants: tenants.length,
      rowsWritten,
      from,
      to,
      dimensionTypes,
    };
  }

  async rebuildTenant(
    tenantId: number,
    from: Date,
    to: Date,
    dimensionTypes: AnalyticsRollupDimensionType[],
    metrics: AnalyticsMetric[],
  ): Promise<number> {
    if (!Number.isInteger(tenantId) || tenantId <= 0) {
      throw new BadRequestException('Contexte tenant invalide');
    }

    const plans = AnalyticsRollupService.METRIC_PLANS.filter((plan) =>
      metrics.includes(plan.metricCode),
    );

    // 1) Purge de la fenêtre (mêmes métriques), puis réinsertion.
    await this.dataSource.query(
      `DELETE FROM "analytics"."analytics_daily_metric"
        WHERE "tenant_id" = $1
          AND "date" >= $2::date
          AND "date" < $3::date
          AND "metric_code" = ANY($4::text[])`,
      [tenantId, from.toISOString(), to.toISOString(), plans.map((p) => p.metricCode)],
    );

    let written = 0;
    for (const plan of plans) {
      for (const dimensionType of dimensionTypes) {
        const rows = await this.computeRows(tenantId, plan, dimensionType, from, to);
        if (rows.length === 0) {
          continue;
        }
        written += await this.upsertRows(
          tenantId,
          plan.metricCode,
          dimensionType,
          rows,
        );
      }
    }
    return written;
  }

  private async computeRows(
    tenantId: number,
    plan: RollupMetricPlan,
    dimensionType: AnalyticsRollupDimensionType,
    from: Date,
    to: Date,
  ): Promise<
    Array<{ day: string; value: string; sampleCount: string; dimensionKey: string | null }>
  > {
    const includeDepartment = dimensionType === AnalyticsRollupDimensionType.DEPARTMENT;
    const departmentSelect = includeDepartment
      ? `, ${plan.alias}.department_id::text AS dimension_key`
      : `, NULL::text AS dimension_key`;
    const departmentGroup = includeDepartment ? `, ${plan.alias}.department_id` : '';
    const departmentFilter = includeDepartment
      ? ` AND ${plan.alias}.department_id IS NOT NULL`
      : '';

    const rows: Array<{
      day: Date | string;
      value: string | number;
      sample_count: string | number;
      dimension_key: string | null;
    }> = await this.dataSource.query(
      // Bucket journalier en UTC, indépendant du fuseau de session PostgreSQL :
      // les bornes de la requête restent des timestamptz exacts.
      `SELECT (${plan.dateColumn} AT TIME ZONE 'UTC')::date AS day,
              ${plan.valueExpression} AS value,
              ${plan.sampleExpression} AS sample_count
              ${departmentSelect}
         FROM ${plan.from} ${plan.alias}
        WHERE ${plan.alias}.tenant_id = $1
          AND ${plan.dateColumn} >= $2
          AND ${plan.dateColumn} < $3
          ${plan.extraFilter}
          ${departmentFilter}
        GROUP BY 1${departmentGroup}
        HAVING ${plan.valueExpression} <> 0 OR ${plan.sampleExpression} > 0
        ORDER BY 1`,
      [tenantId, from, to],
    );

    return rows.map((row) => ({
      day:
        row.day instanceof Date
          ? row.day.toISOString().slice(0, 10)
          : String(row.day).slice(0, 10),
      value: String(row.value ?? 0),
      sampleCount: String(row.sample_count ?? 0),
      dimensionKey: row.dimension_key ?? null,
    }));
  }

  private async upsertRows(
    tenantId: number,
    metricCode: AnalyticsMetric,
    dimensionType: AnalyticsRollupDimensionType,
    rows: Array<{
      day: string;
      value: string;
      sampleCount: string;
      dimensionKey: string | null;
    }>,
  ): Promise<number> {
    if (rows.length === 0) {
      return 0;
    }

    // Un seul INSERT multi-lignes par lot : des milliers d'INSERT unitaires
    // monopolisaient le pool de connexions (plafond de débit).
    const params: unknown[] = [];
    const values: string[] = [];

    for (const row of rows) {
      const dimensionJson =
        dimensionType === AnalyticsRollupDimensionType.DEPARTMENT
          ? { departmentId: row.dimensionKey }
          : {};
      const dimensionHash = this.hashDimension(dimensionJson);

      values.push(
        `($${params.push(tenantId)}::int, $${params.push(
          row.day,
        )}::date, $${params.push(metricCode)}, $${params.push(
          dimensionHash,
        )}, $${params.push(JSON.stringify(dimensionJson))}::jsonb, $${params.push(
          dimensionType,
        )}, $${params.push(row.dimensionKey)}, $${params.push(
          row.value,
        )}::numeric, $${params.push(row.sampleCount)}::bigint, now())`,
      );
    }

    await this.dataSource.query(
      `INSERT INTO "analytics"."analytics_daily_metric"
         ("tenant_id", "date", "metric_code", "dimension_hash", "dimension_json",
          "dimension_type", "dimension_key", "value", "sample_count", "computed_at")
       VALUES ${values.join(', ')}
       ON CONFLICT ("tenant_id", "date", "metric_code", "dimension_hash")
       DO UPDATE SET
         "value" = EXCLUDED."value",
         "sample_count" = EXCLUDED."sample_count",
         "dimension_json" = EXCLUDED."dimension_json",
         "dimension_type" = EXCLUDED."dimension_type",
         "dimension_key" = EXCLUDED."dimension_key",
         "computed_at" = now()`,
      params,
    );

    return rows.length;
  }

  /**
   * Lecture des rollups pour une métrique et une période.
   * Renvoie `null` si aucun rollup n'existe : le moteur retombe alors sur le
   * calcul direct, jamais sur un résultat vide trompeur.
   */
  async readSeries(
    scope: AnalyticsScope,
    metricCode: AnalyticsMetric,
    from: Date,
    to: Date,
  ): Promise<Array<{ day: string; value: number; sampleCount: number }> | null> {
    const params: unknown[] = [scope.tenantId, metricCode];
    let departmentClause = '';
    if (scope.allowedDepartmentIds !== null) {
      if (scope.allowedDepartmentIds.length === 0) {
        return [];
      }
      departmentClause = ` AND "dimension_key" = ANY($${params.push(
        scope.allowedDepartmentIds.map(String),
      )}::text[])`;
    }

    const rows: Array<{ day: string; value: string; sample_count: string }> =
      await this.dataSource.query(
        `SELECT "date"::text AS day,
                SUM("value")::numeric AS value,
                SUM("sample_count")::bigint AS sample_count
           FROM "analytics"."analytics_daily_metric"
          WHERE "tenant_id" = $1
            AND "metric_code" = $2
            AND "date" >= $${params.push(from)}::date
            AND "date" < $${params.push(to)}::date
            ${departmentClause}
          GROUP BY 1
          ORDER BY 1`,
        params,
      );

    if (rows.length === 0) {
      return null;
    }

    return rows.map((row) => ({
      day: row.day,
      value: Number(row.value),
      sampleCount: Number(row.sample_count),
    }));
  }

  /** Date de la plus ancienne rencontre (base d'un rebuild historique complet). */
  async getEarliestEncounterDate(tenantId?: number): Promise<Date | null> {
    const params: unknown[] = [];
    let where = 'WHERE "occurred_at" IS NOT NULL';
    if (tenantId) {
      where += ` AND "tenant_id" = $${params.push(tenantId)}`;
    }

    const rows: Array<{ min_date: Date | string | null }> =
      await this.dataSource.query(
        `SELECT MIN("occurred_at") AS min_date FROM "analytics"."v_encounter" ${where}`,
        params,
      );
    const value = rows[0]?.min_date;
    return value ? new Date(value) : null;
  }

  /** Nombre de lignes de rollup d'un hôpital (contrôle après rebuild). */
  async countRollupRows(tenantId: number): Promise<number> {
    const rows: Array<{ count: string }> = await this.dataSource.query(
      `SELECT COUNT(*)::int AS count FROM "analytics"."analytics_daily_metric" WHERE "tenant_id" = $1`,
      [tenantId],
    );
    return Number(rows[0]?.count ?? 0);
  }

  /** Rafraîchit les vues matérialisées (CONCURRENTLY si demandé). */
  async refreshMaterializedViews(
    concurrently = true,
  ): Promise<{ refreshed: string[] }> {
    const views = ['mv_patient_dim', 'mv_activity_by_department'];
    const refreshed: string[] = [];

    for (const view of views) {
      try {
        await this.dataSource.query(
          `REFRESH MATERIALIZED VIEW ${
            concurrently ? 'CONCURRENTLY ' : ''
          }"analytics"."${view}"`,
        );
        refreshed.push(view);
      } catch (error) {
        this.logger.warn(
          `Rafraîchissement de ${view} ignoré : ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return { refreshed };
  }

  async getStatus(scope: AnalyticsScope) {
    const rows: Array<{
      metric_code: string;
      dimension_type: string;
      rows: string;
      min_date: string | null;
      max_date: string | null;
      last_computed_at: string | null;
    }> = await this.dataSource.query(
      `SELECT "metric_code",
              "dimension_type",
              COUNT(*)::int AS rows,
              MIN("date")::text AS min_date,
              MAX("date")::text AS max_date,
              MAX("computed_at")::text AS last_computed_at
         FROM "analytics"."analytics_daily_metric"
        WHERE "tenant_id" = $1
        GROUP BY 1, 2
        ORDER BY 1, 2`,
      [scope.tenantId],
    );

    return {
      enabled: this.isEnabled(),
      tenantId: scope.tenantId,
      metrics: rows.map((row) => ({
        metricCode: row.metric_code,
        dimensionType: row.dimension_type,
        rows: Number(row.rows),
        minDate: row.min_date,
        maxDate: row.max_date,
        lastComputedAt: row.last_computed_at,
      })),
    };
  }

  private async listTenants(): Promise<number[]> {
    const rows: Array<{ tenant_id: number }> = await this.dataSource.query(
      `SELECT DISTINCT tenant_id FROM "analytics"."v_encounter"
        WHERE tenant_id IS NOT NULL
        ORDER BY tenant_id`,
    );
    return rows.map((row) => Number(row.tenant_id)).filter((id) => id > 0);
  }

  private hashDimension(dimension: Record<string, unknown>): string {
    const entries = Object.entries(dimension).sort(([a], [b]) => a.localeCompare(b));
    const canonical = `{${entries
      .map(([key, value]) => `${JSON.stringify(key)}:${JSON.stringify(value)}`)
      .join(',')}}`;
    return createHash('sha256').update(canonical).digest('hex');
  }
}
