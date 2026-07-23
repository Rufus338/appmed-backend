import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class PharmaciePhase5OrdonnanceExterne20260723010000 implements MigrationInterface {
  name = 'PharmaciePhase5OrdonnanceExterne20260723010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ── Table ordonnance ─────────────────────────────────────────────────
    await queryRunner.addColumn(
      'ordonnance',
      new TableColumn({
        name: 'estExterne',
        type: 'boolean',
        default: false,
        isNullable: false,
      }),
    );

    await queryRunner.addColumn(
      'ordonnance',
      new TableColumn({
        name: 'sourceExterne',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('ordonnance', 'sourceExterne');
    await queryRunner.dropColumn('ordonnance', 'estExterne');
  }
}
