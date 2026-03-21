/// <reference types="node" />
import { createConnection } from 'typeorm';

/**
 * 🔧 Fix Script: Convert department_id column from UUID to INTEGER
 * This script connects to the database and executes the necessary ALTER TABLE statement
 *
 * Usage:
 *   pnpm ts-node scripts/fix-department-id-type.ts
 *
 * Or with environment variables:
 *   DATABASE_HOST=localhost DATABASE_PORT=5432 DATABASE_NAME=appmed_db \
 *   DATABASE_USERNAME=postgres DATABASE_PASSWORD=***REMOVED***
 *   pnpm ts-node scripts/fix-department-id-type.ts
 */

async function fixDepartmentIdColumn() {
  const host = process.env.DATABASE_HOST || 'localhost';
  const port = parseInt(process.env.DATABASE_PORT || '5432', 10);
  const database = process.env.DATABASE_NAME || 'appmed_db';
  const username = process.env.DATABASE_USERNAME || 'postgres';
  const password = process.env.DATABASE_PASSWORD;

  console.log(
    '\n🔍 Fixing department_id column type in staff_membership table...',
  );
  console.log(`📍 Database: ${host}:${port}/${database}\n`);

  let connection;

  try {
    // Create connection without TypeORM entities - just raw connection
    const connectionOptions: any = {
      type: 'postgres',
      host,
      port,
      database,
      username,
      synchronize: false,
      logging: false,
    };

    // Only include password if it's provided
    if (password) {
      connectionOptions.password = password;
    }

    connection = await createConnection(connectionOptions);

    console.log('✅ Connected to database\n');

    // List current status
    console.log('📋 Checking current column type...');
    const currentStatus = await connection.query(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'staff_membership' AND column_name = 'department_id';
    `);

    if (currentStatus.length === 0) {
      console.log(
        '⚠️  Column department_id not found in staff_membership table',
      );
      console.log('   Skipping fix (table may not exist yet)');
      await connection.close();
      return;
    }

    const currentType = currentStatus[0].data_type;
    console.log(`   Current type: ${currentType}`);

    if (currentType === 'integer') {
      console.log('   ✅ Column is already INTEGER - no fix needed\n');
      await connection.close();
      return;
    }

    // Execute the fix
    console.log('\n🔧 Executing fix...\n');

    await connection.query(`
      -- Drop foreign key if it exists
      ALTER TABLE staff_membership DROP CONSTRAINT IF EXISTS fk_staff_membership_department_id CASCADE;
    `);
    console.log('   ✓ Dropped foreign key constraints');

    await connection.query(`
      -- Alter the column type from UUID to INTEGER
      ALTER TABLE staff_membership 
        ALTER COLUMN department_id TYPE integer USING department_id::text::integer;
    `);
    console.log('   ✓ Converted column type from UUID to INTEGER');

    await connection.query(`
      -- Update comment
      COMMENT ON COLUMN staff_membership.department_id IS 'FK vers department (service principal - INTEGER type)';
    `);
    console.log('   ✓ Updated column comment');

    // Verify the change
    const newStatus = await connection.query(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'staff_membership' AND column_name = 'department_id';
    `);

    const newType = newStatus[0].data_type;

    console.log('\n✅ SUCCESS: Column conversion completed');
    console.log(`   New type: ${newType}`);
    console.log(
      '   The database schema now matches the TypeORM entity definition.\n',
    );
  } catch (error) {
    console.error('\n❌ ERROR: Failed to fix the column');
    console.error(
      `   ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  } finally {
    if (connection && connection.isInitialized) {
      await connection.close();
      console.log('Disconnected from database');
    }
  }
}

// Run the fix
fixDepartmentIdColumn().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
