import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Add approval status to User entity for manual validation workflow
 *
 * Changes:
 * - Add approval_status enum column (PENDING_APPROVAL, APPROVED, REJECTED)
 * - Add approved_by (FK to user who approved/rejected)
 * - Add approved_at timestamp
 * - Add rejection_reason text
 *
 * Backward compatibility:
 * - All existing users are set to APPROVED to avoid blocking
 */
export class AddApprovalStatusToUser1784000000000 implements MigrationInterface {
  name = 'AddApprovalStatusToUser1784000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create enum type for approval status
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_approval_status_enum') THEN
          CREATE TYPE user_approval_status_enum AS ENUM ('PENDING_APPROVAL', 'APPROVED', 'REJECTED');
        END IF;
      END $$;
    `);

    // Add columns to user table
    await queryRunner.query(`
      ALTER TABLE "user"
      ADD COLUMN IF NOT EXISTS "approval_status" user_approval_status_enum DEFAULT 'APPROVED' NOT NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "user"
      ADD COLUMN IF NOT EXISTS "approved_by" integer NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "user"
      ADD COLUMN IF NOT EXISTS "approved_at" timestamp NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "user"
      ADD COLUMN IF NOT EXISTS "rejection_reason" varchar(500) NULL
    `);

    // Add foreign key constraint for approved_by
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM information_schema.table_constraints
          WHERE table_name = 'user' AND constraint_name = 'FK_user_approved_by'
        ) THEN
          ALTER TABLE "user"
          ADD CONSTRAINT "FK_user_approved_by" FOREIGN KEY ("approved_by") REFERENCES "user"("id") ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    // Set all existing users to APPROVED with current timestamp (backward compatibility)
    await queryRunner.query(`
      UPDATE "user" SET "approval_status" = 'APPROVED', "approved_at" = NOW() WHERE "approval_status" = 'APPROVED'
    `);

    // Create index on approval_status for admin queries
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_approval_status" ON "user"("approval_status")
    `);

    // Create index on approval_status + created_at for pending structures list
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_user_approval_status_created_at" ON "user"("approval_status", "createdAt" DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Remove indexes
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_approval_status_created_at"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_user_approval_status"`);

    // Remove foreign key constraint
    await queryRunner.query(`
      ALTER TABLE "user" DROP CONSTRAINT IF EXISTS "FK_user_approved_by"
    `);

    // Remove columns
    await queryRunner.query(`
      ALTER TABLE "user" DROP COLUMN IF EXISTS "rejection_reason"
    `);

    await queryRunner.query(`
      ALTER TABLE "user" DROP COLUMN IF EXISTS "approved_at"
    `);

    await queryRunner.query(`
      ALTER TABLE "user" DROP COLUMN IF EXISTS "approved_by"
    `);

    await queryRunner.query(`
      ALTER TABLE "user" DROP COLUMN IF EXISTS "approval_status"
    `);

    // Drop enum type
    await queryRunner.query(`
      DROP TYPE IF EXISTS user_approval_status_enum
    `);
  }
}
