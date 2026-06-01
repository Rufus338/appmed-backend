import { MigrationInterface, QueryRunner, TableForeignKey } from 'typeorm';

export class AddFkSubscriptionPlan20240602160000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasSubscription = await queryRunner.hasTable('subscription');
    const hasPlan = await queryRunner.hasTable('subscription_plan');
    if (hasSubscription && hasPlan) {
      // Check if foreign key already exists
      const table = await queryRunner.getTable('subscription');
      const hasFk = table?.foreignKeys.some(fk => fk.columnNames.includes('plan_id'));
      if (!hasFk) {
        await queryRunner.createForeignKey('subscription', new TableForeignKey({
          columnNames: ['plan_id'],
          referencedTableName: 'subscription_plan',
          referencedColumnNames: ['id'],
          onDelete: 'SET NULL',
        }));
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('subscription');
    const foreignKey = table?.foreignKeys.find(fk => fk.columnNames.includes('plan_id'));
    if (foreignKey) {
      await queryRunner.dropForeignKey('subscription', foreignKey);
    }
  }
}
