Clinical Context — Non-Regression Checklist

Purpose

Steps to validate the Wave 2A clinical-context foundation before enabling in staging/production.

1. TypeScript & lint

- npx tsc -p tsconfig.build.json --noEmit
- npm run lint

2. Database migrations

- Ensure target DB is a replica/staging snapshot.
- npm run migration:show
- npm run migration:run
- Verify new tables and columns:
  - patient_clinical_fact (confidenceLevel, versionGroupId, supersedesFactId)
  - clinical_observation (payloadHash)
  - encounter_context_snapshot (contextVersion)
- Check indexes: GIN on jsonb payloads and composite tenant/patient indexes.

3. Smoke API tests (manual)

- GET /patients/:id/clinical-context -> 200
- POST /system/clinical-context/reprocess/:id (admin) -> 200 and a scheduled job
- Ensure GET legacy endpoints remain unchanged (consultation read/write flows)

4. Shadow-write verification

- Create a Consultation (dev environment) and verify a non-blocking call is scheduled to the shadow-write service (check logs)
- Ensure failures in shadow-write do not block consultation save (fail-open)

5. Cache & versioning

- Trigger bump by creating a fact via backfill path and confirm clinical-context cache key version increments.
- Validate contextVersion changes when underlying observations/facts change.

6. Audit & medico-legal logs

- After creating/updating facts/observations, verify AuditService entries are recorded for the actions with resource types:
  - PATIENT_CLINICAL_FACT
  - CLINICAL_OBSERVATION

7. Reprocessing job

- Use admin endpoint POST /system/clinical-context/reprocess/:patientId and confirm a reprocessing job is scheduled (job queue / logs)
- Run a controlled reprocess and validate projections are rebuilt and cache bumped

8. Regression tests

- Run full backend test suite (in CI): npm test
- Run a subset of integration tests that exercise consultation/hospitalization flows

Notes

- Do not enable feature flags in production until the smoke tests and integration tests pass in staging.
- Use feature-flag gating for shadow-write and reads (the code is implemented fail-open).

Contact

- For migration rollback plan, contact the DB owner and retain snapshot before applying.
