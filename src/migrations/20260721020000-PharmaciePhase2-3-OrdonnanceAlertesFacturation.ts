import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class PharmaciePhase23OrdonnanceAlertesFacturation20260721020000 implements MigrationInterface {
  name = 'PharmaciePhase23OrdonnanceAlertesFacturation20260721020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // =====================================================
    // 1. Table alerte_stock — File d'alertes pharmacie
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'alerte_stock',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'type', type: 'varchar', length: '30' },
          { name: 'medicament_id', type: 'int' },
          { name: 'depot_id', type: 'int', isNullable: true },
          { name: 'message', type: 'text' },
          { name: 'acquittee', type: 'boolean', default: false },
          { name: 'acquittee_par_membership_id', type: 'uuid', isNullable: true },
          { name: 'acquittee_a', type: 'timestamp', isNullable: true },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('alerte_stock', new TableIndex({ name: 'IDX_alerte_user_acq', columnNames: ['user_id', 'acquittee'] }));
    await queryRunner.createIndex('alerte_stock', new TableIndex({ name: 'IDX_alerte_type', columnNames: ['type'] }));

    await queryRunner.createForeignKey('alerte_stock', new TableForeignKey({
      columnNames: ['medicament_id'], referencedTableName: 'medicament', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('alerte_stock', new TableForeignKey({
      columnNames: ['depot_id'], referencedTableName: 'depot', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('alerte_stock', new TableForeignKey({
      columnNames: ['acquittee_par_membership_id'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('alerte_stock', new TableForeignKey({
      columnNames: ['user_id'], referencedTableName: '"user"', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));

    // =====================================================
    // 2. Table substitution_medicament — Règles d'équivalence
    // =====================================================
    await queryRunner.createTable(
      new Table({
        name: 'substitution_medicament',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'medicament_source_id', type: 'int' },
          { name: 'medicament_cible_id', type: 'int' },
          { name: 'type', type: 'varchar', length: '30', default: "'GENERIQUE'" },
          { name: 'priorite', type: 'int', default: 1 },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('substitution_medicament', new TableIndex({ name: 'IDX_sub_source', columnNames: ['medicament_source_id'] }));
    await queryRunner.createIndex('substitution_medicament', new TableIndex({ name: 'IDX_sub_user', columnNames: ['user_id'] }));

    await queryRunner.createForeignKey('substitution_medicament', new TableForeignKey({
      columnNames: ['medicament_source_id'], referencedTableName: 'medicament', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('substitution_medicament', new TableForeignKey({
      columnNames: ['medicament_cible_id'], referencedTableName: 'medicament', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('substitution_medicament', new TableForeignKey({
      columnNames: ['user_id'], referencedTableName: '"user"', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('substitution_medicament', true);
    await queryRunner.dropTable('alerte_stock', true);
  }
}
