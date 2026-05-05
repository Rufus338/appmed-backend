import { MigrationInterface, QueryRunner } from 'typeorm';

export class SubscriptionGrowthMetrics1783000000001 implements MigrationInterface {
  name = 'SubscriptionGrowthMetrics1783000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "notification_logs" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "type" character varying(64) NOT NULL,
        "sent_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_notification_logs_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_NOTIFICATION_LOG_USER_TYPE_SENT_AT"
      ON "notification_logs" ("user_id", "type", "sent_at")
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_metrics" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "event" character varying(64) NOT NULL,
        "metadata" jsonb,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_metrics_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_BUSINESS_METRICS_EVENT_CREATED_AT"
      ON "business_metrics" ("event", "created_at")
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_BUSINESS_METRICS_USER_CREATED_AT"
      ON "business_metrics" ("user_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_BUSINESS_METRICS_USER_CREATED_AT"
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_BUSINESS_METRICS_EVENT_CREATED_AT"
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "business_metrics"
    `);

    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_NOTIFICATION_LOG_USER_TYPE_SENT_AT"
    `);
    await queryRunner.query(`
      DROP TABLE IF EXISTS "notification_logs"
    `);
  }
}
