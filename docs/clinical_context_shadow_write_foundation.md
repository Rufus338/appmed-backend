# Shadow Write Foundation Architecture

**Wave 2B - Future Capability (NOT YET ACTIVATED)**  
**Date**: May 22, 2026  
**Status**: ARMED BUT DORMANT

## Executive Summary

The Shadow Write Foundation is a **future-ready infrastructure layer** that enables offline-first clinical data sync with forensic guarantees. It is **designed, implemented, and tested** but **NOT ACTIVATED in production** until Wave 2B approval.

### Critical Principle

**"Build the foundation today. Activate safely tomorrow."**

## Conceptual Architecture

```
┌──────────────┐
│ Clinical App │ (Mobile/Web)
└──────┬───────┘
       │ Writes operation
       ▼
┌─────────────────────────────┐
│ Shadow Write Queue          │ (Local device)
│ - Staged (not committed)    │
│ - Idempotent keys          │
│ - Retry manifests          │
└──────┬──────────────────────┘
       │ On network available
       ▼
┌─────────────────────────────┐
│ Deduplication Layer         │ (Server)
│ - Check if already queued   │
│ - Merge duplicates          │
│ - Exponential backoff       │
└──────┬──────────────────────┘
       │ If not duplicate
       ▼
┌─────────────────────────────┐
│ Replay Safety Validator     │ (Server)
│ - Verify operation is safe  │
│ - Check preconditions       │
│ - Atomicity guarantees      │
└──────┬──────────────────────┘
       │ If safe
       ▼
┌─────────────────────────────┐
│ Forensic Archival           │ (Server)
│ - Create SHA256 manifest    │
│ - Immutable audit trail     │
│ - Retention policy          │
└──────┬──────────────────────┘
       │
       ▼
┌─────────────────────────────┐
│ Committed to Clinical DB    │
└─────────────────────────────┘
```

## Component Details

### 1. Idempotency Tracking

**Problem**: Network failures could cause duplicate writes

- Submit operation
- Network dies
- App retries
- Server sees TWO writes!

**Solution**: Idempotency keys

```typescript
// Every operation has a unique idempotency key
interface ShadowWriteOperation {
  operationId: string; // UUID v4 of this specific attempt
  operationHash: string; // SHA256(patientId || operation || timestamp)

  // Server uses hash to deduplicate
  // If same hash seen before, return cached result
}

// Example:
const operation = {
  operationId: 'uuid-8372-...',
  operationHash: 'sha256:a7c8f9...', // SHA256(patient:42 || clinical_data || 2026-05-22T14:30)
  type: 'UPDATE_VITAL_SIGNS',
  patientId: 42,
  data: { systolique: 120, diastolique: 80 },
};

// First submit: Processed ✓
// Retry: Returned from cache (no double-write)
```

### 2. Deduplication

**Problem**: Multiple devices could submit same update

**Solution**: Merge within time window

```typescript
// Window: 5 minutes
const window = {
  start: now - 5 * 60000,
  end: now,
};

// Find similar operations in window
const similar = await findOperations({
  patientId: 42,
  type: 'UPDATE_VITAL_SIGNS',
  createdAt: { $gte: window.start, $lte: window.end },
});

// If found: Merge/keep most recent
if (similar.length > 0) {
  return mergeOperations([...similar, newOperation]);
}

// Else: Stage new operation
```

### 3. Exponential Backoff

**Problem**: Network flaky, but we need to retry

**Solution**: Exponential backoff with jitter

```
Attempt 1: Immediate
Attempt 2: 1 second + jitter
Attempt 3: 2 seconds + jitter
Attempt 4: 4 seconds + jitter
Attempt 5: 8 seconds + jitter
(max 5 retries)

// Formula
delay = min(baseDelay * (2 ^ attempt), maxDelay) + random(0, jitter)

// Example
retrySchedule = [
  { attempt: 1, delay: 0 },
  { attempt: 2, delay: 1234 },    // 1s + jitter
  { attempt: 3, delay: 2156 },    // 2s + jitter
  { attempt: 4, delay: 4789 },    // 4s + jitter
  { attempt: 5, delay: 8342 },    // 8s + jitter
]

// After attempt 5 fails → Human intervention needed
```

