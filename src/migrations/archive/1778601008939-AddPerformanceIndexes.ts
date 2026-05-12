import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * ✅ Phase 6 — Ajout des index de performance sur les tables à fort volume.
 *
 * ATTENTION : ce fichier a été nettoyé manuellement après génération automatique.
 * La génération automatique incluait du drift de schéma non lié aux indexes.
 * Seules les créations d'index de performance sont conservées ici.
 *
 * Tables concernées : consultation (×8), ordonnance (×5), patient (×3)
 * Total : 16 index
 */
export class AddPerformanceIndexes1778601008939 implements MigrationInterface {
  name = 'AddPerformanceIndexes1778601008939';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── consultation ────────────────────────────────────────────────────────
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_PATIENT_ID" ON "consultation" ("patientId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_USER_ID" ON "consultation" ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_MEDECIN_MEMBERSHIP" ON "consultation" ("medecinMembershipId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_DEPARTMENT_ID" ON "consultation" ("departmentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_STATUS" ON "consultation" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_CREATED_AT" ON "consultation" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_PATIENT_STATUS" ON "consultation" ("patientId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_USER_CREATED" ON "consultation" ("userId", "createdAt")`,
    );

    // ── ordonnance ───────────────────────────────────────────────────────────
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ORDONNANCE_CONSULTATION_ID" ON "ordonnance" ("consultationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ORDONNANCE_HOSPITALIZATION_ID" ON "ordonnance" ("hospitalizationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ORDONNANCE_FOLLOWUP_ID" ON "ordonnance" ("hospitalizationFollowUpId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ORDONNANCE_USER_ID" ON "ordonnance" ("userId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ORDONNANCE_CREATED_AT" ON "ordonnance" ("createdAt")`,
    );

    // ── patient ──────────────────────────────────────────────────────────────
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_STATUS" ON "patient" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CREATED_AT" ON "patient" ("createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_USER_STATUS" ON "patient" ("userId", "status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // ── patient ──────────────────────────────────────────────────────────────
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_PATIENT_USER_STATUS"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_PATIENT_CREATED_AT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_PATIENT_STATUS"`,
    );

    // ── ordonnance ───────────────────────────────────────────────────────────
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_ORDONNANCE_CREATED_AT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_ORDONNANCE_USER_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_ORDONNANCE_FOLLOWUP_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_ORDONNANCE_HOSPITALIZATION_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_ORDONNANCE_CONSULTATION_ID"`,
    );

    // ── consultation ─────────────────────────────────────────────────────────
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_USER_CREATED"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_PATIENT_STATUS"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_CREATED_AT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_STATUS"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_DEPARTMENT_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_MEDECIN_MEMBERSHIP"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_USER_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_CONSULTATION_PATIENT_ID"`,
    );
  }
}
