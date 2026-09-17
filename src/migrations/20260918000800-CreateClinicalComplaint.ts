import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 💬 Plaintes / symptômes / signes normalisés, rattachés à un hôpital.
 *
 * Réutilise le type enum d'encounter déjà créé par `clinical_diagnosis`
 * (`diagnosis_encounter_type_enum`) : aucun doublon de nomenclature.
 * Purement additif. Le texte d'origine est conservé ; pas de versioning complet.
 */
export class CreateClinicalComplaint20260918000800
  implements MigrationInterface
{
  name = 'CreateClinicalComplaint20260918000800';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'complaint_mapping_status_enum') THEN
          CREATE TYPE "complaint_mapping_status_enum" AS ENUM (
            'MANUAL_SELECTED', 'AUTO_EXACT', 'AUTO_FUZZY', 'UNMAPPED', 'REVIEWED'
          );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'complaint_status_enum') THEN
          CREATE TYPE "complaint_status_enum" AS ENUM ('ACTIVE', 'RESOLVED', 'UNKNOWN');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "clinical_complaint" (
        "id" SERIAL NOT NULL,
        "tenantId" integer NOT NULL,
        "patientId" integer NOT NULL,
        "encounterType" "diagnosis_encounter_type_enum" NOT NULL,
        "encounterId" integer NOT NULL,
        "dictionaryId" integer,
        "nature" "complaint_nature_enum" NOT NULL DEFAULT 'PLAINTE',
        "label" character varying(255) NOT NULL,
        "normalizedKey" character varying(255) NOT NULL,
        "origin" text,
        "mappingStatus" "complaint_mapping_status_enum" NOT NULL,
        "confidence" smallint,
        "status" "complaint_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "createdByMembershipId" uuid,
        "backfillRunId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_clinical_complaint_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_clinical_complaint_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_complaint_patient"
          FOREIGN KEY ("patientId") REFERENCES "patient"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_complaint_dictionary"
          FOREIGN KEY ("dictionaryId") REFERENCES "catalogue_plainte"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_COMPLAINT_TENANT_PATIENT" ON "clinical_complaint" ("tenantId", "patientId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_COMPLAINT_TENANT_ENCOUNTER" ON "clinical_complaint" ("tenantId", "encounterType", "encounterId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_COMPLAINT_TENANT_NATURE" ON "clinical_complaint" ("tenantId", "nature")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_COMPLAINT_TENANT_DICT" ON "clinical_complaint" ("tenantId", "dictionaryId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_COMPLAINT_REVIEW" ON "clinical_complaint" ("mappingStatus") WHERE "mappingStatus" IN ('AUTO_FUZZY','UNMAPPED')`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_CLINICAL_COMPLAINT_CURRENT" ON "clinical_complaint" ("tenantId", "encounterType", "encounterId", "normalizedKey", "nature") WHERE "deletedAt" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ count: string }> = await queryRunner.query(
      `SELECT COUNT(*)::text AS count FROM "clinical_complaint"`,
    );
    if (Number(rows?.[0]?.count ?? '0') > 0) {
      return;
    }

    for (const index of [
      'UQ_CLINICAL_COMPLAINT_CURRENT',
      'IDX_CLINICAL_COMPLAINT_REVIEW',
      'IDX_CLINICAL_COMPLAINT_TENANT_DICT',
      'IDX_CLINICAL_COMPLAINT_TENANT_NATURE',
      'IDX_CLINICAL_COMPLAINT_TENANT_ENCOUNTER',
      'IDX_CLINICAL_COMPLAINT_TENANT_PATIENT',
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "clinical_complaint"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "complaint_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "complaint_mapping_status_enum"`);
  }
}
