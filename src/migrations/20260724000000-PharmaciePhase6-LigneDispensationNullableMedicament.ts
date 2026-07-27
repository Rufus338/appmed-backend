import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey } from 'typeorm';

export class PharmaciePhase6LigneDispensationNullableMedicament20260724000000 implements MigrationInterface {
  name = 'PharmaciePhase6LigneDispensationNullableMedicament20260724000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Rendre medicament_id nullable
    await queryRunner.query(`
      ALTER TABLE "ligne_dispensation" ALTER COLUMN "medicament_id" DROP NOT NULL;
    `);

    // 2. Supprimer l'ancienne FK RESTRICT
    await queryRunner.query(`
      ALTER TABLE "ligne_dispensation" DROP CONSTRAINT IF EXISTS "FK_ligne_dispensation_medicament";
    `);

    // 3. Recréer la FK avec ON DELETE SET NULL
    await queryRunner.query(`
      ALTER TABLE "ligne_dispensation"
      ADD CONSTRAINT "FK_ligne_dispensation_medicament"
      FOREIGN KEY ("medicament_id") REFERENCES "medicament"("id") ON DELETE SET NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ligne_dispensation" DROP CONSTRAINT IF EXISTS "FK_ligne_dispensation_medicament";
    `);
    await queryRunner.query(`
      ALTER TABLE "ligne_dispensation"
      ADD CONSTRAINT "FK_ligne_dispensation_medicament"
      FOREIGN KEY ("medicament_id") REFERENCES "medicament"("id") ON DELETE RESTRICT;
    `);
    await queryRunner.query(`
      ALTER TABLE "ligne_dispensation" ALTER COLUMN "medicament_id" SET NOT NULL;
    `);
  }
}
