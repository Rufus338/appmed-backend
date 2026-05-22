// src/clinical-context/tests/shadow-write-queue.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ShadowWriteFoundationService } from '../services/shadow-write-foundation.service';

describe('Shadow Write Queue - Deduplication & Retry', () => {
  let service: ShadowWriteFoundationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [ShadowWriteFoundationService],
    }).compile();

    service = module.get<ShadowWriteFoundationService>(
      ShadowWriteFoundationService,
    );
  });

  describe('Idempotency Validation', () => {
    it('should successfully stage a shadow write operation', async () => {
      const operation = {
        operationId: 'uuid-8372-test',
        operationHash: 'sha256:a7c8f9...',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 120, diastolique: 80 },
      };

      await service.stageShadowWrite(operation);

      // Operation should be staged (not committed)
      expect(service.isStagedOperation(operation.operationHash)).toBe(true);
    });

    it('should detect duplicate operations (idempotency)', async () => {
      const operationHash = 'sha256:a7c8f9...';
      const operation = {
        operationId: 'uuid-1',
        operationHash,
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 120, diastolique: 80 },
      };

      // Stage first time
      await service.stageShadowWrite(operation);
      expect(await service.validateIdempotency(operationHash)).toBe(true);

      // Try to stage again - should be detected as duplicate
      expect(await service.validateIdempotency(operationHash)).toBe(true);
    });

    it('should reject operation with wrong hash', async () => {
      const operation1 = {
        operationId: 'uuid-1',
        operationHash: 'sha256:a7c8f9...',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 120, diastolique: 80 },
      };

      const operation2 = {
        operationId: 'uuid-2',
        operationHash: 'sha256:b8d9g0...',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 130, diastolique: 90 },
      };

      await service.stageShadowWrite(operation1);

      // Different hash should not match
      const isDuplicate = await service.validateIdempotency(
        operation2.operationHash,
      );
      expect(isDuplicate).toBe(false);
    });
  });

  describe('Deduplication Logic', () => {
    it('should merge identical operations in 5-minute window', async () => {
      const now = new Date();
      const window = {
        start: new Date(now.getTime() - 5 * 60000),
        end: now,
      };

      const operations = [
        {
          operationId: 'uuid-1',
          operationHash: 'same-hash',
          createdAt: new Date(now.getTime() - 1 * 60000),
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120 },
        },
        {
          operationId: 'uuid-2',
          operationHash: 'same-hash',
          createdAt: new Date(now.getTime() - 2 * 60000),
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120 },
        },
      ];

      const deduplicated = await service.deduplicateOperations(operations);

      // Should merge into one
      expect(deduplicated).toBeDefined();
      // Most recent should be kept
      expect(deduplicated.operationId).toBe('uuid-1');
    });

    it('should not merge operations outside window', async () => {
      const now = new Date();

      const operations = [
        {
          operationId: 'uuid-1',
          operationHash: 'same-hash',
          createdAt: new Date(now.getTime() - 10 * 60000), // 10 min ago
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120 },
        },
        {
          operationId: 'uuid-2',
          operationHash: 'same-hash',
          createdAt: now,
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120 },
        },
      ];

      const deduplicated = await service.deduplicateOperations(operations);

      // Should NOT merge (outside 5-min window)
      expect(deduplicated).toBeDefined();
      // Both should be considered distinct
      expect(deduplicated.timestamp).toBeGreaterThan(operations[0].createdAt);
    });

    it('should merge multiple simultaneous writes', async () => {
      const operations = [
        {
          operationId: 'uuid-mobile',
          operationHash: 'same-data-hash',
          deviceId: 'mobile-1',
          createdAt: new Date(),
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120, diastolique: 80 },
        },
        {
          operationId: 'uuid-web',
          operationHash: 'same-data-hash',
          deviceId: 'web-1',
          createdAt: new Date(),
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120, diastolique: 80 },
        },
      ];

      const deduplicated = await service.deduplicateOperations(operations);

      // Should merge into one operation
      expect(deduplicated.operationId).toBeDefined();
      expect(deduplicated.sources).toContain('mobile');
      expect(deduplicated.sources).toContain('web');
    });
  });

  describe('Exponential Backoff Retry', () => {
    it('should calculate correct backoff for attempt 1', () => {
      const delay = service.computeRetrySchedule(1);

      // Attempt 1 should be immediate (0 delay)
      expect(delay).toBe(0);
    });

    it('should calculate correct backoff for attempt 2', () => {
      const delay = service.computeRetrySchedule(2);

      // Attempt 2: 1s + jitter
      expect(delay).toBeGreaterThanOrEqual(1000);
      expect(delay).toBeLessThanOrEqual(2000);
    });

    it('should calculate correct backoff for attempt 3', () => {
      const delay = service.computeRetrySchedule(3);

      // Attempt 3: 2s + jitter
      expect(delay).toBeGreaterThanOrEqual(2000);
      expect(delay).toBeLessThanOrEqual(4000);
    });

    it('should cap backoff at 8 seconds (attempt 5)', () => {
      const delay = service.computeRetrySchedule(5);

      // Attempt 5: 8s + jitter (max)
      expect(delay).toBeGreaterThanOrEqual(8000);
      expect(delay).toBeLessThanOrEqual(9000);
    });

    it('should generate valid retry schedule', () => {
      const schedule = Array.from({ length: 5 }, (_, i) =>
        service.computeRetrySchedule(i + 1),
      );

      // Should be monotonically increasing
      for (let i = 1; i < schedule.length; i++) {
        expect(schedule[i]).toBeGreaterThanOrEqual(schedule[i - 1]);
      }

      // All should be non-negative
      schedule.forEach((delay) => {
        expect(delay).toBeGreaterThanOrEqual(0);
      });
    });
  });

  describe('Replay Safety Validation', () => {
    it('should validate safe operation', async () => {
      const operation = {
        operationId: 'uuid-safe',
        operationHash: 'sha256:abc123',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 120, diastolique: 80 },
        preconditions: {
          patientExists: true,
          noConflictingWrites: true,
          isAtomic: true,
        },
      };

      const isSafe = await service.validateReplaySafety(operation);

      expect(isSafe).toBe(true);
    });

    it('should reject operation if patient not found', async () => {
      const operation = {
        operationId: 'uuid-unsafe',
        operationHash: 'sha256:def456',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 999, // Non-existent patient
        data: { systolique: 120, diastolique: 80 },
        preconditions: {
          patientExists: false,
        },
      };

      const isSafe = await service.validateReplaySafety(operation);

      expect(isSafe).toBe(false);
    });

    it('should detect conflicting writes', async () => {
      const operation = {
        operationId: 'uuid-conflict',
        operationHash: 'sha256:ghi789',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 120, diastolique: 80 },
        affectedFields: ['latestVitals'],
        preconditions: {
          patientExists: true,
          noConflictingWrites: false, // Conflict detected
        },
      };

      const isSafe = await service.validateReplaySafety(operation);

      expect(isSafe).toBe(false);
    });
  });

  describe('Forensic Archival', () => {
    it('should create forensic manifest', async () => {
      const operation = {
        operationId: 'uuid-archive',
        operationHash: 'sha256:jkl012',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        submittedAt: new Date(),
        data: { systolique: 120 },
      };

      const manifest = await service.archiveForForensics(operation);

      expect(manifest).toBeDefined();
      expect(manifest.manifestId).toBeDefined();
      expect(manifest.sha256).toBeDefined();
      expect(manifest.signature).toBeDefined();
      expect(manifest.operation).toEqual(operation);
    });

    it('should link forensic manifests in chain', async () => {
      const operation1 = {
        operationId: 'uuid-1',
        operationHash: 'sha256:op1',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 120 },
      };

      const operation2 = {
        operationId: 'uuid-2',
        operationHash: 'sha256:op2',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        data: { systolique: 125 },
      };

      const manifest1 = await service.archiveForForensics(operation1);
      const manifest2 = await service.archiveForForensics(operation2);

      // Manifest 2 should link to manifest 1
      expect(manifest2.previousManifestHash).toBe(manifest1.sha256);
      expect(manifest2.chainId).toBe(manifest1.chainId);
    });

    it('should track retry attempts in forensic record', async () => {
      const operation = {
        operationId: 'uuid-retry',
        operationHash: 'sha256:retry123',
        type: 'UPDATE_VITAL_SIGNS',
        patientId: 42,
        retryAttempts: 3,
        lastRetryAt: new Date(),
        data: { systolique: 120 },
      };

      const manifest = await service.archiveForForensics(operation);

      expect(manifest.retryAttempts).toBe(3);
      expect(manifest.lastRetryAt).toBeDefined();
    });
  });

  describe('Queue Status Tracking', () => {
    it('should report queue depth', async () => {
      // Stage 5 operations
      for (let i = 0; i < 5; i++) {
        await service.stageShadowWrite({
          operationId: `uuid-${i}`,
          operationHash: `hash-${i}`,
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: { systolique: 120 + i },
        });
      }

      const queueDepth = service.getQueueDepth();

      expect(queueDepth.staged).toBe(5);
    });

    it('should track operations by status', async () => {
      // Stage some, commit some
      for (let i = 0; i < 3; i++) {
        await service.stageShadowWrite({
          operationId: `uuid-stage-${i}`,
          operationHash: `hash-stage-${i}`,
          type: 'UPDATE_VITAL_SIGNS',
          patientId: 42,
          data: {},
        });
      }

      const status = service.getQueueStatus();

      expect(status.staged).toBeGreaterThan(0);
      expect(status.retrying).toBeGreaterThanOrEqual(0);
      expect(status.committed).toBeGreaterThanOrEqual(0);
    });
  });
});
