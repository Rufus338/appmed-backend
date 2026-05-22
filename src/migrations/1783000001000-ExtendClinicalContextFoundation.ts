import { MigrationInterface, QueryRunner } from 'typeorm';

export class ExtendClinicalContextFoundation1783000001000 implements MigrationInterface {
  name = 'ExtendClinicalContextFoundation1783000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'clinical_fact_confidence_level_enum'
        ) THEN
          CREATE TYPE "public"."clinical_fact_confidence_level_enum" AS ENUM(
            'CONFIRMED',
            'PATIENT_REPORTED',
            'LEGACY_IMPORTED',
            'AI_SUGGESTED'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD COLUMN IF NOT EXISTS "confidenceLevel" "public"."clinical_fact_confidence_level_enum" NOT NULL DEFAULT 'LEGACY_IMPORTED'
    `);

    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD COLUMN IF NOT EXISTS "versionGroupId" uuid
    `);

    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD COLUMN IF NOT EXISTS "supersedesFactId" integer
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_NORMALIZED" ON "patient_clinical_fact" ("tenantId", "normalizedKey") WHERE "deletedAt" IS NULL`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_VERSION_GROUP" ON "patient_clinical_fact" ("versionGroupId")`,
    );

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.table_constraints
          WHERE constraint_name = 'FK_PATIENT_CLINICAL_FACT_SUPERSEDES'
        ) THEN
          ALTER TABLE "patient_clinical_fact"
          ADD CONSTRAINT "FK_PATIENT_CLINICAL_FACT_SUPERSEDES"
          FOREIGN KEY ("supersedesFactId") REFERENCES "patient_clinical_fact"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION;
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "encounter_context_snapshot"
      ADD COLUMN IF NOT EXISTS "contextVersion" character varying(64) NOT NULL DEFAULT ''
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_CONTEXT_VERSION" ON "encounter_context_snapshot" ("contextVersion")`,
    );

    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD COLUMN IF NOT EXISTS "payloadHash" character varying(128)
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_PAYLOAD_HASH" ON "clinical_observation" ("tenantId", "payloadHash") WHERE "deletedAt" IS NULL`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_VALIDATION" ON "clinical_observation" ("tenantId", "validationStatus") WHERE "deletedAt" IS NULL`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_SOURCE" ON "clinical_observation" ("tenantId", "sourceType", "sourceId") WHERE "deletedAt" IS NULL`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_PATIENT_RECORDED" ON "clinical_observation" ("tenantId", "patientId", "recordedAt") WHERE "deletedAt" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_PATIENT_RECORDED"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_SOURCE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_VALIDATION"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_PAYLOAD_HASH"`,
    );

    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP COLUMN IF EXISTS "payloadHash"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_CONTEXT_VERSION"`,
    );
    await queryRunner.query(
      `ALTER TABLE "encounter_context_snapshot" DROP COLUMN IF EXISTS "contextVersion"`,
    );

    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP CONSTRAINT IF EXISTS "FK_PATIENT_CLINICAL_FACT_SUPERSEDES"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_VERSION_GROUP"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_NORMALIZED"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP COLUMN IF EXISTS "supersedesFactId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP COLUMN IF EXISTS "versionGroupId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP COLUMN IF EXISTS "confidenceLevel"`,
    );

    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."clinical_fact_confidence_level_enum"`,
    );
  }
}
