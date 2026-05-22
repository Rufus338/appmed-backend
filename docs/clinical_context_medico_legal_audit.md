# Clinical Continuity Engine - Medico-Legal Audit Architecture

**Wave 2A - Enterprise Medical Grade**  
**Date**: May 22, 2026

## Executive Summary

The Medico-Legal Audit Layer provides forensic-safe, tamper-evident traceability of all clinical context reads within the Mediqora platform. This system is **mandatory for regulatory compliance** (HIPAA, GDPR, CNIL, PIPEDA) and **non-negotiable** for medical practice in regulated jurisdictions.

### Key Principles

- **Immutable**: All audit entries are append-only
- **Tamper-Evident**: Cryptographic hash chain ensures integrity
- **Fail-Open**: Audit failures NEVER block clinical workflows
- **Forensic-Grade**: Designed for legal proceedings and regulatory audits
- **Longitudinally Coherent**: Tracks data lineage across versions

## Architecture

### 1. Audit Data Model

```
ClinicalContextAccessLog (Immutable, Append-Only)
├── sequenceNumber (PRIMARY KEY, auto-increment)
├── tenantId (Indexed)
├── userId (Indexed)
├── patientId (Indexed)
├── sourceType (CONSULTATION | HOSPITALIZATION | MOBILE | WEB | OFFLINE_SYNC | SYSTEM)
├── contextVersion (Hash of context)
├── accessedAt (Timestamp)
├── freshnessStatus (fresh | stale | critical_stale)
├── dataSource (live | cache | offline)
├── previousHash (SHA-256 of previous entry)
├── currentHash (SHA-256 of this entry)
├── signature (HMAC-SHA256 with tenant key)
├── chainId (Links related accesses)
└── isChainStart (First entry in chain)
```

### 2. Forensic Hash Chain

Each audit entry cryptographically links to the previous entry:

```
Entry 1 (Chain Start)
  └─ currentHash = SHA256(tenantId || userId || patientId || contextVersion || timestamp)
  └─ previousHash = NULL
  └─ signature = HMAC(currentHash, tenant_key)

Entry 2
  └─ currentHash = SHA256(previousHash || ... data ...)
  └─ previousHash = Entry1.currentHash
  └─ signature = HMAC(currentHash, tenant_key)
     ↑ CANNOT be forged without breaking Entry 1
```

**Forensic Guarantee**: Any tampering with Entry 1 invalidates all subsequent entries, making tampering immediately detectable.

### 3. Audit Service API

```typescript
// Log a clinical context access
logContextAccess(audit: ClinicalContextAccessAuditDto): Promise<ClinicalContextAccessLog | null>

// Verify chain integrity
verifyChainIntegrity(chainId: string): Promise<boolean>

// Detect divergences in access patterns
detectDivergence(chainId: string, threshold?: number): Promise<{
  diverged: boolean,
  details: DivergenceDetail[]
}>

// Retrieve audit trail for investigation
getAuditTrail(
  patientId: number,
  tenantId: string,
  startDate: Date,
  endDate: Date,
  limit?: number
): Promise<ClinicalContextAccessLog[]>
```

### 4. Fail-Open Design

```
┌─────────────────────────────┐
│ Clinical Context Request    │
└──────────────┬──────────────┘
               │
               ▼
┌─────────────────────────────┐
│ Fetch Context               │
│ (Live/Cache/Offline)        │
└──────────────┬──────────────┘
               │
               ▼
        ┌─────────────┐
        │ Audit Log   │
        │ (Success)   │
        └──────┬──────┘
               │
        ┌──────▼──────────┐
        │                 │
        │         ┌───────▼─────────┐
        │         │ Audit Error?    │
        │         └───────┬─────────┘
        │                 │
        │            ┌────▼───┐
        │            │ YES    │ NO
        │            └────┬───┴────┐
        │                 │        │
        │         ┌───────▼──┐    │
        │         │ Log Error│    │
        │         │ Continue │    │
        │         └───────┬──┘    │
        │                 │       │
        └─────────────────┴───────┘
               │
               ▼
        Return Context
        (Always)
```

**Critical Rule**: Audit failures are logged but never throw exceptions.

## Compliance & Legal

### HIPAA (USA)

- ✅ Audit Controls (164.312(b))
- ✅ Integrity Controls (164.308(a)(7))
- ✅ Access Logs (every PHI access logged)

### GDPR (EU)

- ✅ Access Logs (Art. 32(c))
- ✅ Integrity Assurance (Art. 32(b))
- ✅ Data Subject Rights (Art. 15, 34)

### CNIL (France)

