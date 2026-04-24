import { MigrationInterface, QueryRunner } from 'typeorm';

export class SubscriptionModulesAndBillingCycle1783000000000 implements MigrationInterface {
  name = 'SubscriptionModulesAndBillingCycle1783000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "subscription"
      ADD COLUMN IF NOT EXISTS "billing_cycle" character varying(16) NOT NULL DEFAULT 'monthly'
    `);

    await queryRunner.query(`
      ALTER TABLE "subscription"
      ADD COLUMN IF NOT EXISTS "modules_enabled" jsonb NOT NULL DEFAULT '{"patients": true, "consultations": true, "hospitalizations": true, "ia_consultations": true, "ia_hospitalizations": true}'::jsonb
    `);

    await queryRunner.query(`
      UPDATE "subscription"
      SET "billing_cycle" = COALESCE(NULLIF("billing_cycle", ''), 'monthly')
    `);

    await queryRunner.query(`
      UPDATE "subscription"
      SET "modules_enabled" = COALESCE(
        "modules_enabled",
        '{"patients": true, "consultations": true, "hospitalizations": true, "ia_consultations": true, "ia_hospitalizations": true}'::jsonb
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "subscription"
      DROP COLUMN IF EXISTS "modules_enabled"
    `);

    await queryRunner.query(`
      ALTER TABLE "subscription"
      DROP COLUMN IF EXISTS "billing_cycle"
    `);
  }
}
