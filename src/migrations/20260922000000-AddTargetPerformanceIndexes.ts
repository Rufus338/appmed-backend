import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🎯 Index ciblés + suppression de doublons réels.
 *
 * Contexte (base inspectée) :
 * - `examens` filtre/trie souvent par `userId` + `createdAt` ; seul
 *   `(userId, datePrescription)` existe, inutilisable pour ce tri.
 * - `hospitalization_followup` filtre `hospitalizationId` et trie `dateTime`
 *   (seuls des index mono-colonne existent).
 * - `consultation` possède DEUX index stricts identiques sur
 *   `("userId", "createdAt")` : `IDX_CONSULTATION_USER_CREATED` (déclaré dans
 *   l'entité) et `IDX_CONSULTATION_USER_CREATEDAT` (ancienne migration).
 * - `department` possède DEUX index UNIQUE sur `code` : `IDX_DEPARTMENT_CODE`
 *   (déclaré dans l'entité) et `UQ_62690f4fe31da9eb824d909285f` (généré par
 *   `@Column({ unique: true })`).
 *
 * Idempotente : `IF NOT EXISTS` / `IF EXISTS`. Aucune donnée modifiée.
 */
export class AddTargetPerformanceIndexes20260922000000
  implements MigrationInterface
{
  name = 'AddTargetPerformanceIndexes20260922000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1) Index manquants (création seulement).
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_examens_user_createdat" ON "examens" ("userId", "createdAt")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_followup_hospitalization_datetime" ON "hospitalization_followup" ("hospitalizationId", "dateTime")`,
    );

    // 2) Doublons réels (un seul exemplaire conservé : celui déclaré dans l'entité).
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_CONSULTATION_USER_CREATEDAT"`,
    );
    // `UQ_62690...` est une CONTRAINTE unique (pas un index nu) : DROP INDEX échoue.
    await queryRunner.query(
      `ALTER TABLE "department" DROP CONSTRAINT IF EXISTS "UQ_62690f4fe31da9eb824d909285f"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Restaure les doublons supprimés (idempotent).
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_CONSULTATION_USER_CREATEDAT" ON "consultation" ("userId", "createdAt")`,
    );
    // Postgres ne supporte pas ADD CONSTRAINT IF NOT EXISTS → bloc DO idempotent.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'UQ_62690f4fe31da9eb824d909285f'
        ) THEN
          ALTER TABLE "department"
            ADD CONSTRAINT "UQ_62690f4fe31da9eb824d909285f" UNIQUE ("code");
        END IF;
      END $$;
    `);

    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_followup_hospitalization_datetime"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_examens_user_createdat"`,
    );
  }
}
