import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AnalyticsDimension,
  AnalyticsGranularity,
  AnalyticsMetric,
  AnalyticsQueryDto,
  CROSSTAB_SECOND_DIMENSIONS,
} from '../dto/analytics-query.dto';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsDataSourceService } from './analytics-data-source.service';
import { FeatureFlagService } from '../../common/services/feature-flag.service';

export interface AnalyticsScope {
  /** Résolu côté serveur — jamais fourni par le client. */
  tenantId: number;
  /** `null` = accès global ; `[]` = aucun département autorisé (→ 1 = 0). */
  allowedDepartmentIds: number[] | null;
}

export interface KpiResult {
  metrics: Array<{ metric: AnalyticsMetric; value: number | null }>;
  period: { startDate: string | null; endDate: string | null };
}

export interface DistributionRow {
  key: string | null;
  label: string | null;
  count: number | null;
  percentage: number | null;
  suppressed: boolean;
}

export interface DistributionResult {
  dimension: AnalyticsDimension;
  rows: DistributionRow[];
  total: number;
  minCellSize: number;
  suppressedCellCount: number;
}

export interface CrosstabResult {
  dimensionA: AnalyticsDimension;
  dimensionB: AnalyticsDimension;
  rows: string[];
  columns: string[];
  cells: Array<{ row: string; column: string; count: number | null; suppressed: boolean }>;
  minCellSize: number;
  suppressedCellCount: number;
}

export interface TimeseriesResult {
  metric: AnalyticsMetric;
  granularity: AnalyticsGranularity;
  points: Array<{ bucket: string; value: number | null }>;
}

interface DimensionDescriptor {
  from: string;
  key: string;
  label: string;
  dateColumn: string;
  extraWhere?: string;
}

/** Whitelist stricte : aucune valeur fournie par le client n'est interpolée. */
const DIMENSIONS: Record<AnalyticsDimension, DimensionDescriptor> = {
  [AnalyticsDimension.DIAGNOSIS]: {
    from: 'analytics.v_diagnosis d',
    key: "COALESCE(NULLIF(d.cim10_code, ''), d.normalized_key)",
    label: "COALESCE(NULLIF(d.cim10_code, '') || ' - ' || d.label, d.label)",
    dateColumn: 'd.diagnosed_at',
    extraWhere: 'd.is_statistically_usable',
  },
  [AnalyticsDimension.CIM10]: {
    from: 'analytics.v_diagnosis d',
    key: 'd.cim10_code',
    label: 'd.cim10_code',
    dateColumn: 'd.diagnosed_at',
    extraWhere: "d.cim10_code IS NOT NULL AND d.is_statistically_usable",
  },
  [AnalyticsDimension.AGE_BAND]: {
    // Source = rencontres réelles : la répartition par âge ne doit pas dépendre
    // de la table des diagnostics normalisés (qui peut être vide).
    from: 'analytics.v_encounter e',
    key: 'e.age_band',
    label: 'e.age_band',
    dateColumn: 'e.occurred_at',
  },
  [AnalyticsDimension.GENDER]: {
    from: 'analytics.v_encounter e',
    key: 'e.gender',
    label: 'e.gender',
    dateColumn: 'e.occurred_at',
  },
  [AnalyticsDimension.DEPARTMENT]: {
    from: 'analytics.v_encounter e',
    key: 'e.department_id',
    label: "COALESCE(e.department_name, e.department_code)",
    dateColumn: 'e.occurred_at',
  },
  [AnalyticsDimension.ENCOUNTER_TYPE]: {
    from: 'analytics.v_encounter e',
    key: 'e.encounter_type',
    label: 'e.encounter_type',
    dateColumn: 'e.occurred_at',
  },
  [AnalyticsDimension.EXAM_NATURE]: {
    from: 'analytics.v_exam x',
    key: 'x.nature',
    label: 'x.nature',
    dateColumn: 'x.prescribed_at',
  },
  [AnalyticsDimension.DCI]: {
    from: 'analytics.v_prescription_line r',
    key: 'r.dci',
    label: 'r.dci',
    dateColumn: 'r.prescribed_at',
  },
  [AnalyticsDimension.MEDICAMENT]: {
    from: 'analytics.v_prescription_line r',
    key: 'r.nom',
    label: 'r.nom',
    dateColumn: 'r.prescribed_at',
  },
};

/**
 * Variantes utilisées **uniquement pour les croisements** : un croisement
 * diagnostic × âge doit rester dans la même vue (`v_diagnosis`) pour éviter tout
 * produit cartésien entre deux vues de faits. Les répartitions simples, elles,
 * s'appuient sur les rencontres réelles.
 */
const CROSSTAB_DIMENSION_OVERRIDES: Partial<Record<AnalyticsDimension, DimensionDescriptor>> = {
  [AnalyticsDimension.AGE_BAND]: {
    from: 'analytics.v_diagnosis d',
    key: 'd.age_band',
    label: 'd.age_band',
    dateColumn: 'd.diagnosed_at',
  },
  [AnalyticsDimension.GENDER]: {
    from: 'analytics.v_diagnosis d',
    key: 'd.gender',
    label: 'd.gender',
    dateColumn: 'd.diagnosed_at',
  },
};

const GRANULARITY_UNIT: Record<AnalyticsGranularity, string> = {  [AnalyticsGranularity.DAY]: 'day',
  [AnalyticsGranularity.WEEK]: 'week',
  [AnalyticsGranularity.MONTH]: 'month',
  [AnalyticsGranularity.QUARTER]: 'quarter',
  [AnalyticsGranularity.YEAR]: 'year',
};

/**
 * 📊 Moteur analytique SQL paramétré.
 *
 * Garanties :
 * - `scope.tenantId` est injecté en premier paramètre lié sur CHAQUE requête ;
 * - dimensions et métriques proviennent d'une whitelist TypeScript (jamais de
 *   concaténation issue du client) ;
 * - périmètre départemental appliqué (`1 = 0` si aucun département accessible) ;
 * - k-anonymat appliqué en sortie (cellules < `minCellSize` masquées) ;
 * - une erreur SQL est remontée, jamais transformée en `0`.
 */
@Injectable()
export class AnalyticsQueryService {
  private readonly logger = new Logger(AnalyticsQueryService.name);

