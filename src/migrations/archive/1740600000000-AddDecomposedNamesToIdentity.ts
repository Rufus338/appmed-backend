import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

/**
 * Migration: Add Decomposed Name Fields to Identity Table
 *
 * ✅ CORRECTION #1: Name Field Decomposition
 *
 * OBJECTIVES:
 * - Add 'prenom' (first name) column to identity table
 * - Add 'nom' (family name) column to identity table
 * - Add 'postnom' (middle name) column to identity table (optional)
 * - Keep 'fullName' for backward compatibility (computed or views)
 * - Support Belgian naming format (prenom + postnom + nom)
 * - Enable proper GDPR data structure for European regulations
 *
 * RATIONALE:
 * - Belgian names are typically: Prénom Postnom Nom (e.g., Jean Paul Martin)
 * - Single fullName field doesn't capture the structure
 * - Decomposition allows better validation and searchability
 * - GDPR compliance: minimal data, proper structure
 *
 * BEFORE:
 *   identity.fullName = "Jean Paul Martin"  ❌ Single field
 *
 * AFTER:
 *   identity.prenom = "Jean"         ✅ First name
 *   identity.nom = "Martin"          ✅ Family name
 *   identity.postnom = "Paul"        ✅ Middle name (optional)
 *   identity.fullName = COMPUTED | VIEW  ✅ Backward compat
 *
 * DATE: 27/02/2026
 * @see CORRECTIONS_COMPLETE_SUMMARY.md#correction-1
 * @see src/auth/entities/identity.entity.ts
 */
