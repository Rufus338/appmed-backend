import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Migration: Ajoute iaAnalysisCount et updateCount à la table consultation
 *
 * - iaAnalysisCount (int, default 0): Compteur d'analyses IA réussies (max 2)
 * - updateCount (int, default 0): Compteur de modifications effectuées (max 2)
 */
export class AddIaAnalysisCountAndUpdateCount1781500000000 implements MigrationInterface {
  name = 'AddIaAnalysisCountAndUpdateCount1781500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('consultation');
    if (!table) return;

    // 1. Ajouter iaAnalysisCount si elle n'existe pas
    const iaCol = table.columns.some((col) => col.name === 'iaAnalysisCount');
    if (!iaCol) {
      await queryRunner.addColumn(
        'consultation',
        new TableColumn({
          name: 'iaAnalysisCount',
          type: 'int',
          isNullable: false,
          default: 0,
        }),
      );
    }

    // 2. Ajouter updateCount si elle n'existe pas
    const updateCol = table.columns.some((col) => col.name === 'updateCount');
    if (!updateCol) {
      await queryRunner.addColumn(
        'consultation',
        new TableColumn({
          name: 'updateCount',
          type: 'int',
          isNullable: false,
          default: 0,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('consultation');
    if (!table) return;

    if (table.columns.some((col) => col.name === 'updateCount')) {
      await queryRunner.dropColumn('consultation', 'updateCount');
    }
    if (table.columns.some((col) => col.name === 'iaAnalysisCount')) {
      await queryRunner.dropColumn('consultation', 'iaAnalysisCount');
    }
  }
}
