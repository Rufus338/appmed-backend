import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateSubscriptionPlanIfMissing20240602120000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "subscription_plan" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "name" varchar(50) UNIQUE NOT NULL,
        "display_name" varchar(100) NOT NULL,
        "price_usd" decimal(10,2) NOT NULL DEFAULT 0,
        "quota_staff" int,
        "quota_patients" int,
        "quota_consultations" int,
        "quota_ia_consultation" int,
        "quota_hospitalizations" int,
        "quota_ia_hospitalisation" int,
        "feature_pharmacy" boolean NOT NULL DEFAULT false,
        "feature_schedule" boolean NOT NULL DEFAULT false,
        "feature_messaging" boolean NOT NULL DEFAULT false,
        "is_enterprise" boolean NOT NULL DEFAULT false,
        "created_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "subscription_plan";`);
  }
}
