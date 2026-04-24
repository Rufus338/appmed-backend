import { MigrationInterface, QueryRunner } from "typeorm";

export class QuotaAndSubscriptionHardening1776871052432
  implements MigrationInterface
{
  name = 'QuotaAndSubscriptionHardening1776871052432';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Enum types for quota modules
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE t.typname = 'quota_usage_module_enum' AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."quota_usage_module_enum" AS ENUM(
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
          WHERE t.typname = 'quota_overrides_module_enum' AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."quota_overrides_module_enum" AS ENUM(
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
          WHERE t.typname = 'quota_override_logs_module_enum' AND n.nspname = 'public'
        ) THEN
          CREATE TYPE "public"."quota_override_logs_module_enum" AS ENUM(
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

    // 2) quota_usage
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quota_usage" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "module" "public"."quota_usage_module_enum" NOT NULL,
        "period_month" character varying(7) NOT NULL,
        "used_count" integer NOT NULL DEFAULT 0,
        "quota_limit" integer,
        "daily_usage" text,
        "last_increment_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_1bc1fffc9cecf83b76be9b4b51a" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_QUOTA_USAGE_USER"
      ON "quota_usage" ("user_id");
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_QUOTA_USAGE_USER_MODULE_PERIOD"
      ON "quota_usage" ("user_id", "module", "period_month");
    `);

    // 3) quota_overrides
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quota_overrides" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "module" "public"."quota_overrides_module_enum" NOT NULL,
        "override_limit" integer NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "reason" character varying(255),
        "expires_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_4b4b10160a4788e6584ee76ab11" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_QUOTA_OVERRIDE_USER"
      ON "quota_overrides" ("user_id");
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_QUOTA_OVERRIDE_USER_MODULE"
      ON "quota_overrides" ("user_id", "module");
    `);

    // 4) quota_override_logs
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "quota_override_logs" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "module" "public"."quota_override_logs_module_enum" NOT NULL,
        "old_limit" integer,
        "new_limit" integer NOT NULL,
        "reason" character varying(255),
        "changed_by" integer,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_bc5eacccd137587117102a21f26" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_QUOTA_OVERRIDE_LOG_USER"
      ON "quota_override_logs" ("user_id");
    `);

    // 5) Subscription hardening: manual provider by default
    await queryRunner.query(`
      ALTER TABLE "subscription"
      ALTER COLUMN "payment_provider"
      SET DEFAULT 'manual';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "subscription" ALTER COLUMN "payment_provider" SET DEFAULT 'stripe';`,
    );

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_QUOTA_OVERRIDE_LOG_USER"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quota_override_logs"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_QUOTA_OVERRIDE_USER_MODULE"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_QUOTA_OVERRIDE_USER"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quota_overrides"`);

    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_QUOTA_USAGE_USER_MODULE_PERIOD"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_QUOTA_USAGE_USER"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "quota_usage"`);

    await queryRunner.query(`DROP TYPE IF EXISTS "public"."quota_override_logs_module_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."quota_overrides_module_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."quota_usage_module_enum"`);
  }
}
