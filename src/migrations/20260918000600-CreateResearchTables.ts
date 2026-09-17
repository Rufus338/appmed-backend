import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🔬 Tables du module Recherche — **strictement par hôpital**.
 *
 * - `research_study` : étude déclarée, `tenantId` immuable, `containsDirectIdentifiers`
 *   contraint à `false` (garde-fou base de données) ;
 * - `research_study_run` : exécutions et agrégats ;
 * - `research_study_export` : exports CSV (agrégés au MVP) ;
 * - `research_access_log` : chaîne de hachage d'accès (intégrité vérifiable).
 *
 * Purement additif. Aucune table OLTP n'est touchée.
 */
export class CreateResearchTables20260918000600 implements MigrationInterface {
  name = 'CreateResearchTables20260918000600';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.createEnums(queryRunner);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "research_study" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenantId" integer NOT NULL,
        "title" character varying(255) NOT NULL,
        "objective" text NOT NULL,
        "protocolReference" character varying(255),
        "spec" jsonb NOT NULL,
        "status" "research_study_status_enum" NOT NULL DEFAULT 'DRAFT',
        "containsDirectIdentifiers" boolean NOT NULL DEFAULT false,
        "createdByMembershipId" uuid NOT NULL,
        "submittedAt" TIMESTAMP,
        "approvedAt" TIMESTAMP,
        "approvedByMembershipId" uuid,
        "rejectedAt" TIMESTAMP,
        "rejectionReason" text,
        "activatedAt" TIMESTAMP,
        "closedAt" TIMESTAMP,
        "revokedAt" TIMESTAMP,
        "expiresAt" TIMESTAMP,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP,
        CONSTRAINT "PK_research_study_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_research_study_no_direct_identifiers"
          CHECK ("containsDirectIdentifiers" = false),
        CONSTRAINT "FK_research_study_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_research_study_creator"
          FOREIGN KEY ("createdByMembershipId") REFERENCES "staff_membership"("id")
          ON DELETE NO ACTION ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "research_study_run" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "studyId" uuid NOT NULL,
        "tenantId" integer NOT NULL,
        "status" "research_run_status_enum" NOT NULL DEFAULT 'PENDING',
        "specHash" character varying(64) NOT NULL,
        "cohortSize" integer NOT NULL DEFAULT 0,
        "includedCount" integer NOT NULL DEFAULT 0,
        "excludedCount" integer NOT NULL DEFAULT 0,
        "result" jsonb,
        "error" text,
        "startedAt" TIMESTAMP,
        "completedAt" TIMESTAMP,
        "executedByMembershipId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_research_study_run_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_research_run_study"
          FOREIGN KEY ("studyId") REFERENCES "research_study"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_research_run_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "research_study_export" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "studyId" uuid NOT NULL,
        "runId" uuid,
        "tenantId" integer NOT NULL,
        "level" "research_export_level_enum" NOT NULL DEFAULT 'AGGREGATED_ONLY',
        "format" "research_export_format_enum" NOT NULL DEFAULT 'CSV',
        "status" "research_export_status_enum" NOT NULL DEFAULT 'PENDING',
        "rowCount" integer NOT NULL DEFAULT 0,
        "contentHash" character varying(64),
        "content" text,
        "pseudonymizationSaltVersion" character varying(20),
        "exportedByMembershipId" uuid NOT NULL,
        "expiresAt" TIMESTAMP,
        "error" text,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_research_study_export_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_research_export_study"
          FOREIGN KEY ("studyId") REFERENCES "research_study"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_research_export_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "research_access_log" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "tenantId" integer NOT NULL,
        "studyId" uuid,
        "membershipId" uuid,
        "action" "research_access_action_enum" NOT NULL,
        "metadata" jsonb,
        "previousHash" character varying(64),
        "chainHash" character varying(64) NOT NULL,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_research_access_log_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_research_access_tenant"
          FOREIGN KEY ("tenantId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_research_access_study"
          FOREIGN KEY ("studyId") REFERENCES "research_study"("id")
          ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_STUDY_TENANT_STATUS" ON "research_study" ("tenantId", "status")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_STUDY_TENANT_CREATED" ON "research_study" ("tenantId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_RUN_TENANT_STUDY" ON "research_study_run" ("tenantId", "studyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_RUN_STUDY_CREATED" ON "research_study_run" ("studyId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_EXPORT_TENANT_STUDY" ON "research_study_export" ("tenantId", "studyId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_EXPORT_STUDY_CREATED" ON "research_study_export" ("studyId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_ACCESS_TENANT_CREATED" ON "research_access_log" ("tenantId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_RESEARCH_ACCESS_STUDY_CREATED" ON "research_access_log" ("studyId", "createdAt")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Non destructif : on ne supprime que des tables vides.
    for (const table of [
      'research_access_log',
      'research_study_export',
      'research_study_run',
      'research_study',
    ]) {
      const rows: Array<{ count: string }> = await queryRunner.query(
        `SELECT COUNT(*)::text AS count FROM "${table}"`,
      );
      if (Number(rows?.[0]?.count ?? '0') > 0) {
        return;
      }
    }

    await queryRunner.query(`DROP TABLE IF EXISTS "research_access_log"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "research_study_export"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "research_study_run"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "research_study"`);

    for (const type of [
      'research_access_action_enum',
      'research_export_status_enum',
      'research_export_format_enum',
      'research_export_level_enum',
      'research_run_status_enum',
      'research_study_status_enum',
    ]) {
      await queryRunner.query(`DROP TYPE IF EXISTS "${type}"`);
    }
  }

  private async createEnums(queryRunner: QueryRunner): Promise<void> {
    const enums: Array<{ name: string; values: string[] }> = [
      {
        name: 'research_study_status_enum',
        values: [
          'DRAFT',
          'SUBMITTED',
          'APPROVED',
          'REJECTED',
          'ACTIVE',
          'CLOSED',
          'REVOKED',
        ],
      },
      {
        name: 'research_run_status_enum',
        values: ['PENDING', 'RUNNING', 'COMPLETED', 'FAILED'],
      },
      {
        name: 'research_export_level_enum',
        values: ['AGGREGATED_ONLY', 'PSEUDONYMIZED'],
      },
      {
        name: 'research_export_format_enum',
        values: ['CSV'],
      },
      {
        name: 'research_export_status_enum',
        values: ['PENDING', 'COMPLETED', 'FAILED'],
      },
      {
        name: 'research_access_action_enum',
        values: [
          'CREATE_STUDY',
          'VIEW_STUDY',
          'UPDATE_STUDY',
          'SUBMIT_STUDY',
          'APPROVE_STUDY',
          'REJECT_STUDY',
          'ACTIVATE_STUDY',
          'RUN_STUDY',
          'EXPORT_STUDY',
          'DOWNLOAD_EXPORT',
          'CLOSE_STUDY',
          'REVOKE_STUDY',
        ],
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
