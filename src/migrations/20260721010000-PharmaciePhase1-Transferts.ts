import { MigrationInterface, QueryRunner, Table, TableColumn, TableIndex, TableForeignKey } from 'typeorm';

export class PharmaciePhase1Transferts20260721010000 implements MigrationInterface {
  name = 'PharmaciePhase1Transferts20260721010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // =====================================================
    // 1. Ajout depot_id à stock (multi-dépôt, nullable = backward compat)
    // =====================================================
    const hasDepotId = await queryRunner.hasColumn('stock', 'depot_id');
    if (!hasDepotId) {
      await queryRunner.addColumn('stock', new TableColumn({
        name: 'depot_id',
        type: 'int',
        isNullable: true,
      }));

      await queryRunner.createIndex('stock', new TableIndex({ name: 'IDX_stock_depot', columnNames: ['depot_id'] }));

      await queryRunner.createForeignKey('stock', new TableForeignKey({
        columnNames: ['depot_id'],
        referencedTableName: 'depot',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }));
    }

    // =====================================================
    // 2. Ajout lot_medicament_id à ligne_dispensation (lien lot FEFO)
    // =====================================================
    const hasLotMedId = await queryRunner.hasColumn('ligne_dispensation', 'lot_medicament_id');
    if (!hasLotMedId) {
      await queryRunner.addColumn('ligne_dispensation', new TableColumn({
        name: 'lot_medicament_id',
        type: 'int',
        isNullable: true,
      }));

      await queryRunner.createIndex('ligne_dispensation', new TableIndex({ name: 'IDX_ligne_disp_lot', columnNames: ['lot_medicament_id'] }));

      await queryRunner.createForeignKey('ligne_dispensation', new TableForeignKey({
        columnNames: ['lot_medicament_id'],
        referencedTableName: 'lot_medicament',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }));
    }

    // =====================================================
    // 3. Table transfert_stock — Transferts inter-dépôts
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'transfert_stock',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'depot_source_id', type: 'int' },
          { name: 'depot_destination_id', type: 'int' },
          { name: 'date_transfert', type: 'date' },
          { name: 'statut', type: 'varchar', length: '20', default: "'BROUILLON'" },
          { name: 'notes', type: 'text', isNullable: true },
          { name: 'cree_par_membership_id', type: 'uuid', isNullable: true },
          { name: 'valide_par_membership_id', type: 'uuid', isNullable: true },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('transfert_stock', new TableIndex({ name: 'IDX_transfert_source', columnNames: ['depot_source_id'] }));
    await queryRunner.createIndex('transfert_stock', new TableIndex({ name: 'IDX_transfert_dest', columnNames: ['depot_destination_id'] }));
    await queryRunner.createIndex('transfert_stock', new TableIndex({ name: 'IDX_transfert_user_date', columnNames: ['user_id', 'created_at'] }));

    await queryRunner.createForeignKey('transfert_stock', new TableForeignKey({
      columnNames: ['depot_source_id'], referencedTableName: 'depot', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('transfert_stock', new TableForeignKey({
      columnNames: ['depot_destination_id'], referencedTableName: 'depot', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('transfert_stock', new TableForeignKey({
      columnNames: ['cree_par_membership_id'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('transfert_stock', new TableForeignKey({
      columnNames: ['valide_par_membership_id'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('transfert_stock', new TableForeignKey({
      columnNames: ['user_id'], referencedTableName: 'user', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // =====================================================
    // 4. Rattacher les stocks existants au dépôt par défaut
    // =====================================================
    await queryRunner.query(`
      UPDATE stock s
      SET depot_id = d.id
      FROM depot d
      WHERE s.depot_id IS NULL
        AND s.user_id = d.user_id
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop transfert_stock table
    await queryRunner.dropTable('transfert_stock', true);

    // Remove FK + index + column from ligne_dispensation
    const tableLd = await queryRunner.getTable('ligne_dispensation');
    if (tableLd) {
      const fkLd = tableLd.foreignKeys.find(fk => fk.columnNames.includes('lot_medicament_id'));
      if (fkLd) await queryRunner.dropForeignKey('ligne_dispensation', fkLd);
    }
    const hasLotIdx = await queryRunner.query(
      `SELECT 1 FROM pg_indexes WHERE tablename = 'ligne_dispensation' AND indexname = 'IDX_ligne_disp_lot'`
    );
    if (hasLotIdx.length > 0) await queryRunner.dropIndex('ligne_dispensation', 'IDX_ligne_disp_lot');
    const hasLotCol = await queryRunner.hasColumn('ligne_dispensation', 'lot_medicament_id');
    if (hasLotCol) await queryRunner.dropColumn('ligne_dispensation', 'lot_medicament_id');

    // Remove FK + index + column from stock
    const tableStock = await queryRunner.getTable('stock');
    if (tableStock) {
      const fkStock = tableStock.foreignKeys.find(fk => fk.columnNames.includes('depot_id'));
      if (fkStock) await queryRunner.dropForeignKey('stock', fkStock);
    }
    const hasDepotIdx = await queryRunner.query(
      `SELECT 1 FROM pg_indexes WHERE tablename = 'stock' AND indexname = 'IDX_stock_depot'`
    );
    if (hasDepotIdx.length > 0) await queryRunner.dropIndex('stock', 'IDX_stock_depot');
    const hasDepotCol = await queryRunner.hasColumn('stock', 'depot_id');
    if (hasDepotCol) await queryRunner.dropColumn('stock', 'depot_id');
  }
}
