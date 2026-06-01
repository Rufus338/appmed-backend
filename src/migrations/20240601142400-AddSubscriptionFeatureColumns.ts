import { MigrationInterface, QueryRunner, TableColumn, TableForeignKey, TableIndex } from 'typeorm';

export class AddSubscriptionFeatureColumns20240601142400 implements MigrationInterface {
  name = 'AddSubscriptionFeatureColumns20240601142400';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Add plan_id column (nullable for backward compatibility)
    await queryRunner.addColumn('subscription', new TableColumn({
      name: 'plan_id',
      type: 'int',
      isNullable: true,
    }));

    // Add foreign key linking to subscription_plan table
    const hasPlanTable = await queryRunner.hasTable('subscription_plan');
    if (hasPlanTable) {
      await queryRunner.createForeignKey('subscription', new TableForeignKey({
        columnNames: ['plan_id'],
        referencedTableName: 'subscription_plan',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      }));
    }

    // Add feature flags
    await queryRunner.addColumn('subscription', new TableColumn({
      name: 'feature_pharmacy',
      type: 'boolean',
      default: false,
    }));
    await queryRunner.addColumn('subscription', new TableColumn({
      name: 'feature_messaging',
      type: 'boolean',
      default: false,
    }));

    // Create indexes for fast lookup
    await queryRunner.createIndex('subscription', new TableIndex({
      name: 'IDX_SUBSCRIPTION_PLAN_ID',
      columnNames: ['plan_id'],
    }));
    await queryRunner.createIndex('subscription', new TableIndex({
      name: 'IDX_SUBSCRIPTION_FEATURE_PHARMACY',
      columnNames: ['feature_pharmacy'],
    }));
    await queryRunner.createIndex('subscription', new TableIndex({
      name: 'IDX_SUBSCRIPTION_FEATURE_MESSAGING',
      columnNames: ['feature_messaging'],
    }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop indexes
    await queryRunner.dropIndex('subscription', 'IDX_SUBSCRIPTION_FEATURE_MESSAGING');
    await queryRunner.dropIndex('subscription', 'IDX_SUBSCRIPTION_FEATURE_PHARMACY');
    await queryRunner.dropIndex('subscription', 'IDX_SUBSCRIPTION_PLAN_ID');

    // Drop columns
    await queryRunner.dropColumn('subscription', 'feature_messaging');
    await queryRunner.dropColumn('subscription', 'feature_pharmacy');

    // Drop foreign key and column
    const foreignKey = await queryRunner.getTable('subscription').then(t => t!.foreignKeys.find(fk => fk.columnNames.includes('plan_id')));
    if (foreignKey) await queryRunner.dropForeignKey('subscription', foreignKey);
    await queryRunner.dropColumn('subscription', 'plan_id');
  }
}