  /** Métriques disponibles en rollup journalier (palier 2). */
  private static readonly ROLLUP_METRICS: readonly AnalyticsMetric[] = [
    AnalyticsMetric.PATIENTS,
    AnalyticsMetric.CONSULTATIONS,
    AnalyticsMetric.HOSPITALIZATIONS,
    AnalyticsMetric.AVG_LOS,
    AnalyticsMetric.EXAMS,
    AnalyticsMetric.PRESCRIPTIONS,
    AnalyticsMetric.DISPENSATIONS,
  ];

  constructor(
    private readonly dataSource: DataSource,
    @Optional()
    private readonly rollupService?: AnalyticsRollupService,
    @Optional()
    private readonly analyticsDataSource?: AnalyticsDataSourceService,
    @Optional()
    private readonly featureFlags?: FeatureFlagService,
  ) {}

  /**
   * Exécution d'une requête de lecture analytique.
   * - palier 4 : si le réplica est activé et connecté, la requête y part avec le
   *   contexte tenant (`SET LOCAL app.current_tenant_id`) pour activer la RLS ;
   * - sinon : connexion OLTP, comportement inchangé.
   */
  private async exec<T = any>(
    scope: AnalyticsScope,
    sql: string,
    params: unknown[],
  ): Promise<T> {
    if (this.analyticsDataSource) {
      return this.analyticsDataSource.runQuery<T>(scope.tenantId, sql, params);
    }
    return this.dataSource.query(sql, params) as Promise<T>;
  }

  /** Palier 3 : lecture des vues matérialisées, strictement opt-in. */
  private usesMaterializedViews(): boolean {
    return this.featureFlags?.isEnabled('ANALYTICS_MATERIALIZED_VIEWS_ENABLED') ?? false;
  }

  async getKpi(scope: AnalyticsScope, spec: AnalyticsQueryDto): Promise<KpiResult> {
    const metrics = spec.metric ? [spec.metric] : Object.values(AnalyticsMetric);
    const results: Array<{ metric: AnalyticsMetric; value: number | null }> = [];

    for (const metric of metrics) {
      // Palier 2 : lecture des rollups si activés ET disponibles ; sinon calcul direct.
      const viaRollup = await this.tryRollupTotal(scope, spec, metric);
      results.push({
        metric,
        value: viaRollup !== null ? viaRollup : await this.computeKpi(scope, spec, metric),
      });
    }

    return {
      metrics: results,
      period: { startDate: spec.startDate ?? null, endDate: spec.endDate ?? null },
    };
  }

  async getDistribution(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
  ): Promise<DistributionResult> {
    if (!spec.dimension) {
      throw new BadRequestException('`dimension` est requis pour une répartition');
    }
    const dimension = spec.dimension;
    const descriptor = this.assertDimension(dimension);
    const params: unknown[] = [];
    const where = this.buildWhere(descriptor, spec, scope, params);
    const limit = spec.limit ?? 50;
    const minCellSize = spec.minCellSize ?? 5;

    // Regroupement sur la forme normalisée (accents, casse, pluriel) : deux
    // libellés identiques écrits différemment forment une seule ligne, dont le
    // libellé affiché est une écriture réellement présente.
    const sql = `
      SELECT MIN(${descriptor.key}::text) AS key,
             MIN(${descriptor.label}::text) AS label,
             COUNT(*)::int AS count
      FROM ${descriptor.from}
      WHERE ${where}
      GROUP BY search_normalize(${descriptor.key}::text)
      ORDER BY count DESC
      LIMIT $${params.push(limit)}
    `;

    const rows: Array<{ key: string | null; label: string | null; count: number }> =
      await this.exec(scope, sql, params);

    const total = rows.reduce((sum, row) => sum + Number(row.count), 0);
    let suppressedCellCount = 0;

    const mapped: DistributionRow[] = rows.map((row) => {
      const count = Number(row.count);
      if (count < minCellSize) {
        suppressedCellCount += 1;
        return { key: null, label: null, count: null, percentage: null, suppressed: true };
      }
      return {
        key: row.key,
        label: row.label,
        count,
        percentage: total > 0 ? Number(((count / total) * 100).toFixed(2)) : null,
        suppressed: false,
      };
    });

    return { dimension, rows: mapped, total, minCellSize, suppressedCellCount };
  }

  async getCrosstab(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
  ): Promise<CrosstabResult> {
    const dimensionA = spec.dimension ?? AnalyticsDimension.DIAGNOSIS;
    const dimensionB = spec.dimensionB;

    if (!dimensionB || !CROSSTAB_SECOND_DIMENSIONS.includes(dimensionB)) {
      throw new BadRequestException(
        `Croisement non supporté : dimension secondaire parmi ${CROSSTAB_SECOND_DIMENSIONS.join(', ')}`,
      );
    }

    const primary = this.assertDimension(dimensionA);
    const secondary = this.assertDimension(dimensionB);
    const primaryCrosstab =
      CROSSTAB_DIMENSION_OVERRIDES[dimensionA] ?? primary;
    const secondaryCrosstab =
      CROSSTAB_DIMENSION_OVERRIDES[dimensionB] ?? secondary;
    // Les deux dimensions doivent provenir de la même vue (anti-JOIN multi-faits).
    if (primaryCrosstab.from !== secondaryCrosstab.from) {
      throw new BadRequestException(
        'Croisement inter-vues interdit : utilisez des dimensions de la même vue.',
      );
    }

    const params: unknown[] = [];
    const where = this.buildWhere(primaryCrosstab, spec, scope, params);
    const minCellSize = spec.minCellSize ?? 5;

    const sql = `
      SELECT MIN(${primaryCrosstab.key}::text) AS a, MIN(${secondaryCrosstab.key}::text) AS b, COUNT(*)::int AS count
      FROM ${primary.from}
      WHERE ${where} AND ${primaryCrosstab.key} IS NOT NULL AND ${secondaryCrosstab.key} IS NOT NULL
      GROUP BY search_normalize(${primaryCrosstab.key}::text), search_normalize(${secondaryCrosstab.key}::text)
    `;

    const rows: Array<{ a: string; b: string; count: number }> =
      await this.exec(scope, sql, params);

    const rowKeys = Array.from(new Set(rows.map((r) => String(r.a)))).sort();
    const colKeys = Array.from(new Set(rows.map((r) => String(r.b)))).sort();
    let suppressedCellCount = 0;

    const cells = rows.map((row) => {
      const count = Number(row.count);
      if (count < minCellSize) {
        suppressedCellCount += 1;
        return {
          row: String(row.a),
          column: String(row.b),
          count: null,
          suppressed: true,
        };
      }
      return {
        row: String(row.a),
        column: String(row.b),
        count,
        suppressed: false,
      };
    });

    return {
      dimensionA,
      dimensionB,
      rows: rowKeys,
      columns: colKeys,
      cells,
      minCellSize,
      suppressedCellCount,
    };
  }

