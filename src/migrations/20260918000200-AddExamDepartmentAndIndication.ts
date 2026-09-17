import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 🔬 Crochets analytiques sur les examens.
 *
 * Purement additif (colonnes nullable) :
 * - `examens.departmentId` : service demandeur (aujourd'hui dérivable seulement
 *   via la rencontre, imprécis pour les prescriptions externes) ;
 * - `examens.indicationDiagnosisId` : pont diagnostic normalisé → examen ;
 * - `examens.loincCode` / `catalogue_examen.loincCode` : interopérabilité LOINC,
 *   non peuplé par défaut.
 */
export class AddExamDepartmentAndIndication20260918000200
  implements MigrationInterface
{
  name = 'AddExamDepartmentAndIndication20260918000200';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "examens" ADD COLUMN IF NOT EXISTS "departmentId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "examens" ADD COLUMN IF NOT EXISTS "indicationDiagnosisId" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "examens" ADD COLUMN IF NOT EXISTS "loincCode" character varying(20)`,
    );
    await queryRunner.query(
      `ALTER TABLE "catalogue_examen" ADD COLUMN IF NOT EXISTS "loincCode" character varying(20)`,
    );

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_examens_department') THEN
          ALTER TABLE "examens"
            ADD CONSTRAINT "FK_examens_department"
            FOREIGN KEY ("departmentId") REFERENCES "department"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_examens_indication_diagnosis') THEN
          ALTER TABLE "examens"
            ADD CONSTRAINT "FK_examens_indication_diagnosis"
            FOREIGN KEY ("indicationDiagnosisId") REFERENCES "clinical_diagnosis"("id")
            ON DELETE SET NULL ON UPDATE NO ACTION;
        END IF;
      END
      $$;
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_examens_user_dateprescription" ON "examens" ("userId", "datePrescription")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_examens_user_nature_dateprescription" ON "examens" ("userId", "nature", "datePrescription")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_examens_user_daterealisation" ON "examens" ("userId", "dateRealisation")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_examens_indication_diagnosis" ON "examens" ("indicationDiagnosisId")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_examens_department_dateprescription" ON "examens" ("departmentId", "datePrescription")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const index of [
      'IDX_examens_department_dateprescription',
      'IDX_examens_indication_diagnosis',
      'IDX_examens_user_daterealisation',
      'IDX_examens_user_nature_dateprescription',
      'IDX_examens_user_dateprescription',
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
    }
    await queryRunner.query(
      `ALTER TABLE "examens" DROP CONSTRAINT IF EXISTS "FK_examens_indication_diagnosis"`,
    );
    await queryRunner.query(
      `ALTER TABLE "examens" DROP CONSTRAINT IF EXISTS "FK_examens_department"`,
    );
    await queryRunner.query(
      `ALTER TABLE "examens" DROP COLUMN IF EXISTS "loincCode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "catalogue_examen" DROP COLUMN IF EXISTS "loincCode"`,
    );
    await queryRunner.query(
      `ALTER TABLE "examens" DROP COLUMN IF EXISTS "indicationDiagnosisId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "examens" DROP COLUMN IF EXISTS "departmentId"`,
    );
  }
}
