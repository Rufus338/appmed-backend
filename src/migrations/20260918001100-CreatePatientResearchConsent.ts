import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 📝 Consentement patient à la réutilisation des données pour la recherche.
 *
 * Purement additif. Aucune donnée clinique n'est modifiée.
 *
 * Garanties portées par la base :
 * - un seul consentement **actif** par (hôpital, patient, périmètre, étude) ;
 * - un consentement `SPECIFIC_STUDY` doit référencer une étude ;
 * - l'historique (retraits, refus) est conservé : jamais de suppression physique.
 */
export class CreatePatientResearchConsent20260918001100
  implements MigrationInterface
{
  name = 'CreatePatientResearchConsent20260918001100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'research_consent_status_enum') THEN
          CREATE TYPE "research_consent_status_enum" AS ENUM (
            'GRANTED', 'REFUSED', 'WITHDRAWN', 'EXPIRED'
          );
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'research_consent_scope_enum') THEN
          CREATE TYPE "research_consent_scope_enum" AS ENUM (
            'GENERAL_RESEARCH', 'SPECIFIC_STUDY'
          );
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "patient_research_consent" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenantId" integer NOT NULL,
        "patientId" integer NOT NULL,
        "status" "research_consent_status_enum" NOT NULL,
        "scope" "research_consent_scope_enum" NOT NULL DEFAULT 'GENERAL_RESEARCH',
        "studyId" uuid,
        "consentVersion" character varying(20) NOT NULL,
        "consentText" text,
        "evidenceReference" character varying(255),
        "grantedAt" TIMESTAMP,
        "refusedAt" TIMESTAMP,
        "withdrawnAt" TIMESTAMP,
        "withdrawalReason" text,
        "expiresAt" TIMESTAMP,
        "collectedByMembershipId" uuid,
        "notes" text,
        "supersedesConsentId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_patient_research_consent_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_patient_consent_scope_study"
          CHECK ("scope" <> 'SPECIFIC_STUDY' OR "studyId" IS NOT NULL),
        CONSTRAINT "FK_patient_consent_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_patient_consent_patient"
          FOREIGN KEY ("patientId") REFERENCES "patient"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_patient_consent_study"
          FOREIGN KEY ("studyId") REFERENCES "research_study"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CONSENT_TENANT_PATIENT" ON "patient_research_consent" ("tenantId", "patientId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CONSENT_TENANT_STATUS" ON "patient_research_consent" ("tenantId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_PATIENT_CONSENT_STUDY" ON "patient_research_consent" ("studyId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_PATIENT_CONSENT_ACTIVE" ON "patient_research_consent" ("tenantId", "patientId", "scope", "studyId") WHERE "deletedAt" IS NULL AND "status" IN ('GRANTED','REFUSED','WITHDRAWN')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: Array<{ count: string }> = await queryRunner.query(
      `SELECT COUNT(*)::text AS count FROM "patient_research_consent"`,
    );
    if (Number(rows?.[0]?.count ?? '0') > 0) {
      return;
    }

    for (const index of [
      'UQ_PATIENT_CONSENT_ACTIVE',
      'IDX_PATIENT_CONSENT_STUDY',
      'IDX_PATIENT_CONSENT_TENANT_STATUS',
      'IDX_PATIENT_CONSENT_TENANT_PATIENT',
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "patient_research_consent"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "research_consent_scope_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "research_consent_status_enum"`);
  }
}