  async getTimeseries(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
  ): Promise<TimeseriesResult> {
    const metric = spec.metric ?? AnalyticsMetric.CONSULTATIONS;
    const granularity = spec.granularity ?? AnalyticsGranularity.MONTH;
    const unit = GRANULARITY_UNIT[granularity];

    // Palier 2 : série issue des rollups si disponibles.
    const rollupPoints = await this.tryRollupTimeseries(
      scope,
      spec,
      metric,
      granularity,
    );
    if (rollupPoints) {
      return { metric, granularity, points: rollupPoints };
    }

    const plan = this.resolveTimeseriesPlan(metric);
    const params: unknown[] = [];
    const where = this.buildWhere(plan.descriptor, spec, scope, params);

    const sql = `
      SELECT date_trunc('${unit}', ${plan.descriptor.dateColumn}) AS bucket,
             ${plan.expression} AS value
      FROM ${plan.descriptor.from}
      WHERE ${where}
      GROUP BY 1
      ORDER BY 1 ASC
    `;

    const rows: Array<{ bucket: Date | string; value: number | string | null }> =
      await this.exec(scope, sql, params);

    return {
      metric,
      granularity,
      points: rows.map((row) => ({
        bucket:
          row.bucket instanceof Date
            ? row.bucket.toISOString()
            : String(row.bucket),
        value: row.value === null ? null : Number(row.value),
      })),
    };
  }

  /**
   * 🔎 Transparence : enregistrements dont la charge utile est chiffrée et qui
   * sont donc **exclus** de certaines statistiques (lignes d'ordonnance,
   * paramètres de résultat, signes vitaux). Permet d'afficher une sous-estimation
   * au lieu de la masquer.
   */
  async getDataCoverage(scope: AnalyticsScope) {
    const rows: Array<{
      source: string;
      excluded_count: number | string;
      last_at: Date | string | null;
    }> = await this.exec(
      scope,
      `SELECT "source" AS source,
              COUNT(*)::int AS excluded_count,
              MAX("occurred_at") AS last_at
         FROM "analytics"."v_encrypted_payload"
        WHERE "tenant_id" = $1
        GROUP BY "source"
        ORDER BY "source"`,
      [scope.tenantId],
    );

    return {
      tenantId: scope.tenantId,
      sources: rows.map((row) => ({
        source: row.source,
        excludedCount: Number(row.excluded_count),
        lastAt: row.last_at ? new Date(row.last_at).toISOString() : null,
      })),
      note: 'Charges utiles chiffrées au niveau champ : opaques en SQL, donc exclues des statistiques correspondantes.',
    };
  }

  async getPeriods(scope: AnalyticsScope) {
    const params: unknown[] = [];
    const tenantParam = this.bindTenant(scope, params, 'e');
    const departmentClause = this.departmentClause(scope, params, 'e');

    const rows: Array<{ min_date: Date | null; max_date: Date | null; total: number }> =
      await this.exec(scope, 
        `SELECT MIN(e.occurred_at) AS min_date, MAX(e.occurred_at) AS max_date,
                COUNT(*)::int AS total
           FROM analytics.v_encounter e
          WHERE ${tenantParam}${departmentClause}`,
        params,
      );

    const row = rows[0];
    return {
      minDate: row?.min_date ? new Date(row.min_date).toISOString() : null,
      maxDate: row?.max_date ? new Date(row.max_date).toISOString() : null,
      encounterCount: row?.total ?? 0,
    };
  }

  async listDepartments(scope: AnalyticsScope, limit = 100) {
    const params: unknown[] = [];
    const tenantParam = this.bindTenant(scope, params, 'e');
    const departmentClause = this.departmentClause(scope, params, 'e');

    return this.exec(scope, 
      `SELECT e.department_id AS id,
              COALESCE(e.department_name, e.department_code) AS name,
              COUNT(*)::int AS encounter_count
         FROM analytics.v_encounter e
        WHERE ${tenantParam} AND e.department_id IS NOT NULL${departmentClause}
        GROUP BY 1, 2
        ORDER BY encounter_count DESC
        LIMIT $${params.push(limit)}`,
      params,
    );
  }

  /** Praticiens ayant une activité (identifiés par membership, jamais nominatif patient). */
  async listPractitioners(scope: AnalyticsScope, limit = 100) {
    const params: unknown[] = [];
    const tenantParam = this.bindTenant(scope, params, 'e');
    const departmentClause = this.departmentClause(scope, params, 'e');

    return this.exec(scope, 
      `SELECT e.practitioner_id AS id,
              COALESCE(i.email, 'Praticien') AS label,
              COUNT(*)::int AS encounter_count
         FROM analytics.v_encounter e
         LEFT JOIN "staff_membership" sm ON sm.id = e.practitioner_id
         LEFT JOIN "identity" i ON i.id = sm."identity_id"
        WHERE ${tenantParam} AND e.practitioner_id IS NOT NULL${departmentClause}
        GROUP BY 1, 2
        ORDER BY encounter_count DESC
        LIMIT $${params.push(limit)}`,
      params,
    );
  }

  /** Médicaments disponibles dans le périmètre prescrit. */
  async listMedicaments(scope: AnalyticsScope, limit = 100) {
    const params: unknown[] = [];
    const tenantParam = this.bindTenant(scope, params, 'r');
    const departmentClause = this.departmentClause(scope, params, 'r');

    return this.exec(scope, 
      `SELECT r.nom AS label, MAX(r.dci) AS dci, COUNT(*)::int AS line_count
         FROM analytics.v_prescription_line r
        WHERE ${tenantParam} AND r.nom IS NOT NULL${departmentClause}
        GROUP BY 1
        ORDER BY line_count DESC
        LIMIT $${params.push(limit)}`,
      params,
    );
  }

