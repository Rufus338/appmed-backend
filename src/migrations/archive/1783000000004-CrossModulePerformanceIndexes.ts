import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cross-module performance indexes
 * Indexes are created in migration transaction mode for compatibility.
 * Run manually: npx typeorm migration:run
 */
export class CrossModulePerformanceIndexes1783000000004 implements MigrationInterface {
  name = 'CrossModulePerformanceIndexes1783000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Patient ──────────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_PATIENT_USER_ARCHIVED"
        ON "patient" ("userId", "isArchived");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_PATIENT_USER_ARCHIVED_CREATEDAT"
        ON "patient" ("userId", "isArchived", "createdAt");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_PATIENT_USER_ARCHIVED_GENDER"
        ON "patient" ("userId", "isArchived", "gender");
    `);

    // ── Consultation ─────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_USER_PATIENT"
        ON "consultation" ("userId", "patientId");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_USER_CREATEDAT"
        ON "consultation" ("userId", "createdAt");
    `);

    // ── Department ───────────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_DEPARTMENT_ISACTIVE"
        ON "department" ("isActive");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_DEPARTMENT_CODE_ISACTIVE"
        ON "department" ("code", "isActive");
    `);

    // ── Dossier Médical ───────────────────────────────────────────────────────
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_DOSSIER_USER_ARCHIVED"
        ON "dossier_medical" ("userId", "isArchived");
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_DOSSIER_PATIENT_ARCHIVED"
        ON "dossier_medical" ("patientId", "isArchived");
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DOSSIER_PATIENT_ARCHIVED";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DOSSIER_USER_ARCHIVED";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DEPARTMENT_CODE_ISACTIVE";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DEPARTMENT_ISACTIVE";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CONSULTATION_USER_CREATEDAT";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CONSULTATION_USER_PATIENT";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_USER_ARCHIVED_GENDER";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_USER_ARCHIVED_CREATEDAT";`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_USER_ARCHIVED";`,
    );
  }
}
