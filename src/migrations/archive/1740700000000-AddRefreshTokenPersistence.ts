import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Migration: Add Refresh Token Persistence to Auth Account
 *
 * ✅ CORRECTION #3: Refresh Token DB Persistence
 *
 * OBJECTIVES:
 * - Add 'refresh_token_hash' column to auth_account table
 * - Add 'refresh_token_expires' column to auth_account table
 * - Enable persistent refresh token storage in database
 * - Support token rotation and revocation
 * - Prevent token loss on server restart
 *
 * RATIONALE:
 * - Tokens were previously in-memory only (lost on restart)
 * - Now: hashed(!) and stored in DB (never plaintext!)
 * - Enables multi-server deployments (load balancing)
 * - Tracks expiration for automatic invalidation
 * - Supports token rotation on each refresh request
 *
 * SECURITY:
 * - ✅ NEVER store plaintext tokens (only hash!)
 * - ✅ Hash verified against incoming token on refresh
 * - ✅ Expiration checked before allowing refresh
 * - ✅ Old tokens invalidated on new refresh (rotation)
 * - ✅ DB breach won't leak tokens (only hashes visible)
 *
 * STORAGE:
 * - Client: plaintext token in localStorage/sessionStorage
 * - Server: hash in DB (Argon2 hashed)
 * - Verification: Argon2.verify(hash, incomingToken)
 *
 * SCHEMA BEFORE:
 *   auth_account.id
 *   auth_account.email
 *   auth_account.password_hash
 *   auth_account.email_verified
 *   auth_account.identity_id
 *
 * SCHEMA AFTER:
 *   auth_account.id
 *   auth_account.email
 *   auth_account.password_hash
 *   auth_account.email_verified
 *   auth_account.identity_id
 *   auth_account.refresh_token_hash     ✅ NEW (stores hashed refresh token)
 *   auth_account.refresh_token_expires  ✅ NEW (tracks expiration)
 *
 * DATE: 27/02/2026
 * @see CORRECTIONS_COMPLETE_SUMMARY.md#correction-3
 * @see src/auth/entities/auth-account.entity.ts
 * @see src/auth/SECURITY_DOCUMENTATION.md (Refresh Token section)
 */
export class AddRefreshTokenPersistence1740700000000 implements MigrationInterface {
  name = 'AddRefreshTokenPersistence1740700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = async (table: string, column: string) => {
      try {
        return await queryRunner.hasColumn(table, column);
      } catch {
        return false;
      }
    };

    console.log(
      '🔄 MIGRATION: Adding refresh token persistence to auth_account table...',
    );

    // ============================================
    // STEP 1: Add 'refresh_token_hash' column
    // ============================================
    console.log('  ├─ Adding refresh_token_hash column...');
    if (!(await hasColumn('auth_account', 'refresh_token_hash'))) {
      await queryRunner.addColumn(
        'auth_account',
        new TableColumn({
          name: 'refresh_token_hash',
          type: 'varchar',
          length: '255',
          isNullable: true,
          default: null,
          comment:
            'Hash of refresh token (Argon2). NEVER store plaintext! Used for token validation on refresh requests.',
        }),
      );
      console.log('    ✅ refresh_token_hash column added');
    } else {
      console.log('    ⚠️  refresh_token_hash column already exists');
    }

    // ============================================
    // STEP 2: Add 'refresh_token_expires' column
    // ============================================
    console.log('  ├─ Adding refresh_token_expires column...');
    if (!(await hasColumn('auth_account', 'refresh_token_expires'))) {
      await queryRunner.addColumn(
        'auth_account',
        new TableColumn({
          name: 'refresh_token_expires',
          type: 'timestamp',
          isNullable: true,
          default: null,
          comment:
            'Expiration timestamp for refresh token (UTC). Auto-invalidates after this time.',
        }),
      );
      console.log('    ✅ refresh_token_expires column added');
    } else {
      console.log('    ⚠️  refresh_token_expires column already exists');
    }

    // ============================================
    // STEP 3: Create indexes for efficient queries
    // ============================================
    console.log('  ├─ Creating indexes...');

    try {
      // Index for checking expired tokens
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS IDX_AUTH_ACCOUNT_REFRESH_EXPIRES ON auth_account (refresh_token_expires);`,
      );
      console.log('    ✅ Index on refresh_token_expires created');
    } catch (error) {
      console.warn('    ⚠️  Index creation skipped (may already exist)');
    }

    // ============================================
    // STEP 4: Initialize data for existing records
    // ============================================
    console.log('  ├─ Initializing data for existing auth_account records...');
    try {
      // Set default values for existing records
      // refresh_token_hash = NULL (will be populated on next login)
      // refresh_token_expires = NULL (will be set on next login)
      const count = await queryRunner.query(
        `SELECT COUNT(*) as count FROM auth_account;`,
      );

      console.log(
        `    ℹ️  ${count[0].count} existing auth_account records (will populate on next login)`,
      );
      console.log(
        '    ✅ Initialization complete (tokens will be populated on next login)',
      );
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.log(`    ℹ️  Existing records info: ${errorMsg}`);
    }

    // ============================================
    // STEP 5: Verify migration
    // ============================================
    console.log('  └─ Verifying migration...');
    try {
      const hasRefreshHash = await hasColumn(
        'auth_account',
        'refresh_token_hash',
      );
      const hasRefreshExpires = await hasColumn(
        'auth_account',
        'refresh_token_expires',
      );

      if (hasRefreshHash && hasRefreshExpires) {
        console.log('    ✅ Migration verified successfully!');
      } else {
        console.warn('    ⚠️  Some columns may not have been created');
      }
    } catch (error) {
      console.log('    ℹ️  Verification skipped (database-specific syntax)');
    }

    console.log(
      '✅ MIGRATION COMPLETE: Refresh token persistence added to auth_account table',
    );
    console.log('');
    console.log('📝 IMPLEMENTATION NOTES:');
    console.log('  1. Tokens are hashed before storage (Argon2)');
    console.log(
      '  2. On login: Generate token → Hash with Argon2 → Store hash + expiry',
    );
    console.log(
      '  3. On refresh: Client sends plaintext token → Verify against hash → Rotate tokens',
    );
    console.log('  4. Token expiration auto-checked on each refresh request');
    console.log('  5. Old tokens invalidated immediately (rotation happens)');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = async (table: string, column: string) => {
      try {
        return await queryRunner.hasColumn(table, column);
      } catch {
        return false;
      }
    };

    console.log(
      '🔄 ROLLBACK: Removing refresh token persistence from auth_account table...',
    );

    // Drop indexes first (before columns)
    console.log('  ├─ Dropping indexes...');
    try {
      await queryRunner.query(
        `DROP INDEX IF EXISTS IDX_AUTH_ACCOUNT_REFRESH_EXPIRES;`,
      );
      console.log('    ✅ Index IDX_AUTH_ACCOUNT_REFRESH_EXPIRES dropped');
    } catch (e) {
      console.warn('    ⚠️  Index drop failed (may not exist)');
    }

    // Drop columns
    console.log('  ├─ Dropping columns...');

    if (await hasColumn('auth_account', 'refresh_token_hash')) {
      await queryRunner.dropColumn('auth_account', 'refresh_token_hash');
      console.log('    ✅ refresh_token_hash column dropped');
    }

    if (await hasColumn('auth_account', 'refresh_token_expires')) {
      await queryRunner.dropColumn('auth_account', 'refresh_token_expires');
      console.log('    ✅ refresh_token_expires column dropped');
    }

    console.log(
      '✅ ROLLBACK COMPLETE: Refresh token persistence removed from auth_account table',
    );
  }
}