  /** Natures d'examen du périmètre. */
  async listExamNatures(scope: AnalyticsScope, limit = 200) {
    const params: unknown[] = [];
    const tenantParam = this.bindTenant(scope, params, 'x');
    const departmentClause = this.departmentClause(scope, params, 'x');

    return this.exec(scope, 
      `SELECT x.nature AS label, x.type AS type, COUNT(*)::int AS exam_count
         FROM analytics.v_exam x
        WHERE ${tenantParam} AND x.nature IS NOT NULL${departmentClause}
        GROUP BY 1, 2
        ORDER BY exam_count DESC
        LIMIT $${params.push(limit)}`,
      params,
    );
  }

  /**
   * 🧊 Palier 3 : activité service × mois.
   * Avec `ANALYTICS_MATERIALIZED_VIEWS_ENABLED`, lit `mv_activity_by_department`
   * (beaucoup moins coûteux) ; sinon agrège `v_encounter`.
   */
  async getDepartmentMonthHeatmap(scope: AnalyticsScope, spec: AnalyticsQueryDto) {
    const minCellSize = spec.minCellSize ?? 5;
    const startDate = spec.startDate ? new Date(spec.startDate) : null;
    const endDate = spec.endDate ? new Date(spec.endDate) : null;
    const limit = spec.limit ?? 500;

    if (this.usesMaterializedViews()) {
      const params: unknown[] = [scope.tenantId];
      const extra: string[] = [];

      if (startDate) {
        extra.push(
          ` AND "month" >= date_trunc('month', $${params.push(startDate)}::date)`,
        );
      }
      if (endDate) {
        extra.push(` AND "month" <= $${params.push(endDate)}::date`);
      }
      if (
        scope.allowedDepartmentIds !== null &&
        scope.allowedDepartmentIds.length === 0
      ) {
        extra.push(' AND 1 = 0');
      } else if (
        scope.allowedDepartmentIds !== null &&
        scope.allowedDepartmentIds.length > 0
      ) {
        extra.push(
          ` AND "department_id" = ANY($${params.push(scope.allowedDepartmentIds)}::int[])`,
        );
      }
      if (spec.encounterTypes && spec.encounterTypes.length > 0) {
        extra.push(
          ` AND "encounter_type" = ANY($${params.push(spec.encounterTypes)}::text[])`,
        );
      }

      const rows: Array<{
        department_id: number | null;
        department_name: string | null;
        month: Date | string;
        encounter_type: string;
        encounter_count: number | string;
        patient_count: number | string;
        avg_los_days: number | string | null;
      }> = await this.exec(
        scope,
        `SELECT "department_id" AS department_id,
                MAX("department_name") AS department_name,
                "month" AS month,
                "encounter_type" AS encounter_type,
                SUM("encounter_count")::int AS encounter_count,
                SUM("patient_count")::int AS patient_count,
                ROUND(
                  (CASE WHEN SUM("los_sample_count") > 0
                        THEN SUM("los_sum") / SUM("los_sample_count") END)::numeric,
                  2
                ) AS avg_los_days
           FROM "analytics"."mv_activity_by_department"
          WHERE "tenant_id" = $1${extra.join('')}
          GROUP BY "department_id", "month", "encounter_type"
          ORDER BY "month" ASC, "department_id" ASC
          LIMIT $${params.push(limit)}`,
        params,
      );

      return {
        source: 'mv_activity_by_department',
        minCellSize,
        rows: rows.map((row) => this.mapHeatmapRow(row, minCellSize)),
      };
    }

    const params: unknown[] = [];
    const tenantParam = this.bindTenant(scope, params, 'e');
    const departmentClause = this.departmentClause(scope, params, 'e');
    const filters: string[] = [tenantParam];

    if (startDate) {
      filters.push(`e.occurred_at >= $${params.push(startDate)}`);
    }
    if (endDate) {
      filters.push(
        `e.occurred_at < $${params.push(
          new Date(endDate.getTime() + 24 * 3600 * 1000),
        )}`,
      );
    }
    if (departmentClause) {
      filters.push(departmentClause.replace(/^ AND /, ''));
    }
    if (spec.encounterTypes && spec.encounterTypes.length > 0) {
      filters.push(
        `e.encounter_type = ANY($${params.push(spec.encounterTypes)}::text[])`,
      );
    }

    const rows: Array<{
      department_id: number | null;
      department_name: string | null;
      month: Date | string;
      encounter_type: string;
      encounter_count: number | string;
      patient_count: number | string;
      avg_los_days: number | string | null;
    }> = await this.exec(
      scope,
      `SELECT e.department_id AS department_id,
              COALESCE(MAX(e.department_name), MAX(e.department_code)) AS department_name,
              date_trunc('month', e.occurred_at)::date AS month,
              e.encounter_type AS encounter_type,
              COUNT(*)::int AS encounter_count,
              COUNT(DISTINCT e.patient_id)::int AS patient_count,
              ROUND(AVG(e.los_days)::numeric, 2) AS avg_los_days
         FROM analytics.v_encounter e
        WHERE ${filters.join(' AND ')}
        GROUP BY e.department_id, date_trunc('month', e.occurred_at)::date, e.encounter_type
        ORDER BY month ASC, department_id ASC
        LIMIT $${params.push(limit)}`,
      params,
    );

    return {
      source: 'v_encounter',
      minCellSize,
      rows: rows.map((row) => this.mapHeatmapRow(row, minCellSize)),
    };
  }

  private mapHeatmapRow(
    row: {
      department_id: number | null;
      department_name: string | null;
      month: Date | string;
      encounter_type: string;
      encounter_count: number | string;
      patient_count: number | string;
      avg_los_days: number | string | null;
    },
    minCellSize: number,
  ) {
    const encounterCount = Number(row.encounter_count);
    const suppressed = encounterCount < minCellSize;
    return {
      departmentId: row.department_id,
      departmentName: suppressed ? null : row.department_name,
      month:
        row.month instanceof Date
          ? row.month.toISOString().slice(0, 10)
          : String(row.month).slice(0, 10),
      encounterType: row.encounter_type,
      encounterCount: suppressed ? null : encounterCount,
      patientCount: suppressed ? null : Number(row.patient_count),
      avgLosDays:
        suppressed || row.avg_los_days === null ? null : Number(row.avg_los_days),
      suppressed,
    };
  }

