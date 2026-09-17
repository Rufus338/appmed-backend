import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🧊 Palier 3 de performance : vues matérialisées dimensionnelles.
 *
 * Créées mais **non utilisées** tant que le moteur ne les sollicite pas
 * (`ANALYTICS_ROLLUPS_ENABLED` et palier 3 activé). Les index uniques
 * permettent un `REFRESH MATERIALIZED VIEW CONCURRENTLY` sans verrou de lecture.
 *
 * ⚠️ Les vues matérialisées portent `tenant_id` et sont rafraîchies globalement :
 * l'isolation reste garantie par le filtre applicatif, comme pour les vues simples.
 *
 * ⚠️ Fuseau : les buckets mensuels de `mv_activity_by_department` suivent le
 * fuseau de session PostgreSQL (`date_trunc`), alors que les rollups du palier 2
 * sont explicitement en UTC. Les deux MVs ne sont consommées par aucun code à ce
 * stade (palier 3) : une migration de normalisation UTC accompagnera leur mise en
 * service réelle, elle n'est pas nécessaire pour activer les rollups.
 */
export class CreateMaterializedViews20260918001000 implements MigrationInterface {
  name = 'CreateMaterializedViews20260918001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_matviews
          WHERE schemaname = 'analytics' AND matviewname = 'mv_patient_dim'
        ) THEN
          CREATE MATERIALIZED VIEW "analytics"."mv_patient_dim" AS
          SELECT
            p."userId" AS tenant_id,
            p.id AS patient_id,
            (date_part('year', age(CURRENT_DATE, p."dateOfBirth")))::int AS age,
            CASE
              WHEN p."dateOfBirth" IS NULL THEN NULL
              WHEN date_part('year', age(CURRENT_DATE, p."dateOfBirth")) < 5 THEN '0-4'
              WHEN date_part('year', age(CURRENT_DATE, p."dateOfBirth")) < 15 THEN '5-14'
              WHEN date_part('year', age(CURRENT_DATE, p."dateOfBirth")) < 25 THEN '15-24'
              WHEN date_part('year', age(CURRENT_DATE, p."dateOfBirth")) < 45 THEN '25-44'
              WHEN date_part('year', age(CURRENT_DATE, p."dateOfBirth")) < 65 THEN '45-64'
              WHEN date_part('year', age(CURRENT_DATE, p."dateOfBirth")) < 80 THEN '65-79'
              ELSE '80+'
            END AS age_band,
            p.gender AS gender,
            p."bloodType"::text AS blood_type,
            stats.first_encounter_at,
            stats.last_encounter_at,
            COALESCE(stats.encounter_count, 0)::int AS encounter_count,
            COALESCE(stats.hospitalization_count, 0)::int AS hospitalization_count
          FROM "patient" p
          LEFT JOIN LATERAL (
            SELECT MIN(e.occurred_at) AS first_encounter_at,
                   MAX(e.occurred_at) AS last_encounter_at,
                   COUNT(*)::int AS encounter_count,
                   COUNT(*) FILTER (WHERE e.encounter_type = 'HOSPITALIZATION')::int
                     AS hospitalization_count
              FROM "analytics"."v_encounter" e
             WHERE e.patient_id = p.id
          ) stats ON TRUE
          WHERE p."userId" IS NOT NULL;

          CREATE UNIQUE INDEX "UQ_MV_PATIENT_DIM_TENANT_PATIENT"
            ON "analytics"."mv_patient_dim" (tenant_id, patient_id);
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_matviews
          WHERE schemaname = 'analytics' AND matviewname = 'mv_activity_by_department'
        ) THEN
          CREATE MATERIALIZED VIEW "analytics"."mv_activity_by_department" AS
          SELECT
            e.tenant_id AS tenant_id,
            e.department_id AS department_id,
            MAX(COALESCE(e.department_name, e.department_code)) AS department_name,
            date_trunc('month', e.occurred_at)::date AS month,
            e.encounter_type AS encounter_type,
            COUNT(*)::int AS encounter_count,
            COUNT(DISTINCT e.patient_id)::int AS patient_count,
            ROUND(AVG(e.los_days)::numeric, 4) AS avg_los_days,
            SUM(e.los_days)::numeric AS los_sum,
            COUNT(e.los_days)::int AS los_sample_count
          FROM "analytics"."v_encounter" e
          WHERE e.department_id IS NOT NULL
          GROUP BY e.tenant_id, e.department_id, date_trunc('month', e.occurred_at)::date, e.encounter_type;

          CREATE UNIQUE INDEX "UQ_MV_ACTIVITY_BY_DEPT"
            ON "analytics"."mv_activity_by_department"
            (tenant_id, department_id, month, encounter_type);
        END IF;
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP MATERIALIZED VIEW IF EXISTS "analytics"."mv_activity_by_department"`,
    );
    await queryRunner.query(
      `DROP MATERIALIZED VIEW IF EXISTS "analytics"."mv_patient_dim"`,
    );
  }
}
