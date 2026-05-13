import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { ForensicAuditService } from './forensic-audit.service';
import { AuditLog, AuditAction, AuditResourceType } from './audit.entity';

describe('ForensicAuditService — Phase 2: Immutable Forensic Audit Logs', () => {
  let service: ForensicAuditService;
  let repository: Repository<AuditLog>;

  const mockConfigService = {
    get: jest.fn((key: string, defaultValue?: any) => {
      if (key === 'AUDIT_HMAC_SECRET') {
        return 'test-hmac-secret-for-forensic-audit-signing-phase2';
      }
      if (key === 'NODE_ENV') {
        return 'development';
      }
      if (key === 'FORENSIC_AUDIT_ENABLED') {
        return true;
      }
      return defaultValue;
    }),
  };

  const mockRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ForensicAuditService,
        {
          provide: getRepositoryToken(AuditLog),
          useValue: mockRepository,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
      ],
    }).compile();

    service = module.get<ForensicAuditService>(ForensicAuditService);
    repository = module.get<Repository<AuditLog>>(getRepositoryToken(AuditLog));

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('addForensicFields', () => {
    it('should add forensic fields to a new audit log (first in chain)', async () => {
      // Arrange: Pas de log précédent (début de chaîne)
      mockRepository.findOne.mockResolvedValue(null);

      const logData: Partial<AuditLog> = {
        userId: 1,
        identityId: 'identity-123',
        membershipId: 'membership-456',
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.CONSULTATION,
        resourceId: 'consultation-789',
        endpoint: '/api/consultations',
        httpMethod: 'POST',
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
        metadata: { test: 'data' },
        success: true,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      };

      // Act
      const enrichedLog = await service.addForensicFields(logData);

      // Assert
      expect(enrichedLog).toBeDefined();
      expect(enrichedLog.chainId).toBe('main-chain');
      expect(enrichedLog.isChainStart).toBe(true);
      expect(enrichedLog.previousHash).toBeNull();
      expect(enrichedLog.currentHash).toBeDefined();
      expect(enrichedLog.currentHash).toHaveLength(64); // SHA-256 = 64 hex chars
      expect(enrichedLog.signature).toBeDefined();
      expect(enrichedLog.signature).toHaveLength(64); // HMAC-SHA256 = 64 hex chars
    });

    it('should chain a new log to the previous log', async () => {
      // Arrange: Log précédent existant
      const previousLog: Partial<AuditLog> = {
        id: 1,
        currentHash: 'abc123def456previous-hash-value',
        sequenceNumber: 1,
        chainId: 'main-chain',
      };
      mockRepository.findOne.mockResolvedValue(previousLog as AuditLog);

      const logData: Partial<AuditLog> = {
        userId: 2,
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.PATIENT,
        resourceId: 'patient-999',
        endpoint: '/api/patients/999',
        httpMethod: 'PUT',
        success: true,
        createdAt: new Date('2025-01-01T12:05:00Z'),
      };

      // Act
      const enrichedLog = await service.addForensicFields(logData);

      // Assert
      expect(enrichedLog.chainId).toBe('main-chain');
      expect(enrichedLog.isChainStart).toBe(false);
      expect(enrichedLog.previousHash).toBe(previousLog.currentHash);
      expect(enrichedLog.currentHash).toBeDefined();
      expect(enrichedLog.currentHash).not.toBe(previousLog.currentHash); // Hash différent
      expect(enrichedLog.signature).toBeDefined();
    });

    it('should create independent chains for different chainIds', async () => {
      // Arrange: Chaîne alternative
      mockRepository.findOne.mockResolvedValue(null); // Pas de log précédent dans 'alt-chain'

      const logData: Partial<AuditLog> = {
        userId: 3,
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.EXAMEN,
        endpoint: '/api/examens/123',
        httpMethod: 'DELETE',
        success: true,
        createdAt: new Date('2025-01-01T12:10:00Z'),
      };

      // Act
      const enrichedLog = await service.addForensicFields(logData, 'alt-chain');

      // Assert
      expect(enrichedLog.chainId).toBe('alt-chain');
      expect(enrichedLog.isChainStart).toBe(true);
      expect(enrichedLog.previousHash).toBeNull();
      expect(mockRepository.findOne).toHaveBeenCalledWith({
        select: ['id', 'sequenceNumber', 'currentHash', 'chainId', 'isChainStart'],
        where: { chainId: 'alt-chain' },
        order: { sequenceNumber: 'DESC' },
      });
    });

    it('should generate different hashes for identical content with different previousHash', async () => {
      // Arrange: Premier log
      mockRepository.findOne.mockResolvedValueOnce(null);
      const logData: Partial<AuditLog> = {
        userId: 1,
        action: AuditAction.LOGIN,
        resourceType: AuditResourceType.AUTH,
        endpoint: '/api/auth/login',
        httpMethod: 'POST',
        success: true,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      };

      const firstLog = await service.addForensicFields(logData);

      // Arrange: Deuxième log identique mais chaîné au premier
      mockRepository.findOne.mockResolvedValueOnce({
        currentHash: firstLog.currentHash,
      } as AuditLog);

      const secondLog = await service.addForensicFields({ ...logData });

      // Assert: Les hashes doivent être différents car previousHash diffère
      expect(firstLog.currentHash).toBeDefined();
      expect(secondLog.currentHash).toBeDefined();
      expect(secondLog.currentHash).not.toBe(firstLog.currentHash);
      expect(secondLog.previousHash).toBe(firstLog.currentHash);
    });
  });

  describe('verifyLogIntegrity', () => {
    it('should return true for an intact log', async () => {
      // Arrange: Créer un log valide
      mockRepository.findOne.mockResolvedValue(null);

      const logData: Partial<AuditLog> = {
        userId: 1,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.CONSULTATION,
        endpoint: '/api/consultations',
        httpMethod: 'POST',
        success: true,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      };

      const enrichedLog = await service.addForensicFields(logData);

      // Simuler un log sauvegardé avec tous les champs
      const savedLog: AuditLog = {
        id: 1,
        ...enrichedLog,
      } as AuditLog;

      // Act
      const isValid = await service.verifyLogIntegrity(savedLog);

      // Assert
      expect(isValid).toBe(true);
    });

    it('should return false for a tampered log (modified content)', async () => {
      // Arrange: Créer un log valide puis le modifier
      mockRepository.findOne.mockResolvedValue(null);

      const logData: Partial<AuditLog> = {
        userId: 1,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT,
        resourceId: 'patient-123',
        endpoint: '/api/patients',
        httpMethod: 'POST',
        success: true,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      };

      const enrichedLog = await service.addForensicFields(logData);

      // Simuler un log sauvegardé
      const savedLog: AuditLog = {
        id: 1,
        ...enrichedLog,
      } as AuditLog;

      // Tamper: Modifier le resourceId après signature
      savedLog.resourceId = 'patient-999-MODIFIED';

      // Act
      const isValid = await service.verifyLogIntegrity(savedLog);

      // Assert
      expect(isValid).toBe(false); // Hash mismatch détecté
    });

    it('should return false for a log with invalid signature', async () => {
      // Arrange: Créer un log valide puis altérer la signature
      mockRepository.findOne.mockResolvedValue(null);

      const logData: Partial<AuditLog> = {
        userId: 1,
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.ORDONNANCE,
        endpoint: '/api/ordonnances/123',
        httpMethod: 'PUT',
        success: true,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      };

      const enrichedLog = await service.addForensicFields(logData);

      // Simuler un log sauvegardé
      const savedLog: AuditLog = {
        id: 1,
        ...enrichedLog,
      } as AuditLog;

      // Tamper: Modifier la signature
      savedLog.signature = 'invalid-signature-abc123';

      // Act
      const isValid = await service.verifyLogIntegrity(savedLog);

      // Assert
      expect(isValid).toBe(false); // Signature mismatch détecté
    });

    it('should return false for a log without forensic fields', async () => {
      // Arrange: Log sans champs forensic (legacy)
      const legacyLog: AuditLog = {
        id: 1,
        userId: 1,
        action: AuditAction.READ,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients',
        httpMethod: 'GET',
        success: true,
        createdAt: new Date('2025-01-01T12:00:00Z'),
        // Pas de currentHash ni signature
      } as AuditLog;

      // Act
      const isValid = await service.verifyLogIntegrity(legacyLog);

      // Assert
      expect(isValid).toBe(false);
    });
  });

  describe('verifyChainIntegrity', () => {
    it('should verify an intact chain', async () => {
      // Arrange: Créer une chaîne de 3 logs
      const log1: AuditLog = {
        id: 1,
        sequenceNumber: 1,
        chainId: 'main-chain',
        isChainStart: true,
        previousHash: null,
        currentHash: 'hash1',
        signature: 'sig1',
        userId: 1,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients',
        httpMethod: 'POST',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      } as AuditLog;

      const log2: AuditLog = {
        id: 2,
        sequenceNumber: 2,
        chainId: 'main-chain',
        isChainStart: false,
        previousHash: 'hash1',
        currentHash: 'hash2',
        signature: 'sig2',
        userId: 1,
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients/1',
        httpMethod: 'PUT',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:05:00Z'),
      } as AuditLog;

      const log3: AuditLog = {
        id: 3,
        sequenceNumber: 3,
        chainId: 'main-chain',
        isChainStart: false,
        previousHash: 'hash2',
        currentHash: 'hash3',
        signature: 'sig3',
        userId: 1,
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients/1',
        httpMethod: 'DELETE',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:10:00Z'),
      } as AuditLog;

      // Mock des logs avec des hashes cohérents
      // Pour que verifyLogIntegrity passe, on doit mocker la vérification
      mockRepository.find.mockResolvedValue([log1, log2, log3]);

      // Mock verifyLogIntegrity pour tous les logs
      jest.spyOn(service, 'verifyLogIntegrity').mockResolvedValue(true);

      // Act
      const result = await service.verifyChainIntegrity('main-chain');

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.totalLogs).toBe(3);
      expect(result.verifiedLogs).toBe(3);
      expect(result.tamperedLogs).toHaveLength(0);
      expect(result.brokenLinks).toHaveLength(0);
      expect(result.gaps).toHaveLength(0);
    });

    it('should detect a broken chain link', async () => {
      // Arrange: Chaîne avec lien brisé
      const log1: AuditLog = {
        id: 1,
        sequenceNumber: 1,
        chainId: 'main-chain',
        isChainStart: true,
        previousHash: null,
        currentHash: 'hash1',
        signature: 'sig1',
        userId: 1,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients',
        httpMethod: 'POST',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      } as AuditLog;

      const log2: AuditLog = {
        id: 2,
        sequenceNumber: 2,
        chainId: 'main-chain',
        isChainStart: false,
        previousHash: 'WRONG-HASH', // ❌ Ne correspond pas à hash1
        currentHash: 'hash2',
        signature: 'sig2',
        userId: 1,
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients/1',
        httpMethod: 'PUT',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:05:00Z'),
      } as AuditLog;

      mockRepository.find.mockResolvedValue([log1, log2]);
      jest.spyOn(service, 'verifyLogIntegrity').mockResolvedValue(true); // Logs individuellement intacts

      // Act
      const result = await service.verifyChainIntegrity('main-chain');

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.brokenLinks).toHaveLength(1);
      expect(result.brokenLinks[0]).toEqual({ from: 1, to: 2 });
    });

    it('should detect sequence number gaps', async () => {
      // Arrange: Gap dans les sequenceNumber (log supprimé)
      const log1: AuditLog = {
        id: 1,
        sequenceNumber: 1,
        chainId: 'main-chain',
        isChainStart: true,
        previousHash: null,
        currentHash: 'hash1',
        signature: 'sig1',
        userId: 1,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients',
        httpMethod: 'POST',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      } as AuditLog;

      const log3: AuditLog = {
        id: 3,
        sequenceNumber: 5, // ❌ Gap: devrait être 2
        chainId: 'main-chain',
        isChainStart: false,
        previousHash: 'hash1',
        currentHash: 'hash3',
        signature: 'sig3',
        userId: 1,
        action: AuditAction.DELETE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients/1',
        httpMethod: 'DELETE',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:10:00Z'),
      } as AuditLog;

      mockRepository.find.mockResolvedValue([log1, log3]);
      jest.spyOn(service, 'verifyLogIntegrity').mockResolvedValue(true);

      // Act
      const result = await service.verifyChainIntegrity('main-chain');

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.gaps).toHaveLength(1);
      expect(result.gaps[0]).toEqual({ after: 1, before: 5 });
    });

    it('should detect tampered logs in chain', async () => {
      // Arrange: Un log altéré
      const log1: AuditLog = {
        id: 1,
        sequenceNumber: 1,
        chainId: 'main-chain',
        isChainStart: true,
        previousHash: null,
        currentHash: 'hash1',
        signature: 'sig1',
        userId: 1,
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT,
        endpoint: '/api/patients',
        httpMethod: 'POST',
        success: true,
        containsSensitiveData: false,
        createdAt: new Date('2025-01-01T12:00:00Z'),
      } as AuditLog;

      mockRepository.find.mockResolvedValue([log1]);

      // Mock verifyLogIntegrity pour simuler un log altéré
      jest.spyOn(service, 'verifyLogIntegrity').mockResolvedValue(false);

      // Act
      const result = await service.verifyChainIntegrity('main-chain');

      // Assert
      expect(result.isValid).toBe(false);
      expect(result.tamperedLogs).toContain(1);
    });

    it('should handle empty chains gracefully', async () => {
      // Arrange: Pas de logs dans la chaîne
      mockRepository.find.mockResolvedValue([]);

      // Act
      const result = await service.verifyChainIntegrity('empty-chain');

      // Assert
      expect(result.isValid).toBe(true);
      expect(result.totalLogs).toBe(0);
      expect(result.verifiedLogs).toBe(0);
    });
  });
});