  /**
   * 👥 Nouveaux vs récurrents + répartition démographique.
   * Avec `ANALYTICS_MATERIALIZED_VIEWS_ENABLED`, calcule le parc patient depuis
   * `mv_patient_dim` (fenêtre approximée par `first_encounter_at`/`last_encounter_at`) ;
   * sinon depuis `v_encounter` sur la période exacte.
   */
  async getPatientRecency(scope: AnalyticsScope, spec: AnalyticsQueryDto) {
    const minCellSize = spec.minCellSize ?? 5;

    if (this.usesMaterializedViews()) {
      const params: unknown[] = [scope.tenantId];
      const extra: string[] = [];
      if (spec.startDate) {
        extra.push(` AND "last_encounter_at" >= $${params.push(new Date(spec.startDate))}`);
      }
      if (spec.endDate) {
        extra.push(
          ` AND "first_encounter_at" < $${params.push(
            new Date(new Date(spec.endDate).getTime() + 24 * 3600 * 1000),
          )}`,
        );
      }
      if (spec.genders && spec.genders.length > 0) {
        extra.push(` AND "gender" = ANY($${params.push(spec.genders)}::text[])`);
      }
      if (spec.ageMin !== undefined) {
        extra.push(` AND "age" >= $${params.push(spec.ageMin)}`);
      }
      if (spec.ageMax !== undefined) {
        extra.push(` AND "age" <= $${params.push(spec.ageMax)}`);
      }

      const totals: Array<{
        total_patients: number;
        new_patients: number;
        recurrent_patients: number;
      }> = await this.exec(
        scope,
        `SELECT COUNT(*)::int AS total_patients,
                COUNT(*) FILTER (WHERE "encounter_count" <= 1)::int AS new_patients,
                COUNT(*) FILTER (WHERE "encounter_count" >= 2)::int AS recurrent_patients
           FROM "analytics"."mv_patient_dim"
          WHERE "tenant_id" = $1${extra.join('')}`,
        params,
      );

      const ageParams: unknown[] = [scope.tenantId, ...params.slice(1)];
      const ageRows: Array<{ age_band: string | null; count: number }> = await this.exec(
        scope,
        `SELECT "age_band", COUNT(*)::int AS count
           FROM "analytics"."mv_patient_dim"
          WHERE "tenant_id" = $1${extra.join('')}
          GROUP BY 1
          ORDER BY 1`,
        ageParams,
      );

      return {
        source: 'mv_patient_dim',
        totalPatients: Number(totals[0]?.total_patients ?? 0),
        newPatients: Number(totals[0]?.new_patients ?? 0),
        recurrentPatients: Number(totals[0]?.recurrent_patients ?? 0),
        minCellSize,
        byAgeBand: ageRows.map((row) => ({
          key: row.age_band,
          count: Number(row.count) >= minCellSize ? Number(row.count) : null,
          suppressed: Number(row.count) < minCellSize,
        })),
      };
    }

    // Repli : calcul exact sur la période demandée depuis les vues simples.
    const params: unknown[] = [];
    const descriptor = this.assertDimension(AnalyticsDimension.ENCOUNTER_TYPE);
    const where = this.buildWhere(descriptor, spec, scope, params);

    const perPatientSql = `
      WITH per_patient AS (
        SELECT e.patient_id AS patient_id, COUNT(*) AS encounter_count
          FROM analytics.v_encounter e
         WHERE ${where}
         GROUP BY e.patient_id
      )
      SELECT COUNT(*)::int AS total_patients,
             COUNT(*) FILTER (WHERE encounter_count <= 1)::int AS new_patients,
             COUNT(*) FILTER (WHERE encounter_count >= 2)::int AS recurrent_patients
        FROM per_patient`;

    const totals: Array<{
      total_patients: number;
      new_patients: number;
      recurrent_patients: number;
    }> = await this.exec(scope, perPatientSql, params);

    const ageRows: Array<{ age_band: string | null; count: number }> = await this.exec(
      scope,
      `SELECT e.age_band AS age_band, COUNT(DISTINCT e.patient_id)::int AS count
         FROM analytics.v_encounter e
        WHERE ${where}
        GROUP BY 1
        ORDER BY 1`,
      params,
    );

    return {
      source: 'v_encounter',
      totalPatients: Number(totals[0]?.total_patients ?? 0),
      newPatients: Number(totals[0]?.new_patients ?? 0),
      recurrentPatients: Number(totals[0]?.recurrent_patients ?? 0),
      minCellSize,
      byAgeBand: ageRows.map((row) => ({
        key: row.age_band,
        count: Number(row.count) >= minCellSize ? Number(row.count) : null,
        suppressed: Number(row.count) < minCellSize,
      })),
    };
  }

  /** 💊 Top DCI / médicaments / classes ATC. */
  async getPharmacyTop(scope: AnalyticsScope, spec: AnalyticsQueryDto) {
    const build = (
      keyExpr: string,
      extraFilter: string,
    ): { sql: string; params: unknown[] } => {
      const params: unknown[] = [];
      const descriptor = DIMENSIONS[AnalyticsDimension.DCI];
      const where = this.buildWhere(descriptor, spec, scope, params);
      const limit = spec.limit ?? 20;
      return {
        sql: `SELECT MIN(${keyExpr}::text) AS label, COUNT(*)::int AS line_count,
                     SUM(r.quantite_delivree) AS delivered_quantity
                FROM analytics.v_prescription_line r
               WHERE ${where}${extraFilter}
               GROUP BY search_normalize(${keyExpr}::text)
               ORDER BY line_count DESC
               LIMIT $${params.push(limit)}`,
        params,
      };
    };

    const dciQuery = build('COALESCE(r.dci, r.nom)', '');
    const medicamentQuery = build('r.nom', '');
    const atcQuery = build('r.atc_code', ' AND r.atc_code IS NOT NULL');

    const [topDci, topMedicaments, topAtc] = await Promise.all([
      this.exec(scope, dciQuery.sql, dciQuery.params),
      this.exec(scope, medicamentQuery.sql, medicamentQuery.params),
      this.exec(scope, atcQuery.sql, atcQuery.params),
    ]);

    const minCellSize = spec.minCellSize ?? 5;
    const normalise = (rows: Array<Record<string, unknown>>) =>
      rows
        .filter((row) => Number(row.line_count) >= minCellSize)
        .map((row) => ({
          label: row.label as string | null,
          lineCount: Number(row.line_count),
          deliveredQuantity:
            row.delivered_quantity === null || row.delivered_quantity === undefined
              ? null
              : Number(row.delivered_quantity),
        }));

    return {
      dci: normalise(topDci),
      medicaments: normalise(topMedicaments),
      atcClasses: normalise(topAtc),
      minCellSize,
    };
  }

