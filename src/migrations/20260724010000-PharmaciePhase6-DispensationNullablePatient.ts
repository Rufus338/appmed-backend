import { MigrationInterface, QueryRunner } from 'typeorm';

export class PharmaciePhase6DispensationNullablePatient20260724010000 implements MigrationInterface {
  name = 'PharmaciePhase6DispensationNullablePatient20260724010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "dispensation" ALTER COLUMN "patient_id" DROP NOT NULL;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "dispensation" ALTER COLUMN "patient_id" SET NOT NULL;`);
  }
}
