import {
  MigrationInterface,
  QueryRunner,
  TableColumn,
  TableIndex,
} from 'typeorm';

/**
 * Remise groupée : chaque remise issue de la ventilation d'une remise globale
 * sur plusieurs factures partage un même `groupe_remise_id`, ce qui permet
 * d'auditer le lot et de retrouver les factures concernées.
 */
export class AddRemiseGroupeId20260912030000 implements MigrationInterface {
  name = 'AddRemiseGroupeId20260912030000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('remise');
    if (!table) return;

    if (!table.columns.some((c) => c.name === 'groupe_remise_id')) {
      await queryRunner.addColumn(
        'remise',
        new TableColumn({
          name: 'groupe_remise_id',
          type: 'varchar',
          length: '36',
          isNullable: true,
        }),
      );
    }

    const refreshed = await queryRunner.getTable('remise');
    if (!refreshed?.indices.some((i) => i.name === 'IDX_remise_groupe')) {
      await queryRunner.createIndex(
        'remise',
        new TableIndex({
          name: 'IDX_remise_groupe',
          columnNames: ['groupe_remise_id'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('remise');
    if (!table) return;
    if (table.indices.some((i) => i.name === 'IDX_remise_groupe')) {
      await queryRunner.dropIndex('remise', 'IDX_remise_groupe');
    }
    if (table.columns.some((c) => c.name === 'groupe_remise_id')) {
      await queryRunner.dropColumn('remise', 'groupe_remise_id');
    }
  }
}
