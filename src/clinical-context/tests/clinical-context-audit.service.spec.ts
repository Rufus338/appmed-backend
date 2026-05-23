// src/clinical-context/tests/clinical-context-audit.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ClinicalContextAuditService } from '../services/clinical-context-audit.service';
import { ClinicalContextAccessLog } from '../entities/clinical-context-access-log.entity';
import { ClinicalContextAccessAuditDto } from '../dto/clinical-context-audit.dto';
import * as crypto from 'crypto';

describe('ClinicalContextAuditService', () => {
  let service: ClinicalContextAuditService;
  let repository: Repository<ClinicalContextAccessLog>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ClinicalContextAuditService,
        {
          provide: getRepositoryToken(ClinicalContextAccessLog),
          useValue: {
            create: jest.fn((value) => value),
            save: jest.fn(async (value) => value),
            findOne: jest.fn(),
            find: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ClinicalContextAuditService>(
      ClinicalContextAuditService,
    );
    repository = module.get<Repository<ClinicalContextAccessLog>>(
      getRepositoryToken(ClinicalContextAccessLog),
    );
  });

  describe('logContextAccess', () => {
    it('should successfully log context access', async () => {
      const audit: ClinicalContextAccessAuditDto = {
        tenantId: '123e4567-e89b-12d3-a456-426614174000',
        userId: '223e4567-e89b-12d3-a456-426614174000',
        patientId: 42,
        sourceType: 'CONSULTATION' as any,
        contextVersion: 'v1.2.3',
        freshnessStatus: 'fresh' as any,
        dataSource: 'live' as any,
        chainId: '323e4567-e89b-12d3-a456-426614174000',
      };

      const mockLog = {
        id: 'log-123',
        sequenceNumber: '1',
        ...audit,
      };

      jest.spyOn(repository, 'create').mockReturnValue(mockLog as any);
      jest.spyOn(repository, 'save').mockResolvedValue(mockLog as any);

      const result = await service.logContextAccess(audit);

      expect(result).toBeDefined();
      expect(result?.tenantId).toEqual(audit.tenantId);
    });

    it('should handle audit logging errors gracefully (fail-open)', async () => {
      const audit: ClinicalContextAccessAuditDto = {
        tenantId: '123e4567-e89b-12d3-a456-426614174000',
        userId: '223e4567-e89b-12d3-a456-426614174000',
        patientId: 42,
        sourceType: 'CONSULTATION' as any,
        contextVersion: 'v1.2.3',
        freshnessStatus: 'fresh' as any,
        dataSource: 'live' as any,
        chainId: '323e4567-e89b-12d3-a456-426614174000',
      };

      jest
        .spyOn(repository, 'save')
        .mockRejectedValue(new Error('Database error'));

      const result = await service.logContextAccess(audit);

      // Should return null on error, not throw
      expect(result).toBeNull();
    });
  });

  describe('verifyChainIntegrity', () => {
    it('should verify intact audit chain', async () => {
      const entries = [
        {
          sequenceNumber: '1',
          isChainStart: true,
          previousHash: null,
          currentHash: 'hash-1',
          signature: null,
        },
        {
          sequenceNumber: '2',
          isChainStart: false,
          previousHash: 'hash-1',
          currentHash: 'hash-2',
          signature: null,
        },
      ];

      jest.spyOn(repository, 'find').mockResolvedValue(entries as any);

      const result = await service.verifyChainIntegrity('chain-123');

      expect(result).toBe(true);
    });

    it('should detect chain divergence', async () => {
      const entries = [
        {
          sequenceNumber: '1',
          isChainStart: true,
          previousHash: null,
          currentHash: 'hash-1',
          signature: null,
        },
        {
          sequenceNumber: '2',
          isChainStart: false,
          previousHash: 'wrong-hash', // Divergence!
          currentHash: 'hash-2',
          signature: null,
        },
      ];

      jest.spyOn(repository, 'find').mockResolvedValue(entries as any);

      const result = await service.verifyChainIntegrity('chain-123');

      expect(result).toBe(false);
    });
  });

  describe('detectDivergence', () => {
    it('should detect version changes', async () => {
      const now = new Date();
      const entries = [
        {
          sequenceNumber: '2',
          contextVersion: 'v2.0.0',
          sourceType: 'MOBILE',
          accessedAt: now,
        },
        {
          sequenceNumber: '1',
          contextVersion: 'v1.0.0',
          sourceType: 'MOBILE',
          accessedAt: new Date(now.getTime() - 1000),
        },
      ];

      jest.spyOn(repository, 'find').mockResolvedValue(entries as any);

      const result = await service.detectDivergence('chain-123');

      expect(result.diverged).toBe(true);
      expect(result.details.some((d) => d.type === 'VERSION_CHANGE')).toBe(
        true,
      );
    });

    it('should not report divergence for normal operations', async () => {
      const now = new Date();
      const entries = [
        {
          sequenceNumber: '2',
          contextVersion: 'v1.0.0',
          sourceType: 'MOBILE',
          accessedAt: now,
        },
        {
          sequenceNumber: '1',
          contextVersion: 'v1.0.0',
          sourceType: 'MOBILE',
          accessedAt: new Date(now.getTime() - 1000),
        },
      ];

      jest.spyOn(repository, 'find').mockResolvedValue(entries as any);

      const result = await service.detectDivergence('chain-123');

      expect(result.diverged).toBe(false);
    });
  });

  describe('getAuditTrail', () => {
    it('should retrieve audit trail for patient', async () => {
      const startDate = new Date('2026-05-22T00:00:00Z');
      const endDate = new Date('2026-05-23T00:00:00Z');
      const mockTrail = [
        { sequenceNumber: '1', patientId: '42', tenantId: 'tenant-1' },
      ];

      jest.spyOn(repository, 'find').mockResolvedValue(mockTrail as any);

      const result = await service.getAuditTrail(
        42,
        'tenant-1',
        startDate,
        endDate,
      );

      expect(result).toHaveLength(1);
    });
  });

  describe('forensic audit trail', () => {
    it('should maintain hash chain across multiple accesses', async () => {
      const audit1: ClinicalContextAccessAuditDto = {
        tenantId: 'tenant-1',
        userId: 'user-1',
        patientId: 42,
        sourceType: 'CONSULTATION' as any,
        contextVersion: 'v1',
        freshnessStatus: 'fresh' as any,
        dataSource: 'live' as any,
        chainId: 'chain-1',
      };

      const audit2: ClinicalContextAccessAuditDto = {
        ...audit1,
        contextVersion: 'v2',
      };

      const log1 = {
        sequenceNumber: '1',
        ...audit1,
        currentHash: 'hash-1',
      };

      const log2 = {
        sequenceNumber: '2',
        ...audit2,
        previousHash: 'hash-1',
        currentHash: 'hash-2',
      };

      let callCount = 0;
      jest.spyOn(repository, 'findOne').mockImplementation(async () => {
        callCount++;
        return callCount === 1 ? null : (log1 as any);
      });

      jest.spyOn(repository, 'create').mockReturnValue(log1 as any);
      jest.spyOn(repository, 'save').mockImplementation(async (entity) => {
        return (callCount === 1 ? log1 : log2) as any;
      });

      await service.logContextAccess(audit1);
      callCount = 0;

      jest.spyOn(repository, 'findOne').mockResolvedValue(log1 as any);
      jest.spyOn(repository, 'create').mockReturnValue(log2 as any);

      const result = await service.logContextAccess(audit2);

      expect(result?.previousHash).toBeDefined();
    });
  });
});
