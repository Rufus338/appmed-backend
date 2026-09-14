import {
  MigrationInterface,
  QueryRunner,
  TableColumn,
} from 'typeorm';

/**
 * Remise ventilée par ligne de facture : permet de suivre le reste dû de
 * chaque ligne (montantTTC − montantRemise − paiements) et de n'« clôturer »
 * une ligne que lorsqu'elle est réellement soldée.
 */
export class AddLigneFactureMontantRemise20260913000000
  implements MigrationInterface
{
  name = 'AddLigneFactureMontantRemise20260913000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('ligne_facture');
    if (!table) return;
    if (!table.columns.some((c) => c.name === 'montant_remise')) {
      await queryRunner.addColumn(
        'ligne_facture',
        new TableColumn({
          name: 'montant_remise',
          type: 'decimal',
          precision: 12,
          scale: 2,
          default: 0,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('ligne_facture');
    if (!table) return;
    if (table.columns.some((c) => c.name === 'montant_remise')) {
      await queryRunner.dropColumn('ligne_facture', 'montant_remise');
    }
  }
}