- ✅ Traçabilité (MR-03 RoSCII)
- ✅ Integrity (MR-02-07)
- ✅ Accountability (Art. 82 LIL)

## Usage Examples

### Example 1: Log Clinical Context Access

```typescript
const audit: ClinicalContextAccessAuditDto = {
  tenantId: 'clinic-uuid',
  userId: 'dr-smith-uuid',
  patientId: 42,
  sourceType: ClinicalContextSourceType.CONSULTATION,
  contextVersion: 'v1.2.3',
  freshnessStatus: FreshnessStatus.FRESH,
  dataSource: DataSource.LIVE,
  chainId: 'access-chain-123',
  userAgent: 'Mozilla/5.0...',
  appVersion: '2.1.0',
};

const logEntry = await auditService.logContextAccess(audit);
// Returns: ClinicalContextAccessLog | null

// Audit error? Returns null, access continues
if (!logEntry) {
  logger.warn('Audit logging failed, but context access continues');
}
```

### Example 2: Verify Forensic Chain

```typescript
const isIntact = await auditService.verifyChainIntegrity('access-chain-123');

if (!isIntact) {
  // Chain integrity violated - potential tampering!
  logger.error('FORENSIC ALERT: Audit chain tampered');
  // Still don't block, but escalate to security team
}
```

### Example 3: Detect Access Pattern Divergence

```typescript
const divergence = await auditService.detectDivergence('access-chain-123');

if (divergence.diverged) {
  logger.warn('Access pattern divergence detected', divergence.details);
  // Examples: unexpected version jump, source type change, time anomaly
}
```

### Example 4: Legal Investigation - Retrieve Audit Trail

```typescript
const trail = await auditService.getAuditTrail(
  patientId: 42,
  tenantId: 'clinic-uuid',
  startDate: new Date('2026-05-01'),
  endDate: new Date('2026-05-31'),
  limit: 10000,
);

// Export for legal proceedings
const report = {
  patientId: 42,
  period: '2026-05',
  totalAccesses: trail.length,
  accessedBy: [...new Set(trail.map(t => t.userId))],
  accessedFrom: [...new Set(trail.map(t => t.sourceType))],
  entries: trail.map(t => ({
    timestamp: t.accessedAt,
    userId: t.userId,
    sourceType: t.sourceType,
    contextVersion: t.contextVersion,
    integrity: await auditService.verifyChainIntegrity(t.chainId),
  })),
};
```

## Performance Considerations

### Write Performance

- Audit logging: ~5-10ms per entry (database INSERT)
- Hash computation: ~1ms
- Signature verification: ~2ms
- **Total**: ~8-13ms typical, non-blocking

### Storage Requirements

- Per audit entry: ~500 bytes
- Annual per clinic: ~200-500MB (assuming 1M+ accesses)
- Archival strategy: 5-7 year retention

### Database Indexes

```sql
CREATE INDEX idx_audit_tenant ON clinical_context_access_logs(tenantId);
CREATE INDEX idx_audit_patient ON clinical_context_access_logs(tenantId, patientId);
CREATE INDEX idx_audit_chain ON clinical_context_access_logs(chainId, sequenceNumber);
CREATE INDEX idx_audit_time ON clinical_context_access_logs(tenantId, accessedAt);
```

## Security Considerations

### Key Management

- Tenant keys stored in AWS KMS or HSM
- Rotate annually
- Never log or expose keys
- Use separate key per tenant

### Signature Verification

- HMAC-SHA256 (not RSA for speed)
- Time-safe comparison to prevent timing attacks
- Regular automated verification

### Forensic Chain Validation

- Run nightly verification job
- Alert on divergences
- Archive valid chains
- Quarantine suspect chains

## Monitoring & Alerts

### Key Metrics

- Audit logging success rate (target: > 99.9%)
- Average audit latency (target: < 20ms)
- Chain integrity violations (target: 0)
- Divergence detections (investigate each)

### Alert Thresholds

- Audit logging failures > 10/hour
- Chain integrity violation (immediate)
- Suspicious divergence patterns (investigate)

## Future Enhancements

### Wave 2B

- [ ] HSM integration for key management
- [ ] Audit log encryption at rest
- [ ] Distributed audit ledger (blockchain-inspired)
- [ ] Automated legal reporting
- [ ] AI-based anomaly detection

### Wave 3

- [ ] Immutable audit store (WORM)
- [ ] Audit data retention policies
- [ ] Automated regulatory compliance reporting
- [ ] Audit log federation across tenants

---

**Document Version**: 1.0  
**Last Updated**: May 22, 2026  
**Next Review**: August 22, 2026
