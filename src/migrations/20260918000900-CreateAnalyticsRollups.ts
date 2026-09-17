import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 📦 Palier 2 de performance : table de rollups journaliers.
 *
 * Aucun impact tant que `ANALYTICS_ROLLUPS_ENABLED` est faux : le moteur
 * analytique continue de calculer en direct sur les vues. La table est créée
 * vide et reste inerte.
 *
 * Contrainte d'unicité volontairement complète (pas partielle) pour que
 * `ON CONFLICT (...) DO UPDATE` fonctionne.
 */
export class CreateAnalyticsRollups20260918000900 implements MigrationInterface {
  name = 'CreateAnalyticsRollups20260918000900';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS "analytics"`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "analytics"."analytics_daily_metric" (
        "id" bigserial NOT NULL,
        "tenant_id" integer NOT NULL,
        "date" date NOT NULL,
        "metric_code" character varying(50) NOT NULL,
        "dimension_hash" character varying(64) NOT NULL DEFAULT '',
        "dimension_json" jsonb,
        "dimension_type" character varying(20) NOT NULL DEFAULT 'ALL',
        "dimension_key" character varying(64),
        "value" numeric(20, 4) NOT NULL DEFAULT 0,
        "sample_count" bigint NOT NULL DEFAULT 0,
        "computed_at" timestamptz NOT NULL DEFAULT now(),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_analytics_daily_metric_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_ANALYTICS_DAILY_METRIC"
          UNIQUE ("tenant_id", "date", "metric_code", "dimension_hash")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ANALYTICS_DAILY_METRIC_TENANT_METRIC_DATE" ON "analytics"."analytics_daily_metric" ("tenant_id", "metric_code", "date")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ANALYTICS_DAILY_METRIC_TENANT_DATE" ON "analytics"."analytics_daily_metric" ("tenant_id", "date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ count: string }> = await queryRunner.query(
      `SELECT COUNT(*)::text AS count FROM "analytics"."analytics_daily_metric"`,
    );
    if (Number(rows?.[0]?.count ?? '0') > 0) {
      return;
    }
    await queryRunner.query(
      `DROP INDEX IF EXISTS "analytics"."IDX_ANALYTICS_DAILY_METRIC_TENANT_DATE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "analytics"."IDX_ANALYTICS_DAILY_METRIC_TENANT_METRIC_DATE"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "analytics"."analytics_daily_metric"`,
    );
  }
}
