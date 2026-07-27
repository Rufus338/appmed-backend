import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey, TableIndex } from 'typeorm';

export class AddPaiementLigneFacture20260724020000 implements MigrationInterface {
  name = 'AddPaiementLigneFacture20260724020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const paiementTable = await queryRunner.getTable('paiement');
    if (!paiementTable?.findColumnByName('ligne_facture_id')) {
      await queryRunner.addColumn(
        'paiement',
        new TableColumn({
          name: 'ligne_facture_id',
          type: 'int',
          isNullable: true,
        }),
      );
      await queryRunner.createIndex(
        'paiement',
        new TableIndex({
          name: 'IDX_paiement_ligne_facture',
          columnNames: ['ligne_facture_id'],
        }),
      );
      await queryRunner.createForeignKey(
        'paiement',
        new TableForeignKey({
          columnNames: ['ligne_facture_id'],
          referencedTableName: 'ligne_facture',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL',
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const paiementTable = await queryRunner.getTable('paiement');
    const foreignKey = paiementTable?.foreignKeys.find((key) =>
      key.columnNames.includes('ligne_facture_id'),
    );
    if (foreignKey) {
      await queryRunner.dropForeignKey('paiement', foreignKey);
    }
    const index = paiementTable?.indices.find(
      (item) => item.name === 'IDX_paiement_ligne_facture',
    );
    if (index) {
      await queryRunner.dropIndex('paiement', index);
    }
    if (paiementTable?.findColumnByName('ligne_facture_id')) {
      await queryRunner.dropColumn('paiement', 'ligne_facture_id');
    }
  }
}