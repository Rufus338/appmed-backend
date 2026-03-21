import { MigrationInterface, QueryRunner, TableColumn, TableUnique } from 'typeorm';

/**
 * Migration: Ajoute quota_type à subscription_ia_quota
 *
 * Avant: unique sur (user_id, period_month)
 * Après: unique sur (user_id, period_month, quota_type)
 *        pour séparer les quotas IA consultation vs suivi hospitalisation
 */
export class AddQuotaTypeToSubscriptionIaQuota1781400000000 implements MigrationInterface {
  name = 'AddQuotaTypeToSubscriptionIaQuota1781400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('subscription_ia_quota');
    if (!table) return;

    // 1. Ajouter la colonne quota_type si elle n'existe pas
    const columnExists = table.columns.some((col) => col.name === 'quota_type');
    if (!columnExists) {
      await queryRunner.addColumn(
        'subscription_ia_quota',
        new TableColumn({
          name: 'quota_type',
          type: 'varchar',
          length: '20',
          isNullable: false,
          default: "'consultation'",
        }),
      );
    }

    // 2. Supprimer l'ancienne contrainte unique (user_id, period_month)
    await queryRunner.query(
      `ALTER TABLE "subscription_ia_quota" DROP CONSTRAINT IF EXISTS "UQ_SUBSCRIPTION_IA_QUOTA_USER_PERIOD"`,
    );

    // 3. Créer la nouvelle contrainte unique (user_id, period_month, quota_type)
    const constraintExists = await queryRunner.query(
      `SELECT 1 FROM information_schema.table_constraints
       WHERE table_name = 'subscription_ia_quota'
         AND constraint_name = 'UQ_SUBSCRIPTION_IA_QUOTA_USER_PERIOD_TYPE'`,
    );
    if (!constraintExists || constraintExists.length === 0) {
      await queryRunner.createUniqueConstraint(
        'subscription_ia_quota',
        new TableUnique({
          name: 'UQ_SUBSCRIPTION_IA_QUOTA_USER_PERIOD_TYPE',
          columnNames: ['user_id', 'period_month', 'quota_type'],
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const table = await queryRunner.getTable('subscription_ia_quota');
    if (!table) return;

    // 1. Supprimer la nouvelle contrainte unique
    await queryRunner.query(
      `ALTER TABLE "subscription_ia_quota" DROP CONSTRAINT IF EXISTS "UQ_SUBSCRIPTION_IA_QUOTA_USER_PERIOD_TYPE"`,
    );

    // 2. Supprimer les lignes de type 'followup' pour éviter les violations sur l'ancienne contrainte
    await queryRunner.query(
      `DELETE FROM "subscription_ia_quota" WHERE quota_type = 'followup'`,
    );

    // 3. Recréer l'ancienne contrainte unique (user_id, period_month)
    await queryRunner.createUniqueConstraint(
      'subscription_ia_quota',
      new TableUnique({
        name: 'UQ_SUBSCRIPTION_IA_QUOTA_USER_PERIOD',
        columnNames: ['user_id', 'period_month'],
      }),
    );

    // 4. Supprimer la colonne quota_type
    await queryRunner.dropColumn('subscription_ia_quota', 'quota_type');
  }
}
