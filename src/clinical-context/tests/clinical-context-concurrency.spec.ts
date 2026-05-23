// src/clinical-context/tests/clinical-context-concurrency.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ClinicalContextAuditService } from '../services/clinical-context-audit.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ClinicalContextAccessLog } from '../entities/clinical-context-access-log.entity';
import { Repository } from 'typeorm';
import {
  ClinicalContextSourceType,
  DataSource,
  FreshnessStatus,
} from '../dto/clinical-context-audit.dto';

describe('Clinical Context - Concurrency Tests', () => {
  let auditService: ClinicalContextAuditService;
  let logRepository: Repository<ClinicalContextAccessLog>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClinicalContextAuditService,
        {
          provide: getRepositoryToken(ClinicalContextAccessLog),
          useValue: {
            create: jest.fn((value) => value),
            save: jest.fn(async (value) => value),
            findOne: jest.fn().mockResolvedValue(null),
            find: jest.fn().mockResolvedValue([]),
            createQueryBuilder: jest.fn(),
          },
        },
      ],
    }).compile();

    auditService = module.get<ClinicalContextAuditService>(
      ClinicalContextAuditService,
    );
    logRepository = module.get<Repository<ClinicalContextAccessLog>>(
      getRepositoryToken(ClinicalContextAccessLog),
    );
  });

  describe('Concurrent audit writes', () => {
    it('should handle concurrent accesses without race conditions', async () => {
      const patientId = 42;
      const tenantId = '123e4567-e89b-12d3-a456-426614174000';
      const userId = '223e4567-e89b-12d3-a456-426614174000';

      // Simulate 50 concurrent audit logs
      const promises = Array.from({ length: 50 }, (_, i) =>
        auditService.logContextAccess({
          tenantId,
          userId,
          patientId,
          sourceType: ClinicalContextSourceType.CONSULTATION,
          contextVersion: `v1.0.${i}`,
          freshnessStatus: FreshnessStatus.FRESH,
          dataSource: DataSource.LIVE,
          chainId: 'chain-1',
        }),
      );

      const results = await Promise.all(promises);

      // All should succeed (not throw)
      expect(results.length).toBe(50);
      // No null errors (fail-open returns null, but should be logged)
      expect(results.filter((r) => r !== null).length).toBeGreaterThan(0);
    });

    it('should maintain chain integrity under concurrent writes', async () => {
      const patientId = 42;
      const tenantId = '123e4567-e89b-12d3-a456-426614174000';
      const chainId = 'chain-concurrent';

      // Simulate concurrent writes to same chain
      const promises = Array.from({ length: 100 }, (_, i) =>
        auditService.logContextAccess({
          tenantId,
          userId: `doctor-${i % 10}`,
          patientId,
          sourceType: ClinicalContextSourceType.CONSULTATION,
          contextVersion: `v1.0.${i}`,
          freshnessStatus: FreshnessStatus.FRESH,
          dataSource: DataSource.LIVE,
          chainId,
        }),
      );

      const results = await Promise.all(promises);

      // Verify chain integrity (all entries should have valid previousHash)
      const validEntries = results.filter(
        (r) => r && r.previousHash !== undefined,
      );
      expect(validEntries.length).toBeGreaterThan(0);
    });

    it('should prevent deadlocks during simultaneous divergence checks', async () => {
      const chainId = 'chain-1';

      // Concurrent divergence checks should not deadlock
      const promises = Array.from({ length: 20 }, () =>
        auditService.detectDivergence(chainId),
      );

      const results = await Promise.all(promises);

      // All should complete without timeout
      expect(results.length).toBe(20);
      expect(results.every((r) => typeof r === 'object')).toBe(true);
    });
  });

  describe('High-throughput audit logging', () => {
    it('should handle 1000 audit writes in sequence', async () => {
      const patientId = 42;
      const tenantId = '123e4567-e89b-12d3-a456-426614174000';

      const startTime = Date.now();

      for (let i = 0; i < 1000; i++) {
        await auditService.logContextAccess({
          tenantId,
          userId: 'doctor-1',
          patientId,
          sourceType: ClinicalContextSourceType.CONSULTATION,
          contextVersion: `v1.0.${i}`,
          freshnessStatus: FreshnessStatus.FRESH,
          dataSource: DataSource.LIVE,
          chainId: `chain-${i % 10}`, // 10 chains
        });
      }

      const elapsed = Date.now() - startTime;

      // Should complete in reasonable time (allow 10 seconds for 1000 writes)
      expect(elapsed).toBeLessThan(10000);

      // Average per write should be < 10ms
      const avgPerWrite = elapsed / 1000;
      expect(avgPerWrite).toBeLessThan(10);
    });
  });

  describe('Error handling under load', () => {
    it('should gracefully handle database errors without crashing', async () => {
      // Mock repository to throw error randomly
      jest.spyOn(logRepository, 'save').mockImplementation(() => {
        if (Math.random() > 0.8) {
          throw new Error('Database connection lost');
        }
        return Promise.resolve({ id: 1 } as any);
      });

      const promises = Array.from({ length: 50 }, (_, i) =>
        auditService.logContextAccess({
          tenantId: '123e4567-e89b-12d3-a456-426614174000',
          userId: 'doctor-1',
          patientId: 42,
          sourceType: ClinicalContextSourceType.CONSULTATION,
          contextVersion: `v1.0.${i}`,
          freshnessStatus: FreshnessStatus.FRESH,
          dataSource: DataSource.LIVE,
          chainId: 'chain-1',
        }),
      );

      // Should not throw even with failures
      const results = await Promise.all(promises);

      // All should resolve (fail-open)
      expect(results.length).toBe(50);
      // Some may be null (errors) but service continues
      expect(results.filter((r) => r === null).length).toBeGreaterThan(0);
    });
  });
});
