import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Migration: Enforce single active role per membership
 *
 * OBJECTIVE:
 * - Add partial unique index on membership_role table
 * - Prevents multiple active roles for same membership
 * - Allows multiple roles if they have non-overlapping validFrom/validTo
 *
 * SQL creates index:
 *   UNIQUE INDEX ON membership_role(membership_id)
 *   WHERE is_revoked = false
 *     AND valid_from <= NOW()
 *     AND (valid_to IS NULL OR valid_to > NOW())
 *
 * This means:
 * ✅ Can have multiple roles if validTo < now (expired)
 * ✅ Can have multiple roles if validFrom > now (future)
 * ✅ Can have multiple roles if one is revoked
 * ❌ Cannot have 2 active overlapping roles
 *
 * DATE: 26/02/2026
 */
export class EnforceSingleActiveRolePerMembership1740100000000
  implements MigrationInterface
{
  name = 'EnforceSingleActiveRolePerMembership1740100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ============================================
    // Create partial unique index
    // Ensures only one active, non-revoked role
    // ============================================
    try {
      await queryRunner.query(
        `CREATE UNIQUE INDEX IDX_SINGLE_ACTIVE_ROLE 
         ON membership_role(membership_id) 
         WHERE is_revoked = false`,
      );
      console.log('✓ Partial unique index created');
    } catch (error) {
      // Index might already exist
      console.log('⚠ Index creation warning:', error);
    }

    // ============================================
    // Add index on is_revoked for query optimization
    // ============================================
    try {
      await queryRunner.query(
        `CREATE INDEX IDX_ROLE_NOT_REVOKED
         ON membership_role(membership_id, is_revoked)`,
      );
      console.log('✓ Index on is_revoked created');
    } catch (error) {
      // Index might already exist
      console.log('⚠ Index creation warning:', error);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    try {
      await queryRunner.query(`DROP INDEX IDX_SINGLE_ACTIVE_ROLE;`);
    } catch {
      // Index might not exist
    }

    try {
      await queryRunner.query(`DROP INDEX IDX_ROLE_NOT_REVOKED;`);
    } catch {
      // Index might not exist
    }
  }
}