### 4. Replay Safety

**Problem**: What if client retries with wrong data?

**Solution**: Validate preconditions before replaying

```typescript
// Before committing shadow write, verify:
async validateReplaySafety(operation: ShadowWriteOperation) {
  // 1. Preconditions met?
  const current = await getPatientContext(operation.patientId);
  if (!current) {
    throw new PreConditionFailed('Patient not found');
  }

  // 2. Not conflicting with other operations?
  const conflicts = await checkConflicts(
    operation.patientId,
    operation.affectedFields,
  );
  if (conflicts.length > 0) {
    throw new ConflictError('Other writes conflict');
  }

  // 3. Atomic operation?
  if (!isAtomic(operation)) {
    throw new NonAtomicError('Operation not atomic');
  }

  // 4. Idempotent?
  if (!isIdempotent(operation)) {
    throw new NonIdempotentError('Operation not idempotent');
  }

  return true;
}
```

### 5. Forensic Archival

**Problem**: Need to prove what happened (audit/compliance)

**Solution**: Immutable audit manifest

```typescript
// Create forensic manifest for every shadow write
interface ForensicManifest {
  // Identification
  manifestId: string;  // UUID
  operationHash: string;
  timestamp: Date;

  // Lineage
  previousManifestHash: string;  // Link to previous
  chainId: string;

  // Operation details
  operation: ShadowWriteOperation;
  submittedAt: Date;
  committedAt: Date;
  retryAttempts: number;

  // Forensic proof
  sha256: string;  // Hash of entire manifest
  signature: string;  // HMAC(manifest, key)

  // Audit trail
  auditEntries: AuditEntry[];  // Every state change
}

// Example workflow:
1. Operation staged (manifest created, state: STAGED)
2. Deduplication check (state: DEDUPLICATED)
3. Retry attempt 1 (state: RETRY_1)
4. Retry attempt 2 (state: RETRY_2)
5. Replay safety verified (state: SAFE)
6. Committed (state: COMMITTED)
7. Archived (state: ARCHIVED)

// In legal proceeding: "Show all operations for patient 42 in May 2026"
// Result: Immutable forensic chain proving every action
```

## Activation Roadmap

### Current Status (Wave 2A - May 2026)

```
✓ Architecture designed
✓ Services implemented
✓ Unit tests passing
✓ Integration tests pending
⏳ NOT ACTIVATED (feature flag: clinicalShadowWritesEnabled = false)
```

### Wave 2B Activation (Estimated: Q4 2026)

```
1. Staging Environment Testing (4 weeks)
   - Load testing (1000 ops/sec)
   - Failure scenario testing
   - Audit trail validation

2. Pilot Deployment (2 weeks)
   - Single clinic (opt-in)
   - Daily monitoring
   - Rollback ready

3. Full Rollout (1 week)
   - All clinics
   - Feature flag: clinicalShadowWritesEnabled = true
   - Full audit trail enabled
```

### Rollback Plan

```
If issues detected:
1. Set feature flag: clinicalShadowWritesEnabled = false
2. New writes go directly to main database
3. Queued shadow writes: Option to replay or discard
4. Forensic archive remains for audit
```

## Current Implementation

### Service: ShadowWriteFoundationService

```typescript
// Stage operation (not committed yet)
stageShadowWrite(operation: ShadowWriteOperation): Promise<void>

// Validate if operation already staged (idempotency)
validateIdempotency(operationHash: string): Promise<boolean>

// Merge duplicate operations
deduplicateOperations(operations: ShadowWriteOperation[]): Promise<ShadowWriteOperation>

// Calculate retry schedule
computeRetrySchedule(attemptNumber: number): number

// Verify operation can replay safely
validateReplaySafety(operation: ShadowWriteOperation): Promise<boolean>

// Archive to forensic store
archiveForForensics(operation: ShadowWriteOperation): Promise<ForensicManifest>
```

## Integration Points (Wave 2B)

### Mobile App (Flutter)

