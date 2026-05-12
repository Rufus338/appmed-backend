# Phase 3 RLS - Deployment Checklist

**Target Environment:** [ ] Test [ ] Staging [ ] Production  
**Date:** ****\_\_\_****  
**DBA/DevOps:** ****\_\_\_****  
**Approver:** ****\_\_\_****

---

## Pre-Deployment

- [ ] **1. Backup Database**

  ```bash
  pg_dump -h {host} -U {admin} -d neondb > backup-rls-$(date +%Y%m%d-%H%M).sql
  ```

  Backup Location: ******\_\_******

- [ ] **2. Verify Schema Compatibility**

  ```sql
  -- Check all tables have userId column
  SELECT table_name FROM information_schema.columns
  WHERE table_name IN ('patient','consultation','examen','ordonnance','hospitalization','audit_logs')
    AND column_name LIKE '%user%'
  GROUP BY table_name
  HAVING COUNT(*) > 0;
  ```

  Expected: 6 tables  
  Result: **\_** tables ✓/✗

- [ ] **3. Verify PostgreSQL Version**

  ```sql
  SHOW server_version;
  ```

  Expected: >= 9.6 (for RLS + current_setting with default)  
  Result: ******\_****** ✓/✗

- [ ] **4. Review apply-rls-manual.sql Script**
  - [ ] File readable and complete
  - [ ] Password placeholder identified (CHANGE_ME_IN_PRODUCTION_123!@#)
  - [ ] No syntax errors in policies

---

## Deployment

- [ ] **5. Connect to Database**

  ```bash
  psql -h {host} -U {admin_user} -d neondb
  ```

  Connection successful: ✓/✗

- [ ] **6. Begin Transaction (Optional)**

  ```sql
  BEGIN;
  ```

- [ ] **7. Execute RLS Migration Script**

  ```bash
  \i apply-rls-manual.sql
  ```

  OR

  ```bash
  psql -h {host} -U {admin} -d neondb -f apply-rls-manual.sql
  ```

  Script executed: ✓/✗  
  Errors encountered: ✓/✗  
  If errors, note here: ******\_\_\_******

- [ ] **8. Verify RLS Enabled**

  ```sql
  SELECT tablename, rowsecurity
  FROM pg_tables
  WHERE schemaname = 'public' AND tablename IN
    ('patient','consultation','examen','ordonnance','hospitalization','audit_logs');
  ```

  Expected: All 6 tables with rowsecurity=true  
  Result: **\_** tables ✓/✗

- [ ] **9. Verify Policies Created**

  ```sql
  SELECT tablename, policyname
  FROM pg_policies
  WHERE schemaname = 'public'
  ORDER BY tablename;
  ```

  Expected: tenant_isolation_policy (×5) + tenant_read_policy + tenant_write_policy  
  Result: **\_** policies ✓/✗

- [ ] **10. Verify Role Created**

  ```sql
  SELECT rolname FROM pg_roles WHERE rolname = 'mediqora_app';
  ```

  Result: mediqora_app exists ✓/✗

- [ ] **11. Commit Transaction (If Used)**
  ```sql
  COMMIT;
  ```

---

## Testing

- [ ] **12. Test Fail-Closed (No Context)**

  ```sql
  -- No SET LOCAL → should return 0
  SELECT COUNT(*) FROM patient;
  ```

  Result: **\_** (expected: 0) ✓/✗

- [ ] **13. Test Tenant Isolation**

  ```sql
  -- Test Tenant 1
  SET LOCAL app.current_tenant_id = '1';
  SELECT COUNT(*) AS tenant1_count FROM patient;

  -- Test Tenant 2
  SET LOCAL app.current_tenant_id = '2';
  SELECT COUNT(*) AS tenant2_count FROM patient;
  ```

  Tenant 1 count: **\_**  
  Tenant 2 count: **\_**  
  Counts different: ✓/✗

- [ ] **14. Test Cross-Tenant Block**

  ```sql
  SET LOCAL app.current_tenant_id = '1';
  -- Attempt to access known Tenant 2 patient ID
  SELECT * FROM patient WHERE id = {tenant2_patient_id};
  ```

  Result: 0 rows (blocked) ✓/✗

- [ ] **15. Test INSERT Validation**
  ```sql
  SET LOCAL app.current_tenant_id = '1';
  -- Attempt INSERT for different tenant
  INSERT INTO patient ("firstName","lastName","dateOfBirth","userId","status")
  VALUES ('Test','RLS','1990-01-01', 2, 'active');
  ```
  Result: ERROR (RLS violation) ✓/✗

---

## Application Configuration

- [ ] **16. Update Production .env**

  ```env
  DATABASE_USERNAME=mediqora_app
  DATABASE_PASSWORD={SECURE_PASSWORD_GENERATED}
  ```

  Password generated: ✓/✗  
  Password stored in vault: ✓/✗

- [ ] **17. Update mediqora_app Role Password**

  ```sql
  ALTER ROLE mediqora_app WITH PASSWORD '{SECURE_PASSWORD}';
  ```

  Password changed: ✓/✗

- [ ] **18. Rebuild Application**

  ```bash
  cd /path/to/mediqora-backend
  npm run build
  ```

  Build successful: ✓/✗

- [ ] **19. Restart Application**
  ```bash
  pm2 restart mediqora-backend
  # OR systemctl restart mediqora-backend
  ```
  Restart successful: ✓/✗  
  Application healthy: ✓/✗

---

## Post-Deployment Validation

- [ ] **20. Check Application Logs**

  ```bash
  tail -f /var/log/mediqora/application.log | grep "Tenant context"
  ```

  Seeing "Tenant context set" logs: ✓/✗

- [ ] **21. Test API Endpoints**

  ```bash
  # Login Tenant 1
  curl -X POST https://api.mediqora.com/auth/login \
    -d '{"email":"admin1@tenant1.com","password":"..."}'
  # GET patients → should see only Tenant 1 data
  ```

  Tenant 1 API working: ✓/✗  
  Tenant 2 API working: ✓/✗  
  Cross-tenant isolation verified: ✓/✗

- [ ] **22. Run Integration Tests**

  ```bash
  npm test -- --runInBand src/common/tests/rls-integration.spec.ts
  ```

  Tests passed: **\_** / **\_**  
  All tests passing: ✓/✗

- [ ] **23. Check for RLS Errors**

  ```bash
  grep -i "RLS policy error" /var/log/mediqora/application.log
  ```

  No unexpected errors: ✓/✗

- [ ] **24. Monitor Performance**
  - [ ] Query response times normal
  - [ ] No significant performance degradation
  - [ ] Database CPU/memory usage stable

---

## Rollback (If Needed)

- [ ] **25. Disable RLS (Emergency)**

  ```sql
  ALTER TABLE patient DISABLE ROW LEVEL SECURITY;
  ALTER TABLE consultation DISABLE ROW LEVEL SECURITY;
  ALTER TABLE examen DISABLE ROW LEVEL SECURITY;
  ALTER TABLE ordonnance DISABLE ROW LEVEL SECURITY;
  ALTER TABLE hospitalization DISABLE ROW LEVEL SECURITY;
  ALTER TABLE audit_logs DISABLE ROW LEVEL SECURITY;
  ```

- [ ] **26. Drop Policies (Full Rollback)**

  ```sql
  DROP POLICY IF EXISTS tenant_isolation_policy ON patient;
  -- (repeat for all tables - see PHASE3_RLS_SUMMARY.md)
  ```

- [ ] **27. Revert Application Config**

  ```env
  DATABASE_USERNAME={ORIGINAL_ADMIN_USER}
  DATABASE_PASSWORD={ORIGINAL_PASSWORD}
  ```

- [ ] **28. Rebuild & Restart Application**
  ```bash
  npm run build
  pm2 restart mediqora-backend
  ```

---

## Sign-Off

**Deployment Status:** [ ] Success [ ] Failed [ ] Rolled Back

**Issues Encountered:**

---

---

**Deployed By:** ******\_\_\_******  
**Date/Time:** ******\_\_\_******  
**Verified By:** ******\_\_\_******  
**Date/Time:** ******\_\_\_******

**Next Steps:**

- [ ] Monitor logs for 24 hours
- [ ] Schedule Phase 3B (FORCE RLS, extend to secondary tables)
- [ ] Update runbook documentation
- [ ] Brief team on RLS troubleshooting

---

**Checklist Version:** 1.0  
**Last Updated:** 2026-05-12  
**Reference Documents:**

- PHASE3_RLS_SUMMARY.md
- IMPLEMENTATION_TRACKING.md (Task 14)
- apply-rls-manual.sql
