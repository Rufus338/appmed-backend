import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 💬 Ajout de `nature` au catalogue des plaintes : PLAINTE | SYMPTOME | SIGNE.
 *
 * Additif et non destructif : `DEFAULT 'PLAINTE'` rétro-remplit les 51 entrées
 * système existantes sans les réécrire ni changer leur comportement.
 */
export class AddNatureToCataloguePlainte20260918000700
  implements MigrationInterface
{
  name = 'AddNatureToCataloguePlainte20260918000700';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'complaint_nature_enum') THEN
          CREATE TYPE "complaint_nature_enum" AS ENUM ('PLAINTE', 'SYMPTOME', 'SIGNE');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(
      `ALTER TABLE "catalogue_plainte" ADD COLUMN IF NOT EXISTS "nature" "complaint_nature_enum" NOT NULL DEFAULT 'PLAINTE'`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_catalogue_plainte_nature_active" ON "catalogue_plainte" ("nature", "is_active")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_catalogue_plainte_nature_active"`,
    );
    await queryRunner.query(
      `ALTER TABLE "catalogue_plainte" DROP COLUMN IF EXISTS "nature"`,
    );
    // Le type n'est supprimé que s'il n'est plus utilisé par clinical_complaint.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE udt_name = 'complaint_nature_enum'
            AND table_name <> 'catalogue_plainte'
        ) THEN
          DROP TYPE IF EXISTS "complaint_nature_enum";
        END IF;
      END
      $$;
    `);
  }
}
