import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Migration: Add Soft Delete Support to Identity and StaffMembership
 * 
 * OBJECTIVES:
 * - Add deleted_at column to identity table
 * - Add deleted_at column to staff_membership table
 * - Enables RGPD-compliant soft deletes instead of hard deletes
 * - Maintains audit trail and historical data
 * 
 * DATE: 26/02/2026
 */
export class AddSoftDeleteToIdentityAndMembership1740000000000
  implements MigrationInterface
{
  name = 'AddSoftDeleteToIdentityAndMembership1740000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = async (table: string, column: string) => {
      try {
        return await queryRunner.hasColumn(table, column);
      } catch {
        return false;
      }
    };

    // ============================================
    // ÉTAPE 1: Ajouter deleted_at à identity
    // ============================================
    if (!(await hasColumn('identity', 'deleted_at'))) {
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'deleted_at',
          type: 'timestamp',
          isNullable: true,
          default: null,
          comment: 'Soft delete timestamp for RGPD compliance',
        }),
      );
    }

    // ============================================
    // ÉTAPE 2: Ajouter deleted_at à staff_membership
    // ============================================
    if (!(await hasColumn('staff_membership', 'deleted_at'))) {
      await queryRunner.addColumn(
        'staff_membership',
        new TableColumn({
          name: 'deleted_at',
          type: 'timestamp',
          isNullable: true,
          default: null,
          comment: 'Soft delete timestamp for RGPD compliance',
        }),
      );
    }

    // ============================================
    // ÉTAPE 3: Ajouter index sur deleted_at pour optimiser les queries
    // ============================================
    await queryRunner.query(
      `CREATE INDEX IDX_IDENTITY_DELETED ON identity (deleted_at);`,
    );
    await queryRunner.query(
      `CREATE INDEX IDX_STAFF_MEMBERSHIP_DELETED ON staff_membership (deleted_at);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = async (table: string, column: string) => {
      try {
        return await queryRunner.hasColumn(table, column);
      } catch {
        return false;
      }
    };

    // Drop indexes
    try {
      await queryRunner.query(`DROP INDEX IDX_IDENTITY_DELETED;`);
    } catch {
      // Index might not exist
    }

    try {
      await queryRunner.query(`DROP INDEX IDX_STAFF_MEMBERSHIP_DELETED;`);
    } catch {
      // Index might not exist
    }

    // Drop columns
    if (await hasColumn('staff_membership', 'deleted_at')) {
      await queryRunner.dropColumn('staff_membership', 'deleted_at');
    }

    if (await hasColumn('identity', 'deleted_at')) {
      await queryRunner.dropColumn('identity', 'deleted_at');
    }
  }
}