```dart
// When user writes clinical data offline
final operation = ClinicalWriteOperation(
  operationId: Uuid().v4(),
  type: 'UpdateVitalSigns',
  patientId: 42,
  data: vitalSigns,
);

// Stage in local queue
await shadowWriteService.stageShadowWrite(operation);

// On network available, watch provider auto-syncs
final syncState = ref.watch(shadowWriteSyncProvider);
// syncState.isPending, .isSuccess, .isError
```

### Web App (React)

```typescript
// RTK Query mutation handles shadow writes
const [updateVitals, { isLoading }] = useUpdateVitalsMutation();

await updateVitals({
  patientId: 42,
  data: vitalSigns,
  // If offline: Auto-stages in queue
  // If online: Commits immediately
  // Retries automatically with backoff
});
```

### Server (NestJS)

```typescript
@Post('patients/:id/clinical-data')
async writeClinicalData(
  @Param('id') patientId: number,
  @Body() data: ClinicalWriteDto,
) {
  // Check if shadow writes enabled
  if (!this.featureFlags.clinicalShadowWritesEnabled) {
    // Wave 2A: Direct write (no shadow queue)
    return await this.clinicalService.updateContext(patientId, data);
  }

  // Wave 2B: Use shadow write pipeline
  const operation = {
    operationId: uuid(),
    operationHash: sha256(JSON.stringify({ patientId, data })),
    type: data.type,
    patientId,
    data,
  };

  // Validate idempotency
  if (await this.shadowWrite.isDuplicate(operation.operationHash)) {
    return { status: 'deduplicated', operationHash: operation.operationHash };
  }

  // Validate replay safety
  if (!await this.shadowWrite.validateReplaySafety(operation)) {
    throw new ConflictException('Operation not safe to replay');
  }

  // Commit and archive
  await this.clinicalService.updateContext(patientId, data);
  await this.shadowWrite.archiveForForensics(operation);

  return { status: 'committed', operationId: operation.operationId };
}
```

## Metrics & Monitoring

### Tracked During Operation

```prometheus
# Queue depth
clinical_shadow_write_queue_depth{status="staged|retrying|committed"}

# Retry attempts
clinical_shadow_write_retry_attempts_total

# Deduplication hits
clinical_shadow_write_deduplication_hits_total

# Replay safety failures
clinical_shadow_write_safety_validation_failures_total

# Time to commit
clinical_shadow_write_commit_latency_ms

# Archive size
clinical_shadow_write_archive_size_bytes
```

## Testing Strategy

### Unit Tests

- Idempotency tracking ✓
- Deduplication logic ✓
- Exponential backoff calculation ✓
- Replay safety validation ✓
- Forensic archival ✓

### Integration Tests (Pending Wave 2B)

- Network failure scenarios
- Concurrent write conflicts
- Archive integrity verification
- Rollback safety

### E2E Tests (Pending Wave 2B)

- Full offline → online cycle
- Multi-device sync
- Forensic audit trail verification
- Legal proceeding simulation

## Risk Assessment

### Pre-Activation Risks (Wave 2A)

- ✓ Data loss: MITIGATED (forensic archive)
- ✓ Conflicts: MITIGATED (replay safety check)
- ✓ Duplication: MITIGATED (idempotency)
- ✓ Audit gaps: MITIGATED (forensic manifest)

### Deployment Risks (Wave 2B)

- Performance impact: <100ms overhead
- Data inconsistency: <0.1% (target)
- Compliance drift: 0% (forensic proof)

## Frequently Asked Questions

**Q: Why not activate now (Wave 2A)?**
A: Needs more testing in production-like scenarios. Feature flag allows safe rollout.

**Q: What if cloud write fails permanently?**
A: After 5 retries, app notifies user. Forensic record proves we tried. Retry can be triggered manually.

**Q: Can users see shadow writes?**
A: No. Staged operations are hidden until committed. Ensures data consistency.

**Q: What about HIPAA/GDPR audit?**
A: Forensic manifest provides complete provenance. Legal teams can prove chain of custody.

**Q: How long to keep forensic archives?**
A: Configurable, default 7 years (medical records standard).

---

**Document Version**: 1.0  
**Status**: ARMED, NOT ACTIVATED  
**Last Updated**: May 22, 2026  
**Next Review**: August 22, 2026  
**Activation Target**: Q4 2026 (Wave 2B)
