import {
  MigrationInterface,
  QueryRunner,
  TableColumn,
  TableIndex,
} from 'typeorm';

/**
 * Reçu de paiement groupé : chaque paiement issu d'un paiement groupé partage
 * un même `groupe_id`, ce qui permet de réimprimer un reçu unique.
 */
export class AddPaiementGroupeId20260912020000 implements MigrationInterface {
  name = 'AddPaiementGroupeId20260912020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('paiement');
    if (!table) return;

    const hasColumn = table.columns.some((c) => c.name === 'groupe_id');
    if (!hasColumn) {
      await queryRunner.addColumn(
        'paiement',
        new TableColumn({
          name: 'groupe_id',
          type: 'varchar',
          length: '36',
          isNullable: true,
        }),
      );
    }

    const refreshed = await queryRunner.getTable('paiement');
    const hasIndex = refreshed?.indices.some(
      (i) => i.name === 'IDX_paiement_groupe',
    );
    if (!hasIndex) {
      await queryRunner.createIndex(
        'paiement',
        new TableIndex({
          name: 'IDX_paiement_groupe',
          columnNames: ['groupe_id'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('paiement');
    if (!table) return;
    if (table.indices.some((i) => i.name === 'IDX_paiement_groupe')) {
      await queryRunner.dropIndex('paiement', 'IDX_paiement_groupe');
    }
    if (table.columns.some((c) => c.name === 'groupe_id')) {
      await queryRunner.dropColumn('paiement', 'groupe_id');
    }
  }
}
