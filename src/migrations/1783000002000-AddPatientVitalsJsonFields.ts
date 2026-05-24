import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPatientVitalsJsonFields1783000002000 implements MigrationInterface {
  name = 'AddPatientVitalsJsonFields1783000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add JSONB columns to patient to store vitals history and latest vitals (nullable)
    await queryRunner.query(`
      ALTER TABLE "patient"
      ADD COLUMN IF NOT EXISTS "vitalsHistory" jsonb;
    `);

    await queryRunner.query(`
      ALTER TABLE "patient"
      ADD COLUMN IF NOT EXISTS "latestVitals" jsonb;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "patient"
      DROP COLUMN IF EXISTS "latestVitals";
    `);

    await queryRunner.query(`
      ALTER TABLE "patient"
      DROP COLUMN IF EXISTS "vitalsHistory";
    `);
  }
}
