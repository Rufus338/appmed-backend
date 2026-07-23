import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class PharmaciePhase5DispensationOrdonnanceExterne20260723000000 implements MigrationInterface {
  name = 'PharmaciePhase5DispensationOrdonnanceExterne20260723000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ajout colonne est_ordonnance_externe (booléen, défaut false)
    await queryRunner.addColumn(
      'dispensation',
      new TableColumn({
        name: 'est_ordonnance_externe',
        type: 'boolean',
        default: false,
        isNullable: false,
      }),
    );

    // Ajout colonne source_externe (texte nullable)
    await queryRunner.addColumn(
      'dispensation',
      new TableColumn({
        name: 'source_externe',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('dispensation', 'source_externe');
    await queryRunner.dropColumn('dispensation', 'est_ordonnance_externe');
  }
}
