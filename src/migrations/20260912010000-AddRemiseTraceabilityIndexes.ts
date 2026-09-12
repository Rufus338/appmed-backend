import { MigrationInterface, QueryRunner, TableIndex } from 'typeorm';

/**
 * Traçabilité des remises : index pour les rapports comptables par auteur
 * et par période (qui a accordé combien de remises, quand).
 */
export class AddRemiseTraceabilityIndexes20260912010000
  implements MigrationInterface
{
  name = 'AddRemiseTraceabilityIndexes20260912010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const remiseTable = await queryRunner.getTable('remise');
    if (!remiseTable) return;

    const indexes: Array<{ name: string; columnNames: string[] }> = [
      {
        name: 'IDX_remise_accordee_par_membership_id',
        columnNames: ['accordee_par_membership_id'],
      },
      { name: 'IDX_remise_created_at', columnNames: ['createdAt'] },
    ];

    for (const idx of indexes) {
      const exists = remiseTable.indices.find((i) => i.name === idx.name);
      if (!exists) {
        await queryRunner.createIndex(
          'remise',
          new TableIndex({ name: idx.name, columnNames: idx.columnNames }),
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const remiseTable = await queryRunner.getTable('remise');
    if (!remiseTable) return;

    for (const name of [
      'IDX_remise_accordee_par_membership_id',
      'IDX_remise_created_at',
    ]) {
      const exists = remiseTable.indices.find((i) => i.name === name);
      if (exists) await queryRunner.dropIndex('remise', name);
    }
  }
}
