import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class LaboImagerieAddPrixCodeDelai20260724000000 implements MigrationInterface {
  name = 'LaboImagerieAddPrixCodeDelai20260724000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('examens', [
      new TableColumn({ name: 'prix', type: 'decimal', precision: 10, scale: 2, isNullable: true }),
      new TableColumn({ name: 'code', type: 'varchar', length: '50', isNullable: true }),
      new TableColumn({ name: 'delaiEstime', type: 'varchar', length: '50', isNullable: true }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('examens', 'delaiEstime');
    await queryRunner.dropColumn('examens', 'code');
    await queryRunner.dropColumn('examens', 'prix');
  }
}
