-- Phase 3: Manual RLS Application Script
-- Execute this via psql or database GUI tool
--
-- ⚠️ This script should be run AFTER Phase 2 (forensic audit) is complete
-- ⚠️ In production, test in staging environment first

\echo '🔒 Phase 3: Enabling PostgreSQL Row Level Security'

-- =================================================
-- STEP 1: Create application role (if not exists)
-- =================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'mediqora_app') THEN
    -- Note: Password should be changed in production
    CREATE ROLE mediqora_app WITH LOGIN PASSWORD 'CHANGE_ME_IN_PRODUCTION_123!@#';
    RAISE NOTICE '✅ Created role mediqora_app';
  ELSE
    RAISE NOTICE '  ℹ️  Role mediqora_app already exists';
  END IF;
END
$$;

-- Grant necessary permissions
GRANT CONNECT ON DATABASE neondb TO mediqora_app;
GRANT USAGE ON SCHEMA public TO mediqora_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO mediqora_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO mediqora_app;

\echo '✅ Granted permissions to mediqora_app role'

-- =================================================
-- STEP 2: Enable RLS on core PHI tables
-- =================================================

ALTER TABLE IF EXISTS "patient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "consultation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "examens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "ordonnance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "hospitalization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS "audit_logs" ENABLE ROW LEVEL SECURITY;

\echo '✅ Enabled RLS on 6 core tables'

-- =================================================
-- STEP 3: Create RLS policies for tenant isolation
-- =================================================

-- Patient policies
DROP POLICY IF EXISTS tenant_isolation_policy ON "patient";
CREATE POLICY tenant_isolation_policy ON "patient"
FOR ALL
TO mediqora_app
USING (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
)
WITH CHECK (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
);

\echo '✅ Created RLS policy for patient table'

-- Consultation policies
DROP POLICY IF EXISTS tenant_isolation_policy ON "consultation";
CREATE POLICY tenant_isolation_policy ON "consultation"
FOR ALL
TO mediqora_app
USING (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
)
WITH CHECK (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
);

\echo '✅ Created RLS policy for consultation table'

-- Examen policies
DROP POLICY IF EXISTS tenant_isolation_policy ON "examens";
CREATE POLICY tenant_isolation_policy ON "examens"
FOR ALL
TO mediqora_app
USING (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
)
WITH CHECK (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
);

\echo '✅ Created RLS policy for examens table'

-- Ordonnance policies
DROP POLICY IF EXISTS tenant_isolation_policy ON "ordonnance";
CREATE POLICY tenant_isolation_policy ON "ordonnance"
FOR ALL
TO mediqora_app
USING (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
)
WITH CHECK (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
);

\echo '✅ Created RLS policy for ordonnance table'

-- Hospitalization policies
DROP POLICY IF EXISTS tenant_isolation_policy ON "hospitalization";
CREATE POLICY tenant_isolation_policy ON "hospitalization"
FOR ALL
TO mediqora_app
USING (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
)
WITH CHECK (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
);

\echo '✅ Created RLS policy for hospitalization table'

-- Audit logs policies (special handling for NULL userId)
DROP POLICY IF EXISTS tenant_read_policy ON "audit_logs";
DROP POLICY IF EXISTS tenant_write_policy ON "audit_logs";

CREATE POLICY tenant_read_policy ON "audit_logs"
FOR SELECT
TO mediqora_app
USING (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
  OR "userId" IS NULL
);

CREATE POLICY tenant_write_policy ON "audit_logs"
FOR INSERT
TO mediqora_app
WITH CHECK (
  "userId" = NULLIF(current_setting('app.current_tenant_id', true), '')::int
  OR "userId" IS NULL
);

\echo '✅ Created RLS policies for audit_logs table'

-- =================================================
-- STEP 4: Add table comments for documentation
-- =================================================

COMMENT ON TABLE "patient" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
COMMENT ON TABLE "consultation" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
COMMENT ON TABLE "examens" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
COMMENT ON TABLE "ordonnance" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
COMMENT ON TABLE "hospitalization" IS 'RLS enabled: Filtered by userId = app.current_tenant_id';
COMMENT ON TABLE "audit_logs" IS 'RLS enabled: Protected by tenant-aware policies, append-only enforcement';

\echo '✅ Added table comments'

-- =================================================
-- VERIFICATION QUERIES
-- =================================================

\echo ''
\echo '📊 Verification:'
\echo ''

-- List all RLS-enabled tables
\echo '  RLS-enabled tables:'
SELECT schemaname, tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
  AND rowsecurity = true
ORDER BY tablename;

-- List all policies
\echo ''
\echo '  Active RLS policies:'
SELECT schemaname, tablename, policyname, cmd, qual
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;

\echo ''
\echo '🎉 Phase 3 RLS deployment complete!'
\echo ''
\echo '⚠️  IMPORTANT: Update .env with DATABASE_USERNAME=mediqora_app for RLS enforcement'
\echo '⚠️  IMPORTANT: Implement TenantContextService to set app.current_tenant_id'
