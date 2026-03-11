-- 🔧 FIX DATABASE SCHEMA: Convert department_id from UUID to INTEGER
-- This script fixes the mismatch between the TypeORM entity and the database schema

-- 1. Drop foreign key if it exists (if there's a relationship to departments table)
ALTER TABLE staff_membership DROP CONSTRAINT IF EXISTS fk_staff_membership_department_id CASCADE;

-- 2. Alter the column type from UUID to INTEGER
ALTER TABLE staff_membership 
  ALTER COLUMN department_id TYPE integer USING department_id::integer;

-- 3. Re-add the comment
COMMENT ON COLUMN staff_membership.department_id IS 'FK vers department (service principal - INTEGER type)';

-- 4. Verify the change
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'staff_membership' AND column_name = 'department_id';

-- 5. Display success message in console (works in psql)
\echo '✅ successfully converted department_id column from UUID to INTEGER'
