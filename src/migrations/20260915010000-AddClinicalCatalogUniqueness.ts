import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🔒 Unicité des catalogues cliniques (recommandation d'intégrité).
 *
 * Objectif : rendre le seed idempotent même en multi-réplicas et empêcher
 * les doublons logiques.
 *  - catalogue_plainte : code unique par périmètre global, label normalisé unique par structure.
 *  - treatment_protocol : code unique global, nom normalisé unique par structure.
 *
 * Des déduplications défensives sont exécutées avant la création des index.
 */
export class AddClinicalCatalogUniqueness20260915010000
  implements MigrationInterface
{
  name = 'AddClinicalCatalogUniqueness20260915010000';

  private static readonly STRIP_ACCENTS =
    "translate(lower(%COL%), 'àâäáãåçèéêëìíîïñòóôöõùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy')";

  private normalize(column: string): string {
    return `regexp_replace(${AddClinicalCatalogUniqueness20260915010000.STRIP_ACCENTS.replace(
      '%COL%',
      column,
    )}, '[^a-z0-9]+', ' ', 'g')`;
  }

  public async up(queryRunner: QueryRunner): Promise<void> {
    // =========================================================
    // 1. catalogue_plainte — dédup + unicité
    // =========================================================
    await queryRunner.query(`
      DELETE FROM "catalogue_plainte" a
      USING "catalogue_plainte" b
      WHERE a.id > b.id
        AND a."userId" IS NULL AND b."userId" IS NULL
        AND a.code IS NOT NULL AND b.code IS NOT NULL
        AND a.code = b.code
    `);
    await queryRunner.query(`
      DELETE FROM "catalogue_plainte" a
      USING "catalogue_plainte" b
      WHERE a.id > b.id
        AND a."userId" IS NOT NULL AND b."userId" IS NOT NULL
        AND a."userId" = b."userId"
        AND a."label_normalise" = b."label_normalise"
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_catalogue_plainte_global_code"
      ON "catalogue_plainte" ("code")
      WHERE "userId" IS NULL AND code IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_catalogue_plainte_structure_label"
      ON "catalogue_plainte" ("userId", "label_normalise")
      WHERE "userId" IS NOT NULL
    `);

    // =========================================================
    // 2. treatment_protocol — colonne normalisée + unicité
    // =========================================================
    await queryRunner.query(
      `ALTER TABLE "treatment_protocol" ADD COLUMN IF NOT EXISTS "nom_normalise" varchar(255)`,
    );
    await queryRunner.query(`
      UPDATE "treatment_protocol"
      SET "nom_normalise" = TRIM(${this.normalize('"nom"')})
      WHERE "nom_normalise" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "treatment_protocol" ALTER COLUMN "nom_normalise" SET NOT NULL
    `);

    // Dédup
    await queryRunner.query(`
      DELETE FROM "treatment_protocol" a
      USING "treatment_protocol" b
      WHERE a.id > b.id
        AND a."userId" IS NULL AND b."userId" IS NULL
        AND a.code IS NOT NULL AND b.code IS NOT NULL
        AND a.code = b.code
    `);
    await queryRunner.query(`
      DELETE FROM "treatment_protocol" a
      USING "treatment_protocol" b
      WHERE a.id > b.id
        AND a."userId" IS NOT NULL AND b."userId" IS NOT NULL
        AND a."userId" = b."userId"
        AND a."nom_normalise" = b."nom_normalise"
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_treatment_protocol_global_code"
      ON "treatment_protocol" ("code")
      WHERE "userId" IS NULL AND code IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_treatment_protocol_structure_nom"
      ON "treatment_protocol" ("userId", "nom_normalise")
      WHERE "userId" IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_treatment_protocol_structure_nom"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_treatment_protocol_global_code"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_catalogue_plainte_structure_label"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_catalogue_plainte_global_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "treatment_protocol" DROP COLUMN IF EXISTS "nom_normalise"`,
    );
  }
}
