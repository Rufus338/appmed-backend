import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🖥️ ItSettings — réglages techniques par structure (mode maintenance,
 * feature flags) gérés par l'informatique de l'hôpital.
 */
export class AddItSettings20260912000000 implements MigrationInterface {
  name = 'AddItSettings20260912000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "it_setting" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "structure_id" uuid NOT NULL,
        "key" varchar(100) NOT NULL,
        "value" jsonb NOT NULL DEFAULT '{}',
        "updated_by" uuid,
        "created_at" timestamp NOT NULL DEFAULT now(),
        "updated_at" timestamp NOT NULL DEFAULT now(),
        CONSTRAINT "PK_it_setting" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_IT_SETTING_STRUCTURE_KEY" UNIQUE ("structure_id", "key")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_IT_SETTING_STRUCTURE" ON "it_setting" ("structure_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "it_setting"`);
  }
}
