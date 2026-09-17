import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🩺 Table de faits diagnostique normalisée (append-only, versionnée).
 *
 * Purement additif. Aucune donnée clinique existante n'est touchée : le
 * backfill est un script séparé, non destructif et réversible par `backfillRunId`.
 */
export class CreateClinicalDiagnosis20260918000100
  implements MigrationInterface
{
  name = 'CreateClinicalDiagnosis20260918000100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.createEnums(queryRunner);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "clinical_diagnosis" (
        "id" SERIAL NOT NULL,
        "tenantId" integer NOT NULL,
        "patientId" integer NOT NULL,
        "encounterType" "diagnosis_encounter_type_enum" NOT NULL,
        "encounterId" integer NOT NULL,
        "hospitalizationId" integer,
        "dictionaryId" integer,
        "label" character varying(255) NOT NULL,
        "normalizedKey" character varying(255) NOT NULL,
        "cim10Code" character varying(10),
        "role" "diagnosis_role_enum" NOT NULL DEFAULT 'PRINCIPAL',
        "certainty" "diagnosis_certainty_enum" NOT NULL DEFAULT 'CONFIRMED',
        "clinicalStatus" "diagnosis_clinical_status_enum" NOT NULL DEFAULT 'ACTIVE',
        "recordStatus" "diagnosis_record_status_enum" NOT NULL DEFAULT 'CURRENT',
        "diagnosedAt" TIMESTAMP NOT NULL,
        "resolvedAt" TIMESTAMP,
        "departmentId" integer,
        "practitionerMembershipId" uuid,
        "criticality" "diagnosis_criticality_enum" NOT NULL DEFAULT 'UNKNOWN',
        "sourceType" "diagnosis_source_type_enum" NOT NULL DEFAULT 'MANUAL',
        "sourceId" character varying(128),
        "mappingStatus" "diagnosis_mapping_status_enum" NOT NULL,
        "confidence" smallint,
        "origin" text,
        "notes" text,
        "versionGroupId" uuid,
        "supersedesDiagnosisId" integer,
        "backfillRunId" uuid,
        "isInjectedIntoDossier" boolean NOT NULL DEFAULT false,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_clinical_diagnosis_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_clinical_diagnosis_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_diagnosis_patient"
          FOREIGN KEY ("patientId") REFERENCES "patient"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_diagnosis_hospitalization"
          FOREIGN KEY ("hospitalizationId") REFERENCES "hospitalization"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_diagnosis_dictionary"
          FOREIGN KEY ("dictionaryId") REFERENCES "diagnosis_dictionary"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_diagnosis_department"
          FOREIGN KEY ("departmentId") REFERENCES "department"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_diagnosis_practitioner"
          FOREIGN KEY ("practitionerMembershipId") REFERENCES "staff_membership"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION,
        CONSTRAINT "FK_clinical_diagnosis_supersedes"
          FOREIGN KEY ("supersedesDiagnosisId") REFERENCES "clinical_diagnosis"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_TENANT_PATIENT_DATE" ON "clinical_diagnosis" ("tenantId", "patientId", "diagnosedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_TENANT_ENCOUNTER" ON "clinical_diagnosis" ("tenantId", "encounterType", "encounterId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_TENANT_CIM10_DATE" ON "clinical_diagnosis" ("tenantId", "cim10Code", "diagnosedAt") WHERE "cim10Code" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_TENANT_DICT_DATE" ON "clinical_diagnosis" ("tenantId", "dictionaryId", "diagnosedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_TENANT_DEPT_DATE" ON "clinical_diagnosis" ("tenantId", "departmentId", "diagnosedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_TENANT_ROLE_DATE" ON "clinical_diagnosis" ("tenantId", "role", "certainty", "diagnosedAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_HOSPITALIZATION" ON "clinical_diagnosis" ("hospitalizationId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_VERSION_GROUP" ON "clinical_diagnosis" ("versionGroupId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_BACKFILL_RUN" ON "clinical_diagnosis" ("backfillRunId") WHERE "backfillRunId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CLINICAL_DIAGNOSIS_REVIEW" ON "clinical_diagnosis" ("mappingStatus") WHERE "mappingStatus" IN ('AUTO_FUZZY','UNMAPPED')`,
    );
    // Garde d'idempotence : un seul diagnostic COURANT par (rencontre, code, rôle).
    // Les versions SUPERSEDED restent autorisées (historique conservé).
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_CLINICAL_DIAGNOSIS_CURRENT_CODE" ON "clinical_diagnosis" ("tenantId", "encounterType", "encounterId", "cim10Code", "role") WHERE "deletedAt" IS NULL AND "cim10Code" IS NOT NULL AND "recordStatus" = 'CURRENT'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Non destructif : on ne supprime la table que si elle est vide.
    const rows: Array<{ count: string }> = await queryRunner.query(
      `SELECT COUNT(*)::text AS count FROM "clinical_diagnosis"`,
    );
    if (Number(rows?.[0]?.count ?? '0') > 0) {
      return;
    }

    for (const index of [
      'UQ_CLINICAL_DIAGNOSIS_CURRENT_CODE',
      'IDX_CLINICAL_DIAGNOSIS_REVIEW',
      'IDX_CLINICAL_DIAGNOSIS_BACKFILL_RUN',
      'IDX_CLINICAL_DIAGNOSIS_VERSION_GROUP',
      'IDX_CLINICAL_DIAGNOSIS_HOSPITALIZATION',
      'IDX_CLINICAL_DIAGNOSIS_TENANT_ROLE_DATE',
      'IDX_CLINICAL_DIAGNOSIS_TENANT_DEPT_DATE',
      'IDX_CLINICAL_DIAGNOSIS_TENANT_DICT_DATE',
      'IDX_CLINICAL_DIAGNOSIS_TENANT_CIM10_DATE',
      'IDX_CLINICAL_DIAGNOSIS_TENANT_ENCOUNTER',
      'IDX_CLINICAL_DIAGNOSIS_TENANT_PATIENT_DATE',
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
    }

    await queryRunner.query(`DROP TABLE IF EXISTS "clinical_diagnosis"`);

    for (const type of [
      'diagnosis_criticality_enum',
      'diagnosis_source_type_enum',
      'diagnosis_mapping_status_enum',
      'diagnosis_record_status_enum',
      'diagnosis_clinical_status_enum',
      'diagnosis_certainty_enum',
      'diagnosis_role_enum',
      'diagnosis_encounter_type_enum',
    ]) {
      await queryRunner.query(`DROP TYPE IF EXISTS "${type}"`);
    }
  }

  private async createEnums(queryRunner: QueryRunner): Promise<void> {
    const enums: Array<{ name: string; values: string[] }> = [
      {
        name: 'diagnosis_encounter_type_enum',
        values: [
          'CONSULTATION',
          'HOSPITALIZATION',
          'HOSPITALIZATION_FOLLOWUP',
          'EXAMEN',
          'ACTE_CHIRURGICAL',
          'MANUAL_REVIEW',
        ],
      },
      {
        name: 'diagnosis_role_enum',
        values: ['PRINCIPAL', 'ASSOCIE', 'COMPLICATION'],
      },
      {
        name: 'diagnosis_certainty_enum',
        values: ['SUSPECTED', 'CONFIRMED', 'RULED_OUT'],
      },
      {
        name: 'diagnosis_clinical_status_enum',
        values: ['ACTIVE', 'RESOLVED', 'UNKNOWN'],
      },
      {
        name: 'diagnosis_record_status_enum',
        values: ['CURRENT', 'SUPERSEDED', 'ENTERED_IN_ERROR'],
      },
      {
        name: 'diagnosis_mapping_status_enum',
        values: [
          'MANUAL_SELECTED',
          'AUTO_EXACT',
          'AUTO_FUZZY',
          'UNMAPPED',
          'REVIEWED',
        ],
      },
      {
        name: 'diagnosis_source_type_enum',
        values: [
          'MANUAL',
          'FORM_TEXT',
          'BACKFILL',
          'AI_SUGGESTED',
          'SYSTEM_DERIVED',
        ],
      },
      {
        name: 'diagnosis_criticality_enum',
        values: ['UNKNOWN', 'LOW', 'MODERATE', 'HIGH', 'CRITICAL'],
      },
    ];

    for (const item of enums) {
      const values = item.values.map((value) => `'${value}'`).join(', ');
      await queryRunner.query(`
        DO $$
        BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = '${item.name}') THEN
            CREATE TYPE "${item.name}" AS ENUM (${values});
          END IF;
        END
        $$;
      `);
    }
  }
}