  /** 🔬 Délais de rendu et taux d'anomalie par nature d'examen (EXISTS, jamais JOIN multi-faits). */
  async getLabTurnaround(scope: AnalyticsScope, spec: AnalyticsQueryDto) {
    const params: unknown[] = [];
    const descriptor = DIMENSIONS[AnalyticsDimension.EXAM_NATURE];
    const where = this.buildWhere(descriptor, spec, scope, params);
    const minCellSize = spec.minCellSize ?? 5;
    const minExams = Math.max(minCellSize, 10);

    const rows: Array<{
      nature: string;
      type: string | null;
      exam_count: string;
      avg_turnaround_hours: string | null;
      median_turnaround_hours: string | null;
      abnormal_exams: string;
    }> = await this.exec(scope, 
      `SELECT MIN(x.nature) AS nature, MAX(x.type) AS type,
              COUNT(*)::int AS exam_count,
              ROUND(AVG(x.turnaround_hours)::numeric, 2) AS avg_turnaround_hours,
              ROUND(
                (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY x.turnaround_hours))::numeric,
                2
              ) AS median_turnaround_hours,
              COUNT(*) FILTER (
                WHERE EXISTS (
                  SELECT 1 FROM analytics.v_exam_result r
                   WHERE r.exam_id = x.exam_id AND r.is_abnormal = true
                )
              )::int AS abnormal_exams
         FROM analytics.v_exam x
        WHERE ${where}
        GROUP BY search_normalize(x.nature::text)
        HAVING COUNT(*) >= $${params.push(minExams)}
        ORDER BY exam_count DESC
        LIMIT $${params.push(spec.limit ?? 50)}`,
      params,
    );

    return {
      rows: rows.map((row) => {
        const examCount = Number(row.exam_count);
        return {
          nature: row.nature,
          type: row.type,
          examCount,
          avgTurnaroundHours:
            row.avg_turnaround_hours === null ? null : Number(row.avg_turnaround_hours),
          medianTurnaroundHours:
            row.median_turnaround_hours === null
              ? null
              : Number(row.median_turnaround_hours),
          abnormalRate:
            examCount > 0
              ? Number(((Number(row.abnormal_exams) / examCount) * 100).toFixed(2))
              : null,
        };
      }),
      minExams,
    };
  }

  /** 🏥 Durée moyenne de séjour, mortalité et transferts par service. */
  async getHospitalizationLos(scope: AnalyticsScope, spec: AnalyticsQueryDto) {
    const params: unknown[] = [];
    const descriptor = DIMENSIONS[AnalyticsDimension.DEPARTMENT];
    const where = this.buildWhere(descriptor, spec, scope, params);
    const minCellSize = spec.minCellSize ?? 5;

    const rows: Array<{
      department_id: number | null;
      department_name: string | null;
      stays: string;
      avg_los_days: string | null;
      median_los_days: string | null;
      deceased: string;
      transfers: string;
    }> = await this.exec(scope, 
      `SELECT e.department_id AS department_id,
              MAX(COALESCE(e.department_name, e.department_code)) AS department_name,
              COUNT(*)::int AS stays,
              ROUND(AVG(e.los_days)::numeric, 2) AS avg_los_days,
              ROUND(
                (PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY e.los_days))::numeric,
                2
              ) AS median_los_days,
              COUNT(*) FILTER (WHERE e.discharge_type = 'DECEASED')::int AS deceased,
              COUNT(*) FILTER (WHERE e.discharge_type = 'TRANSFER')::int AS transfers
         FROM analytics.v_encounter e
        WHERE ${where} AND e.encounter_type = 'HOSPITALIZATION'
        GROUP BY e.department_id
        HAVING COUNT(*) >= $${params.push(minCellSize)}
        ORDER BY stays DESC
        LIMIT $${params.push(spec.limit ?? 50)}`,
      params,
    );

    return {
      rows: rows.map((row) => ({
        departmentId: row.department_id,
        departmentName: row.department_name,
        stays: Number(row.stays),
        avgLosDays: row.avg_los_days === null ? null : Number(row.avg_los_days),
        medianLosDays:
          row.median_los_days === null ? null : Number(row.median_los_days),
        deceased: Number(row.deceased),
        transfers: Number(row.transfers),
        mortalityRate:
          Number(row.stays) > 0
            ? Number(((Number(row.deceased) / Number(row.stays)) * 100).toFixed(2))
            : null,
      })),
      minCellSize,
    };
  }

  /** 📈 Série temporelle des diagnostics (exploitables par défaut). */
  async getDiagnosisTimeseries(scope: AnalyticsScope, spec: AnalyticsQueryDto) {
    const granularity = spec.granularity ?? AnalyticsGranularity.MONTH;
    const unit = GRANULARITY_UNIT[granularity];
    const params: unknown[] = [];
    const descriptor = this.assertDimension(AnalyticsDimension.DIAGNOSIS);
    const where = this.buildWhere(descriptor, spec, scope, params);

    const rows: Array<{ bucket: Date | string; value: number | string }> =
      await this.exec(scope, 
        `SELECT date_trunc('${unit}', d.diagnosed_at) AS bucket,
                COUNT(*)::int AS value
           FROM analytics.v_diagnosis d
          WHERE ${where} AND d.is_statistically_usable
          GROUP BY 1
          ORDER BY 1 ASC`,
        params,
      );

    return {
      granularity,
      points: rows.map((row) => ({
        bucket:
          row.bucket instanceof Date ? row.bucket.toISOString() : String(row.bucket),
        value: Number(row.value),
      })),
    };
  }

  /** Cache la liste blanche des dimensions pour les contrôleurs. */
  isKnownDimension(value: string): value is AnalyticsDimension {
    return Object.values(AnalyticsDimension).includes(value as AnalyticsDimension);
  }


