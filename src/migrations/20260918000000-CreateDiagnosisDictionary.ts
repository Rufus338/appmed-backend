import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🧾 Référentiel diagnostique hybride (global + structure).
 *
 * Purement additif : aucune table existante n'est modifiée.
 * `userId IS NULL` = entrée système globale ; `userId = <structure>` = entrée locale.
 */
export class CreateDiagnosisDictionary20260918000000
  implements MigrationInterface
{
  name = 'CreateDiagnosisDictionary20260918000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Extension trigram pour la recherche/rapprochement flou (best-effort).
    try {
      await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    } catch {
      // Droits insuffisants : on continue, l'index flou sera simplement absent.
    }

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "diagnosis_dictionary" (
        "id" SERIAL NOT NULL,
        "code" character varying(80),
        "cim10Code" character varying(10),
        "cim10Parent" character varying(10),
        "label" character varying(255) NOT NULL,
        "labelNormalise" character varying(255) NOT NULL,
        "synonymes" jsonb,
        "categorie" character varying(100),
        "estChronique" boolean NOT NULL DEFAULT false,
        "estSurveillance" boolean NOT NULL DEFAULT false,
        "searchIndex" text NOT NULL,
        "isActive" boolean NOT NULL DEFAULT true,
        "isSystem" boolean NOT NULL DEFAULT false,
        "ordre" integer NOT NULL DEFAULT 0,
        "usageCount" integer NOT NULL DEFAULT 0,
        "referenceVersion" character varying(50),
        "source" character varying(30) NOT NULL DEFAULT 'MANUAL',
        "userId" integer,
        "createdByMembershipId" uuid,
        "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_diagnosis_dictionary_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_diagnosis_dictionary_user"
          FOREIGN KEY ("userId") REFERENCES "user"("id")
          ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_DIAGNOSIS_DICT_GLOBAL_CODE" ON "diagnosis_dictionary" ("code") WHERE "userId" IS NULL AND "code" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DIAGNOSIS_DICT_GLOBAL_CIM10" ON "diagnosis_dictionary" ("cim10Code") WHERE "userId" IS NULL AND "cim10Code" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_DIAGNOSIS_DICT_LOCAL_LABEL" ON "diagnosis_dictionary" ("userId", "labelNormalise") WHERE "userId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DIAGNOSIS_DICT_LOCAL_CIM10" ON "diagnosis_dictionary" ("userId", "cim10Code") WHERE "userId" IS NOT NULL AND "cim10Code" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DIAGNOSIS_DICT_TENANT_ACTIVE" ON "diagnosis_dictionary" ("userId", "isActive")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DIAGNOSIS_DICT_ACTIVE_CATEGORIE" ON "diagnosis_dictionary" ("isActive", "categorie")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_DIAGNOSIS_DICT_CIM10_PARENT" ON "diagnosis_dictionary" ("cim10Parent")`,
    );

    // Index GIN trigram (uniquement si l'extension est disponible).
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
          IF NOT EXISTS (
            SELECT 1 FROM pg_class WHERE relname = 'IDX_DIAGNOSIS_DICT_SEARCH_TRGM'
          ) THEN
            CREATE INDEX "IDX_DIAGNOSIS_DICT_SEARCH_TRGM"
              ON "diagnosis_dictionary"
              USING GIN ("searchIndex" gin_trgm_ops);
          END IF;
        END IF;
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Non destructif : on ne supprime la table que si elle est vide.
    const rows: Array<{ count: string }> = await queryRunner.query(
      `SELECT COUNT(*)::text AS count FROM "diagnosis_dictionary"`,
    );
    if (Number(rows?.[0]?.count ?? '0') > 0) {
      return;
    }

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DIAGNOSIS_DICT_SEARCH_TRGM"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DIAGNOSIS_DICT_CIM10_PARENT"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DIAGNOSIS_DICT_ACTIVE_CATEGORIE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DIAGNOSIS_DICT_TENANT_ACTIVE"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DIAGNOSIS_DICT_LOCAL_CIM10"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_DIAGNOSIS_DICT_LOCAL_LABEL"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_DIAGNOSIS_DICT_GLOBAL_CIM10"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_DIAGNOSIS_DICT_GLOBAL_CODE"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "diagnosis_dictionary"`);
  }
}
