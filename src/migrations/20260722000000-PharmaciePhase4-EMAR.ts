import { MigrationInterface, QueryRunner, Table, TableIndex, TableForeignKey } from 'typeorm';

export class PharmaciePhase4EMAR20260722000000 implements MigrationInterface {
  name = 'PharmaciePhase4EMAR20260722000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'emar_administration',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'dispensation_id', type: 'int' },
          { name: 'date_administration', type: 'timestamp' },
          { name: 'statut', type: 'varchar', length: '20', default: "'PLANIFIEE'" },
          { name: 'statut_administration', type: 'varchar', length: '20', default: "'PLANIFIEE'" },
          { name: 'quantite_administree', type: 'int' },
          { name: 'voie_administration', type: 'varchar', length: '100', isNullable: true },
          { name: 'commentaire', type: 'text', isNullable: true },
          { name: 'administre_par_membership_id', type: 'uuid', isNullable: true },
          { name: 'user_id', type: 'int' },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );

    await queryRunner.createIndex('emar_administration', new TableIndex({ name: 'IDX_emar_dispensation', columnNames: ['dispensation_id'] }));
    await queryRunner.createIndex('emar_administration', new TableIndex({ name: 'IDX_emar_date', columnNames: ['date_administration'] }));

    await queryRunner.createForeignKey('emar_administration', new TableForeignKey({
      columnNames: ['dispensation_id'], referencedTableName: 'dispensation', referencedColumnNames: ['id'], onDelete: 'RESTRICT',
    }));
    await queryRunner.createForeignKey('emar_administration', new TableForeignKey({
      columnNames: ['administre_par_membership_id'], referencedTableName: 'staff_membership', referencedColumnNames: ['id'], onDelete: 'SET NULL',
    }));
    await queryRunner.createForeignKey('emar_administration', new TableForeignKey({
      columnNames: ['user_id'], referencedTableName: 'user', referencedColumnNames: ['id'], onDelete: 'CASCADE',
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('emar_administration', true);
  }
}