  /**
   * Palier 2 : lecture des rollups, strictement opt-in.
   * `null` = rollups indisponibles → repli sur le calcul direct (jamais un zéro trompeur).
   */
  private async fetchRollupSeries(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
    metric: AnalyticsMetric,
  ): Promise<Array<{ day: string; value: number; sampleCount: number }> | null> {
    if (!this.rollupService?.isEnabled()) {
      return null;
    }
    if (!AnalyticsQueryService.ROLLUP_METRICS.includes(metric)) {
      return null;
    }
    if (!spec.startDate || !spec.endDate) {
      // Un rollup journalier ne peut pas répondre à une période ouverte.
      return null;
    }
    if (spec.patientIds && spec.patientIds.length > 0) {
      // Les rollups n'ont pas de granularité patient : la cohorte consentie
      // impose le calcul direct pour rester exacte.
      return null;
    }
    const from = new Date(spec.startDate);
    const to = new Date(new Date(spec.endDate).getTime() + 24 * 3600 * 1000);
    return this.rollupService.readSeries(scope, metric, from, to);
  }

  private async tryRollupTotal(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
    metric: AnalyticsMetric,
  ): Promise<number | null> {
    const series = await this.fetchRollupSeries(scope, spec, metric);
    if (series === null) {
      return null;
    }
    const total = series.reduce((sum, point) => sum + point.value, 0);
    if (metric === AnalyticsMetric.AVG_LOS) {
      const samples = series.reduce((sum, point) => sum + point.sampleCount, 0);
      return samples > 0 ? Number((total / samples).toFixed(2)) : null;
    }
    return total;
  }