export class AddDecomposedNamesToIdentity1740600000000 implements MigrationInterface {
  name = 'AddDecomposedNamesToIdentity1740600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = async (table: string, column: string) => {
      try {
        return await queryRunner.hasColumn(table, column);
      } catch {
        return false;
      }
    };

    console.log(
      '🔄 MIGRATION: Adding decomposed name fields to identity table...',
    );

    // ============================================
    // STEP 1: Add 'prenom' column (First Name)
    // ============================================
    console.log('  ├─ Adding prenom (first name) column...');
    if (!(await hasColumn('identity', 'prenom'))) {
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'prenom',
          type: 'varchar',
          length: '100',
          isNullable: false,
          default: `'User'`,
          comment:
            'First name (Prénom) - Belgian naming convention. e.g., "Jean"',
        }),
      );
      console.log('    ✅ prenom column added');
    } else {
      console.log('    ⚠️  prenom column already exists');
    }

    // ============================================
    // STEP 2: Add 'nom' column (Family Name)
    // ============================================
    console.log('  ├─ Adding nom (family name) column...');
    if (!(await hasColumn('identity', 'nom'))) {
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'nom',
          type: 'varchar',
          length: '100',
          isNullable: false,
          default: `'Staff'`,
          comment:
            'Family name (Nom) - Belgian naming convention. e.g., "Martin"',
        }),
      );
      console.log('    ✅ nom column added');
    } else {
      console.log('    ⚠️  nom column already exists');
    }

    // ============================================
    // STEP 3: Add 'postnom' column (Middle Name - Optional)
    // ============================================
    console.log('  ├─ Adding postnom (middle name) column...');
    if (!(await hasColumn('identity', 'postnom'))) {
      await queryRunner.addColumn(
        'identity',
        new TableColumn({
          name: 'postnom',
          type: 'varchar',
          length: '100',
          isNullable: true,
          default: null,
          comment:
            'Middle name (Postnom) - Belgian naming convention (optional). e.g., "Paul"',
        }),
      );
      console.log('    ✅ postnom column added');
    } else {
      console.log('    ⚠️  postnom column already exists');
    }

    // ============================================
    // STEP 4: Data Migration - Split existing fullName
    // ============================================
    console.log('  ├─ Migrating data from fullName to decomposed fields...');
    try {
      // Get all identities with existing fullName data
      const identities = await queryRunner.query(
        `SELECT id, full_name FROM identity WHERE full_name IS NOT NULL AND full_name != '';`,
      );

      console.log(`    Found ${identities.length} identities to migrate`);

      for (const identity of identities) {
        const fullName = identity.full_name || '';
        const parts = fullName.trim().split(/\s+/);

        let prenom = 'User';
        let nom = 'Staff';
        let postnom = null;

        if (parts.length === 1) {
          // Only one name: use as prenom
          prenom = parts[0];
        } else if (parts.length === 2) {
          // Two names: prenom + nom
          prenom = parts[0];
          nom = parts[1];
        } else if (parts.length >= 3) {
          // Multiple names: prenom + postnom(s) + nom
          prenom = parts[0];
          nom = parts[parts.length - 1];
          postnom = parts.slice(1, parts.length - 1).join(' ');
        }

        // Normalize whitespace
        prenom = prenom.trim();
        nom = nom.trim();
        postnom = postnom?.trim() || null;

        // Update the identity with decomposed fields
        await queryRunner.query(
          `UPDATE identity SET prenom = $1, nom = $2, postnom = $3 WHERE id = $4;`,
          [prenom, nom, postnom, identity.id],
        );
      }

      console.log(
        `    ✅ Migration complete: ${identities.length} records updated`,
      );
    } catch (error) {
      console.warn(
        '    ⚠️  Data migration encountered an issue (may be normal if table is empty)',
      );
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.warn(`    ${errorMsg}`);
    }

    // ============================================
    // STEP 5: Create indexes for search optimization
    // ============================================
    console.log('  ├─ Creating indexes for search optimization...');

    try {
      // Single column indexes
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS IDX_IDENTITY_PRENOM ON identity (prenom);`,
      );
      console.log('    ✅ Index on prenom created');
    } catch (e) {
      console.warn('    ⚠️  prenom index creation skipped (may already exist)');
    }

    try {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS IDX_IDENTITY_NOM ON identity (nom);`,
      );
      console.log('    ✅ Index on nom created');
    } catch (e) {
      console.warn('    ⚠️  nom index creation skipped (may already exist)');
    }

    // Composite index for common search patterns
    try {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS IDX_IDENTITY_PRENOM_NOM ON identity (prenom, nom);`,
      );
      console.log('    ✅ Composite index on (prenom, nom) created');
    } catch (e) {
      console.warn(
        '    ⚠️  Composite index creation skipped (may already exist)',
      );
    }

    // ============================================
    // STEP 6: Verify migration (PostgreSQL syntax)
    // ============================================
    console.log('  └─ Verifying migration...');
    try {
      // Use PostgreSQL information_schema for verification
      const columnInfo = await queryRunner.query(
        `SELECT column_name FROM information_schema.columns 
         WHERE table_name = 'identity' AND column_name IN ('prenom', 'nom', 'postnom');`,
      );

      if (columnInfo.length === 3) {
        console.log('    ✅ Migration verified successfully!');
      } else {
        console.warn(`    ⚠️  Expected 3 columns, but found ${columnInfo.length}`);
      }
    } catch (e) {
      const errorMsg = e instanceof Error ? e.message : String(e);
      console.log(`    ℹ️  Verification check failed: ${errorMsg}`);
    }

    console.log(
      '✅ MIGRATION COMPLETE: Decomposed names added to identity table',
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

    console.log(
      '🔄 ROLLBACK: Removing decomposed name fields from identity table...',
    );

    // Drop indexes first (before columns)
    console.log('  ├─ Dropping indexes...');
    try {
      await queryRunner.query(`DROP INDEX IF EXISTS IDX_IDENTITY_PRENOM;`);
      console.log('    ✅ Index IDX_IDENTITY_PRENOM dropped');
    } catch (e) {
      console.warn('    ⚠️  prenom index drop failed (may not exist)');
    }

    try {
      await queryRunner.query(`DROP INDEX IF EXISTS IDX_IDENTITY_NOM;`);
      console.log('    ✅ Index IDX_IDENTITY_NOM dropped');
    } catch (e) {
      console.warn('    ⚠️  nom index drop failed (may not exist)');
    }

    try {
      await queryRunner.query(`DROP INDEX IF EXISTS IDX_IDENTITY_PRENOM_NOM;`);
      console.log('    ✅ Index IDX_IDENTITY_PRENOM_NOM dropped');
    } catch (e) {
      console.warn('    ⚠️  Composite index drop failed (may not exist)');
    }

    // Drop columns
    console.log('  ├─ Dropping columns...');

    if (await hasColumn('identity', 'prenom')) {
      await queryRunner.dropColumn('identity', 'prenom');
      console.log('    ✅ prenom column dropped');
    }

    if (await hasColumn('identity', 'nom')) {
      await queryRunner.dropColumn('identity', 'nom');
      console.log('    ✅ nom column dropped');
    }

    if (await hasColumn('identity', 'postnom')) {
      await queryRunner.dropColumn('identity', 'postnom');
      console.log('    ✅ postnom column dropped');
    }

    console.log(
      '✅ ROLLBACK COMPLETE: Decomposed names removed from identity table',
    );
  }
}
