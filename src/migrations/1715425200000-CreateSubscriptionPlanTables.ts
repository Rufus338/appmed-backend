import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateSubscriptionPlanTables1715425200000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create subscription_plan table
    await queryRunner.createTable(
      new Table({
        name: 'subscription_plan',
        columns: [
          { name: 'id', type: 'int', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'name', type: 'varchar', length: '50', isUnique: true },
          { name: 'display_name', type: 'varchar', length: '100' },
          { name: 'price_usd', type: 'decimal', precision: 10, scale: 2, default: 0 },
          { name: 'quota_staff', type: 'int', isNullable: true },
          { name: 'quota_patients', type: 'int', isNullable: true },
          { name: 'quota_consultations', type: 'int', isNullable: true },
          { name: 'quota_ia_consultation', type: 'int', isNullable: true },
          { name: 'quota_hospitalizations', type: 'int', isNullable: true },
          { name: 'quota_ia_hospitalisation', type: 'int', isNullable: true },
          { name: 'feature_pharmacy', type: 'boolean', default: false },
          { name: 'feature_schedule', type: 'boolean', default: false },
          { name: 'feature_messaging', type: 'boolean', default: false },
          { name: 'is_enterprise', type: 'boolean', default: false },
          { name: 'created_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', default: 'CURRENT_TIMESTAMP', onUpdate: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    // Index on plan name
    const planIdx = await queryRunner.query(`SELECT to_regclass('public."IDX_SUBSCRIPTION_PLAN_NAME"') as name`);
    if (!planIdx?.[0]?.name) {
      await queryRunner.createIndex('subscription_plan', new TableIndex({ name: 'IDX_SUBSCRIPTION_PLAN_NAME', columnNames: ['name'] }));
    }
    // Other tables (quota extensions, usage, history) omitted for brevity – they are created in subsequent migrations if needed.
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('subscription_plan', true);
  }
}