  private async tryRollupTimeseries(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
    metric: AnalyticsMetric,
    granularity: AnalyticsGranularity,
  ): Promise<Array<{ bucket: string; value: number | null }> | null> {
    const series = await this.fetchRollupSeries(scope, spec, metric);
    if (series === null) {
      return null;
    }

    const buckets = new Map<string, { value: number; sample: number }>();
    for (const point of series) {
      const key = this.bucketKey(point.day, granularity);
      const acc = buckets.get(key) ?? { value: 0, sample: 0 };
      acc.value += point.value;
      acc.sample += point.sampleCount;
      buckets.set(key, acc);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, acc]) => ({
        bucket: key,
        value:
          metric === AnalyticsMetric.AVG_LOS
            ? acc.sample > 0
              ? Number((acc.value / acc.sample).toFixed(2))
              : null
            : acc.value,
      }));
  }

  /** Agrège un jour ISO (`YYYY-MM-DD`) vers la granularité demandée. */
  private bucketKey(day: string, granularity: AnalyticsGranularity): string {
    const date = new Date(`${day}T00:00:00Z`);
    switch (granularity) {
      case AnalyticsGranularity.WEEK: {
        const shifted = new Date(date);
        const offset = (shifted.getUTCDay() + 6) % 7;
        shifted.setUTCDate(shifted.getUTCDate() - offset);
        return shifted.toISOString().slice(0, 10);
      }
      case AnalyticsGranularity.MONTH:
        return `${day.slice(0, 7)}-01`;
      case AnalyticsGranularity.QUARTER: {
        const month = Math.floor(date.getUTCMonth() / 3) * 3;
        return `${date.getUTCFullYear()}-${String(month + 1).padStart(2, '0')}-01`;
      }
      case AnalyticsGranularity.YEAR:
        return `${day.slice(0, 4)}-01-01`;
      case AnalyticsGranularity.DAY:
      default:
        return day;
    }
  }

  private async computeKpi(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
    metric: AnalyticsMetric,
  ): Promise<number | null> {
    switch (metric) {
      case AnalyticsMetric.PATIENTS: {
        const params: unknown[] = [];
        const where = this.buildWhere(DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE], spec, scope, params);
        const rows = await this.exec(scope, 
          `SELECT COUNT(DISTINCT e.patient_id)::int AS value FROM analytics.v_encounter e WHERE ${where}`,
          params,
        );
        return Number(rows[0]?.value ?? 0);
      }
      case AnalyticsMetric.CONSULTATIONS:
      case AnalyticsMetric.HOSPITALIZATIONS: {
        const params: unknown[] = [];
        const where = this.buildWhere(DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE], spec, scope, params);
        const type =
          metric === AnalyticsMetric.CONSULTATIONS ? 'CONSULTATION' : 'HOSPITALIZATION';
        const rows = await this.exec(scope, 
          `SELECT COUNT(*)::int AS value FROM analytics.v_encounter e
            WHERE ${where} AND e.encounter_type = $${params.push(type)}`,
          params,
        );
        return Number(rows[0]?.value ?? 0);
      }
      case AnalyticsMetric.AVG_LOS: {
        const params: unknown[] = [];
        const where = this.buildWhere(DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE], spec, scope, params);
        const rows = await this.exec(scope, 
          `SELECT ROUND(AVG(e.los_days)::numeric, 2) AS value FROM analytics.v_encounter e
            WHERE ${where} AND e.encounter_type = 'HOSPITALIZATION' AND e.los_days IS NOT NULL`,
          params,
        );
        const value = rows[0]?.value;
        return value === null || value === undefined ? null : Number(value);
      }
      case AnalyticsMetric.EXAMS: {
        const params: unknown[] = [];
        const where = this.buildWhere(DIMENSIONS[AnalyticsDimension.EXAM_NATURE], spec, scope, params);
        const rows = await this.exec(scope, 
          `SELECT COUNT(*)::int AS value FROM analytics.v_exam x WHERE ${where}`,
          params,
        );
        return Number(rows[0]?.value ?? 0);
      }
      case AnalyticsMetric.PRESCRIPTIONS:
      case AnalyticsMetric.DISPENSATIONS: {
        const params: unknown[] = [];
        const where = this.buildWhere(DIMENSIONS[AnalyticsDimension.DCI], spec, scope, params);
        const extra =
          metric === AnalyticsMetric.DISPENSATIONS
            ? ' AND r.quantite_delivree > 0'
            : '';
        const rows = await this.exec(scope, 
          `SELECT COUNT(*)::int AS value FROM analytics.v_prescription_line r WHERE ${where}${extra}`,
          params,
        );
        return Number(rows[0]?.value ?? 0);
      }
      default:
        return null;
    }
  }

  private resolveTimeseriesPlan(metric: AnalyticsMetric): {
    descriptor: DimensionDescriptor;
    expression: string;
  } {
    switch (metric) {
      case AnalyticsMetric.EXAMS:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.EXAM_NATURE],
          expression: 'COUNT(*)::int',
        };
      case AnalyticsMetric.PRESCRIPTIONS:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.DCI],
          expression: 'COUNT(*)::int',
        };
      case AnalyticsMetric.DISPENSATIONS:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.DCI],
          expression: "COUNT(*) FILTER (WHERE r.quantite_delivree > 0)::int",
        };
      case AnalyticsMetric.AVG_LOS:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE],
          expression: 'ROUND(AVG(e.los_days)::numeric, 2)',
        };
      case AnalyticsMetric.HOSPITALIZATIONS:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE],
          expression: "COUNT(*) FILTER (WHERE e.encounter_type = 'HOSPITALIZATION')::int",
        };
      case AnalyticsMetric.PATIENTS:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE],
          expression: 'COUNT(DISTINCT e.patient_id)::int',
        };
      case AnalyticsMetric.CONSULTATIONS:
      default:
        return {
          descriptor: DIMENSIONS[AnalyticsDimension.ENCOUNTER_TYPE],
          expression: "COUNT(*) FILTER (WHERE e.encounter_type = 'CONSULTATION')::int",
        };
    }
  }

  /**
   * Construit un WHERE sûr pour une dimension :
   * 1. tenant (toujours) ; 2. périmètre départemental ; 3. période ; 4. filtres.
   */
  private buildWhere(
    descriptor: DimensionDescriptor,
    spec: AnalyticsQueryDto,
    scope: AnalyticsScope,
    params: unknown[],
  ): string {
    const alias = this.aliasOf(descriptor.from);
    const clauses: string[] = [this.bindTenant(scope, params, alias)];

    const departmentClause = this.departmentClause(scope, params, alias, spec);
    if (departmentClause) {
      clauses.push(departmentClause.replace(/^ AND /, ''));
    }

    if (spec.startDate) {
      clauses.push(`${descriptor.dateColumn} >= $${params.push(new Date(spec.startDate))}`);
    }
    if (spec.endDate) {
      clauses.push(`${descriptor.dateColumn} <= $${params.push(new Date(spec.endDate))}`);
    }

    if (descriptor.extraWhere) {
      if (
        descriptor.extraWhere.includes('is_statistically_usable') &&
        spec.includeUnmapped
      ) {
        // includeUnmapped : on n'applique pas le filtre de qualité.
      } else {
        clauses.push(descriptor.extraWhere);
      }
    }

    if (spec.encounterTypes && spec.encounterTypes.length > 0) {
      if (this.hasColumn(descriptor, 'encounter_type')) {
        clauses.push(
          `${alias}.encounter_type = ANY($${params.push(spec.encounterTypes)}::text[])`,
        );
      }
    }

    if (spec.genders && spec.genders.length > 0) {
      if (this.hasColumn(descriptor, 'gender')) {
        clauses.push(`${alias}.gender = ANY($${params.push(spec.genders)}::text[])`);
      }
    }

    const ageColumn = this.ageColumnOf(alias);
    if (ageColumn) {
      if (spec.ageMin !== undefined) {
        clauses.push(`${ageColumn} >= $${params.push(spec.ageMin)}`);
      }
      if (spec.ageMax !== undefined) {
        clauses.push(`${ageColumn} <= $${params.push(spec.ageMax)}`);
      }
    }

    if (spec.diagnosisCodes && spec.diagnosisCodes.length > 0) {
      if (this.hasColumn(descriptor, 'cim10_code')) {
        clauses.push(
          `${alias}.cim10_code = ANY($${params.push(spec.diagnosisCodes)}::text[])`,
        );
      }
    }

    if (spec.examNatures && spec.examNatures.length > 0) {
      if (this.hasColumn(descriptor, 'nature')) {
        clauses.push(
          `${alias}.nature = ANY($${params.push(spec.examNatures)}::text[])`,
        );
      }
    }

    if (spec.dci && spec.dci.length > 0) {
      if (this.hasColumn(descriptor, 'dci')) {
        clauses.push(`${alias}.dci = ANY($${params.push(spec.dci)}::text[])`);
      }
    }

    // 🔒 Cohorte consentie (interne) : filtre patients explicite et borné.
    if (spec.patientIds && spec.patientIds.length > 0) {
      clauses.push(
        `${alias}.patient_id = ANY($${params.push(spec.patientIds)}::int[])`,
      );
    }

    return clauses.join(' AND ');
  }

  private bindTenant(scope: AnalyticsScope, params: unknown[], alias: string): string {
    if (!Number.isInteger(scope.tenantId) || scope.tenantId <= 0) {
      throw new BadRequestException('Contexte tenant invalide');
    }
    return `${alias}.tenant_id = $${params.push(scope.tenantId)}`;
  }

  /**
   * Périmètre départemental. Le client ne peut que RESTREINDRE le périmètre
   * autorisé, jamais l'élargir.
   */
  private departmentClause(
    scope: AnalyticsScope,
    params: unknown[],
    alias: string,
    spec?: AnalyticsQueryDto,
  ): string {
    const allowed = scope.allowedDepartmentIds;
    let effective: number[] | null;

    if (allowed === null) {
      effective = spec?.departmentIds ?? null;
    } else {
      const requested = spec?.departmentIds;
      effective = requested
        ? requested.filter((id) => allowed.includes(id))
        : allowed;
    }

    if (effective === null) {
      return '';
    }
    if (effective.length === 0) {
      return ` AND 1 = 0`;
    }
    return ` AND ${alias}.department_id = ANY($${params.push(effective)}::int[])`;
  }

  private aliasOf(from: string): string {
    return from.trim().split(/\s+/).pop() as string;
  }

  private assertDimension(dimension: AnalyticsDimension): DimensionDescriptor {
    const descriptor = DIMENSIONS[dimension];
    if (!descriptor) {
      throw new BadRequestException('Dimension inconnue');
    }
    return descriptor;
  }

  private ageColumnOf(alias: string): string | null {
    if (alias === 'd') {
      return 'd.age_at_diagnosis';
    }
    if (alias === 'e') {
      return 'e.age_at_encounter';
    }
    return null;
  }

  private hasColumn(descriptor: DimensionDescriptor, column: string): boolean {
    const alias = this.aliasOf(descriptor.from);
    const availability: Record<string, string[]> = {
      d: ['encounter_type', 'gender', 'cim10_code', 'patient_id'],
      e: ['encounter_type', 'gender', 'patient_id'],
      x: ['nature', 'patient_id'],
      r: ['dci', 'patient_id'],
    };
    return (availability[alias] ?? []).includes(column);
  }
}
