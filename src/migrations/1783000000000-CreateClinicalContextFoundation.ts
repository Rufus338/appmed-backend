import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClinicalContextFoundation1783000000000 implements MigrationInterface {
  name = 'CreateClinicalContextFoundation1783000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'clinical_fact_category_enum'
        ) THEN
          CREATE TYPE "public"."clinical_fact_category_enum" AS ENUM(
            'ALLERGY',
            'CHRONIC_CONDITION',
            'ANTECEDENT_MEDICAL',
            'ANTECEDENT_SURGICAL',
            'ANTECEDENT_FAMILY',
            'RISK_FACTOR',
            'ALERT'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'clinical_fact_status_enum'
        ) THEN
          CREATE TYPE "public"."clinical_fact_status_enum" AS ENUM(
            'ACTIVE',
            'PENDING_REVIEW',
            'RESOLVED',
            'SUPERSEDED',
            'ENTERED_IN_ERROR'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'clinical_fact_permanence_enum'
        ) THEN
          CREATE TYPE "public"."clinical_fact_permanence_enum" AS ENUM(
            'TRANSIENT',
            'TEMPORARY',
            'PERSISTENT',
            'PERMANENT'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'clinical_fact_source_type_enum'
        ) THEN
          CREATE TYPE "public"."clinical_fact_source_type_enum" AS ENUM(
            'PATIENT_MASTER',
            'PATIENT_MASTER_MIGRATION',
            'CONSULTATION',
            'HOSPITALIZATION_FOLLOWUP',
            'WAITING_QUEUE_TRIAGE',
            'MANUAL_ENTRY',
            'SYSTEM_DERIVED'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'observation_type_enum'
        ) THEN
          CREATE TYPE "public"."observation_type_enum" AS ENUM(
            'VITAL_SIGNS',
            'TRIAGE',
            'FOLLOWUP_NOTE',
            'CONSULTATION_SUMMARY',
            'PATIENT_STATE',
            'ALERT'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'observation_source_type_enum'
        ) THEN
          CREATE TYPE "public"."observation_source_type_enum" AS ENUM(
            'CONSULTATION',
            'HOSPITALIZATION_FOLLOWUP',
            'WAITING_QUEUE_TRIAGE',
            'MANUAL_ENTRY'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'observation_validation_status_enum'
        ) THEN
          CREATE TYPE "public"."observation_validation_status_enum" AS ENUM(
            'PROVISIONAL',
            'VALIDATED',
            'SUPERSEDED',
            'REJECTED'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'encounter_type_enum'
        ) THEN
          CREATE TYPE "public"."encounter_type_enum" AS ENUM(
            'CONSULTATION',
            'HOSPITALIZATION',
            'HOSPITALIZATION_FOLLOWUP',
            'WAITING_QUEUE',
            'MANUAL_REVIEW'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_type WHERE typname = 'clinical_criticality_level_enum'
        ) THEN
          CREATE TYPE "public"."clinical_criticality_level_enum" AS ENUM(
            'UNKNOWN',
            'LOW',
            'MODERATE',
            'HIGH',
            'CRITICAL'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "patient_clinical_fact" (
        "id" SERIAL NOT NULL,
        "patientId" integer NOT NULL,
        "tenantId" integer NOT NULL,
        "departmentId" integer,
        "category" "public"."clinical_fact_category_enum" NOT NULL,
        "subcategory" character varying(120),
        "label" character varying(255) NOT NULL,
        "normalizedKey" character varying(255) NOT NULL,
        "status" "public"."clinical_fact_status_enum" NOT NULL DEFAULT 'PENDING_REVIEW',
        "permanence" "public"."clinical_fact_permanence_enum" NOT NULL DEFAULT 'PERMANENT',
        "severity" character varying(32),
        "criticality" "public"."clinical_criticality_level_enum" NOT NULL DEFAULT 'UNKNOWN',
        "onsetDate" date,
        "resolvedAt" TIMESTAMP,
        "sourceType" "public"."clinical_fact_source_type_enum" NOT NULL,
        "sourceId" character varying(128) NOT NULL,
        "createdByMembershipId" uuid,
        "confirmedByMembershipId" uuid,
        "reviewedAt" TIMESTAMP,
        "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_patient_clinical_fact_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "clinical_observation" (
        "id" SERIAL NOT NULL,
        "patientId" integer NOT NULL,
        "tenantId" integer NOT NULL,
        "departmentId" integer,
        "encounterType" "public"."encounter_type_enum" NOT NULL,
        "encounterId" integer NOT NULL,
        "observationType" "public"."observation_type_enum" NOT NULL,
        "payload" jsonb NOT NULL,
        "sourceType" "public"."observation_source_type_enum" NOT NULL,
        "sourceId" character varying(128) NOT NULL,
        "recordedAt" TIMESTAMP NOT NULL,
        "authorMembershipId" uuid,
        "confirmedByMembershipId" uuid,
        "validationStatus" "public"."observation_validation_status_enum" NOT NULL DEFAULT 'PROVISIONAL',
        "supersedesObservationId" integer,
        "criticality" "public"."clinical_criticality_level_enum" NOT NULL DEFAULT 'UNKNOWN',
        "metadata" jsonb,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_clinical_observation_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "encounter_context_snapshot" (
        "id" SERIAL NOT NULL,
        "patientId" integer NOT NULL,
        "tenantId" integer NOT NULL,
        "departmentId" integer,
        "encounterType" "public"."encounter_type_enum" NOT NULL,
        "encounterId" integer NOT NULL,
        "snapshotJson" jsonb NOT NULL,
        "acceptedItems" jsonb,
        "rejectedItems" jsonb,
        "generatedAt" TIMESTAMP NOT NULL,
        "createdByMembershipId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_encounter_context_snapshot_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_PATIENT_CATEGORY_CREATED" ON "patient_clinical_fact" ("tenantId", "patientId", "category", "createdAt") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_PATIENT_STATUS_CREATED" ON "patient_clinical_fact" ("tenantId", "patientId", "status", "createdAt") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_NORMALIZED_STATUS" ON "patient_clinical_fact" ("tenantId", "normalizedKey", "status") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_SOURCE" ON "patient_clinical_fact" ("sourceType", "sourceId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_DEPARTMENT" ON "patient_clinical_fact" ("departmentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CLINICAL_FACT_METADATA_GIN" ON "patient_clinical_fact" USING GIN ("metadata")`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_PATIENT_TYPE_RECORDED" ON "clinical_observation" ("tenantId", "patientId", "observationType", "recordedAt") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_ENCOUNTER" ON "clinical_observation" ("encounterType", "encounterId", "recordedAt") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_SOURCE" ON "clinical_observation" ("sourceType", "sourceId", "observationType") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_VALIDATION" ON "clinical_observation" ("validationStatus") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_DEPARTMENT" ON "clinical_observation" ("departmentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_OBSERVATION_PAYLOAD_GIN" ON "clinical_observation" USING GIN ("payload")`,
    );

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_TENANT_PATIENT_CREATED" ON "encounter_context_snapshot" ("tenantId", "patientId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_ENCOUNTER" ON "encounter_context_snapshot" ("encounterType", "encounterId", "generatedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_DEPARTMENT" ON "encounter_context_snapshot" ("departmentId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_JSON_GIN" ON "encounter_context_snapshot" USING GIN ("snapshotJson")`,
    );

    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD CONSTRAINT "FK_PATIENT_CLINICAL_FACT_PATIENT"
      FOREIGN KEY ("patientId") REFERENCES "patient"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD CONSTRAINT "FK_PATIENT_CLINICAL_FACT_TENANT"
      FOREIGN KEY ("tenantId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD CONSTRAINT "FK_PATIENT_CLINICAL_FACT_DEPARTMENT"
      FOREIGN KEY ("departmentId") REFERENCES "department"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD CONSTRAINT "FK_PATIENT_CLINICAL_FACT_CREATED_BY"
      FOREIGN KEY ("createdByMembershipId") REFERENCES "staff_membership"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "patient_clinical_fact"
      ADD CONSTRAINT "FK_PATIENT_CLINICAL_FACT_CONFIRMED_BY"
      FOREIGN KEY ("confirmedByMembershipId") REFERENCES "staff_membership"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD CONSTRAINT "FK_CLINICAL_OBSERVATION_PATIENT"
      FOREIGN KEY ("patientId") REFERENCES "patient"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD CONSTRAINT "FK_CLINICAL_OBSERVATION_TENANT"
      FOREIGN KEY ("tenantId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD CONSTRAINT "FK_CLINICAL_OBSERVATION_DEPARTMENT"
      FOREIGN KEY ("departmentId") REFERENCES "department"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD CONSTRAINT "FK_CLINICAL_OBSERVATION_AUTHOR"
      FOREIGN KEY ("authorMembershipId") REFERENCES "staff_membership"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD CONSTRAINT "FK_CLINICAL_OBSERVATION_CONFIRMED_BY"
      FOREIGN KEY ("confirmedByMembershipId") REFERENCES "staff_membership"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "clinical_observation"
      ADD CONSTRAINT "FK_CLINICAL_OBSERVATION_SUPERSEDES"
      FOREIGN KEY ("supersedesObservationId") REFERENCES "clinical_observation"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      ALTER TABLE "encounter_context_snapshot"
      ADD CONSTRAINT "FK_ENCOUNTER_CONTEXT_SNAPSHOT_PATIENT"
      FOREIGN KEY ("patientId") REFERENCES "patient"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "encounter_context_snapshot"
      ADD CONSTRAINT "FK_ENCOUNTER_CONTEXT_SNAPSHOT_TENANT"
      FOREIGN KEY ("tenantId") REFERENCES "user"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "encounter_context_snapshot"
      ADD CONSTRAINT "FK_ENCOUNTER_CONTEXT_SNAPSHOT_DEPARTMENT"
      FOREIGN KEY ("departmentId") REFERENCES "department"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "encounter_context_snapshot"
      ADD CONSTRAINT "FK_ENCOUNTER_CONTEXT_SNAPSHOT_CREATED_BY"
      FOREIGN KEY ("createdByMembershipId") REFERENCES "staff_membership"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "encounter_context_snapshot" DROP CONSTRAINT IF EXISTS "FK_ENCOUNTER_CONTEXT_SNAPSHOT_CREATED_BY"`,
    );
    await queryRunner.query(
      `ALTER TABLE "encounter_context_snapshot" DROP CONSTRAINT IF EXISTS "FK_ENCOUNTER_CONTEXT_SNAPSHOT_DEPARTMENT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "encounter_context_snapshot" DROP CONSTRAINT IF EXISTS "FK_ENCOUNTER_CONTEXT_SNAPSHOT_TENANT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "encounter_context_snapshot" DROP CONSTRAINT IF EXISTS "FK_ENCOUNTER_CONTEXT_SNAPSHOT_PATIENT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP CONSTRAINT IF EXISTS "FK_CLINICAL_OBSERVATION_SUPERSEDES"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP CONSTRAINT IF EXISTS "FK_CLINICAL_OBSERVATION_CONFIRMED_BY"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP CONSTRAINT IF EXISTS "FK_CLINICAL_OBSERVATION_AUTHOR"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP CONSTRAINT IF EXISTS "FK_CLINICAL_OBSERVATION_DEPARTMENT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP CONSTRAINT IF EXISTS "FK_CLINICAL_OBSERVATION_TENANT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "clinical_observation" DROP CONSTRAINT IF EXISTS "FK_CLINICAL_OBSERVATION_PATIENT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP CONSTRAINT IF EXISTS "FK_PATIENT_CLINICAL_FACT_CONFIRMED_BY"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP CONSTRAINT IF EXISTS "FK_PATIENT_CLINICAL_FACT_CREATED_BY"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP CONSTRAINT IF EXISTS "FK_PATIENT_CLINICAL_FACT_DEPARTMENT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP CONSTRAINT IF EXISTS "FK_PATIENT_CLINICAL_FACT_TENANT"`,
    );
    await queryRunner.query(
      `ALTER TABLE "patient_clinical_fact" DROP CONSTRAINT IF EXISTS "FK_PATIENT_CLINICAL_FACT_PATIENT"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_JSON_GIN"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_DEPARTMENT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_ENCOUNTER"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_ENCOUNTER_CONTEXT_SNAPSHOT_TENANT_PATIENT_CREATED"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_PAYLOAD_GIN"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_DEPARTMENT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_VALIDATION"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_SOURCE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_ENCOUNTER"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CLINICAL_OBSERVATION_TENANT_PATIENT_TYPE_RECORDED"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_METADATA_GIN"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_DEPARTMENT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_SOURCE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_NORMALIZED_STATUS"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_PATIENT_STATUS_CREATED"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_PATIENT_CLINICAL_FACT_TENANT_PATIENT_CATEGORY_CREATED"`,
    );

    await queryRunner.query(
      `DROP TABLE IF EXISTS "encounter_context_snapshot"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "clinical_observation"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "patient_clinical_fact"`);

    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."clinical_criticality_level_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."encounter_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."observation_validation_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."observation_source_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."observation_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."clinical_fact_source_type_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."clinical_fact_permanence_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."clinical_fact_status_enum"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."clinical_fact_category_enum"`,
    );
  }
}
