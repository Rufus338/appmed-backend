import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Quota Production Hardening
 *
 * 1. Creates `idempotency_records` table with composite unique index on
 *    (user_id, idempotency_key, module) — prevents duplicate resource creation
 *    on network retries.
 *
 * 2. Adds `idx_quota_user_module_period` on quota_usage — already defined via
 *    entity decorator but ensured here for environments using migrations instead
 *    of synchronize.
 *
 * 3. Adds `idx_quota_usage_expires` on idempotency_records(expires_at) to
 *    efficiently clean up expired records via the scheduler.
 */
export class QuotaProductionHardening1782000000000 implements MigrationInterface {
  name = 'QuotaProductionHardening1782000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── 1. idempotency_records ──────────────────────────────────────────────
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = 'idempotency_records_module_enum' AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."idempotency_records_module_enum" AS ENUM(
            'patients',
            'consultations',
            'hospitalizations',
            'followups',
            'ia_consultations',
            'ia_followups'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = 'idempotency_records_status_enum' AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."idempotency_records_status_enum"
            AS ENUM('PROCESSING', 'COMPLETED');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "idempotency_records" (
        "id"               SERIAL PRIMARY KEY,
        "user_id"          INTEGER NOT NULL,
        "idempotency_key"  VARCHAR(128) NOT NULL,
        "module"           "public"."idempotency_records_module_enum" NOT NULL,
        "status"           "public"."idempotency_records_status_enum"
                             NOT NULL DEFAULT 'PROCESSING',
        "expires_at"       TIMESTAMP NOT NULL,
        "created_at"       TIMESTAMP NOT NULL DEFAULT NOW()
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_IDEMPOTENCY_USER_KEY_MODULE"
        ON "idempotency_records" ("user_id", "idempotency_key", "module");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_IDEMPOTENCY_EXPIRES_AT"
        ON "idempotency_records" ("expires_at");
    `);

    // ── 2. Ensure quota_usage composite index (idempotent) ──────────────────
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_QUOTA_USAGE_USER_MODULE_PERIOD"
        ON "quota_usage" ("user_id", "module", "period_month");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_QUOTA_USAGE_USER"
        ON "quota_usage" ("user_id");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "idempotency_records";`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."idempotency_records_module_enum";`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."idempotency_records_status_enum";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_QUOTA_USAGE_USER_MODULE_PERIOD";`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_QUOTA_USAGE_USER";`);
  }
}
