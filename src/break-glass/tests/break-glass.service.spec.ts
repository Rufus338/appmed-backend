import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BreakGlassService } from '../break-glass.service';
import {
  BreakGlassRequest,
  BreakGlassRequestStatus,
  BreakGlassReason,
} from '../entities/break-glass-request.entity';
import {
  BreakGlassSession,
  BreakGlassSessionStatus,
} from '../entities/break-glass-session.entity';
import { Patient } from '../../patient/patient.entity';
import { AuditService } from '../../audit/audit.service';
import { ForbiddenException, BadRequestException } from '@nestjs/common';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Tests: BreakGlassService
 *
 * Test Scenarios:
 * 1. createRequest() - Création demande valide
 * 2. createRequest() - Rejet si justification < 20 caractères
 * 3. createRequest() - Rejet si durée invalide
 * 4. approveRequest() - Approval + création session
 * 5. approveRequest() - Rejet si auto-approbation
 * 6. approveRequest() - Rejet si demande expirée
 * 7. rejectRequest() - Rejection avec raison
 * 8. getActiveSession() - Récupération session active
 * 9. hasActiveAccessToPatient() - Vérification accès
 * 10. revokeSession() - Révocation manuelle session
 * 11. expireStaleRequestsAndSessions() - Cron job expiration
 * 12. getStatistics() - Statistiques monitoring
 */

describe('BreakGlassService', () => {
  let service: BreakGlassService;
  let requestRepository: Repository<BreakGlassRequest>;
  let sessionRepository: Repository<BreakGlassSession>;
  let patientRepository: Repository<Patient>;
  let auditService: AuditService;
  let legacyService: LegacyCompatibilityService;

  // Mock data
  const mockRequesterMembership = {
    id: '550e8400-e29b-41d4-a716-446655440001',
    identityId: '650e8400-e29b-41d4-a716-446655440001',
    structureId: '750e8400-e29b-41d4-a716-446655440001',
  };

  const mockApproverMembership = {
    id: '550e8400-e29b-41d4-a716-446655440002',
    identityId: '650e8400-e29b-41d4-a716-446655440002',
    structureId: '750e8400-e29b-41d4-a716-446655440002',
  };

  const mockRequest: Partial<BreakGlassRequest> = {
    id: '550e8400-e29b-41d4-a716-446655440010',
    requesterMembershipId: mockRequesterMembership.id,
    requesterStructureId: 1,
    targetPatientId: 100,
    reason: BreakGlassReason.MEDICAL_EMERGENCY,
    justification: 'Patient en urgence vitale, arrêt cardiaque',
    requestedDurationMinutes: 30,
    status: BreakGlassRequestStatus.PENDING,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const mockSession: Partial<BreakGlassSession> = {
    id: '550e8400-e29b-41d4-a716-446655440020',
    requestId: mockRequest.id!,
    staffMembershipId: mockRequesterMembership.id,
    originStructureId: 1,
    targetPatientId: 100,
    status: BreakGlassSessionStatus.ACTIVE,
    startedAt: new Date(),
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
    durationMinutes: 30,
    actionsCount: 0,
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BreakGlassService,
        {
          provide: getRepositoryToken(BreakGlassRequest),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            count: jest.fn(),
            update: jest.fn(),
            createQueryBuilder: jest.fn(() => ({
              leftJoinAndSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              orderBy: jest.fn().mockReturnThis(),
              getMany: jest.fn().mockResolvedValue([]),
            })),
          },
        },
        {
          provide: getRepositoryToken(BreakGlassSession),
          useValue: {
            create: jest.fn(),
            save: jest.fn(),
            findOne: jest.fn(),
            find: jest.fn(),
            count: jest.fn(),
            createQueryBuilder: jest.fn(() => ({
              leftJoinAndSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              orderBy: jest.fn().mockReturnThis(),
              getMany: jest.fn().mockResolvedValue([]),
            })),
          },
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
      ],
    }).compile();

    service = module.get<BreakGlassService>(BreakGlassService);
    requestRepository = module.get<Repository<BreakGlassRequest>>(
      getRepositoryToken(BreakGlassRequest),
    );
    sessionRepository = module.get<Repository<BreakGlassSession>>(
      getRepositoryToken(BreakGlassSession),
    );
    patientRepository = module.get<Repository<Patient>>(
      getRepositoryToken(Patient),
    );
    auditService = module.get<AuditService>(AuditService);
    legacyService = module.get<LegacyCompatibilityService>(
      LegacyCompatibilityService,
    );

    jest.spyOn(legacyService, 'getUserIdFromStructureId').mockResolvedValue(1);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ========================================
  // TEST 1: createRequest() - Création demande valide
  // ========================================
  describe('createRequest', () => {
    it('should create a valid break-glass request', async () => {
      const dto = {
        reason: BreakGlassReason.MEDICAL_EMERGENCY,
        justification: 'Patient en urgence vitale avec arrêt cardiaque',
        targetPatientId: 100,
        requestedDurationMinutes: 30,
        ipAddress: '192.168.1.1',
        userAgent: 'Mozilla/5.0',
      };

      jest.spyOn(patientRepository, 'findOne').mockResolvedValue({
        id: 100,
        user: { id: 2 },
      } as unknown as Patient);
      jest.spyOn(requestRepository, 'findOne').mockResolvedValue(null);
      jest
        .spyOn(requestRepository, 'create')
        .mockReturnValue(mockRequest as unknown as BreakGlassRequest);
      jest
        .spyOn(requestRepository, 'save')
        .mockResolvedValue(mockRequest as unknown as BreakGlassRequest);

      const result = await service.createRequest(
        mockRequesterMembership as any,
        dto,
      );

      expect(result).toBeDefined();
      expect(requestRepository.create).toHaveBeenCalled();
      expect(requestRepository.save).toHaveBeenCalled();
      expect(auditService.logAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATE',
          resourceType: 'BREAK_GLASS_REQUEST',
        }),
      );
    });

    // ========================================
    // TEST 2: createRequest() - Rejet si justification < 20 caractères
    // ========================================
    it('should reject request with short justification', async () => {
      const dto = {
        reason: BreakGlassReason.MEDICAL_EMERGENCY,
        justification: 'Too short',
        targetPatientId: 100,
      };

      await expect(
        service.createRequest(mockRequesterMembership as any, dto),
      ).rejects.toThrow(BadRequestException);
    });

    // ========================================
    // TEST 3: createRequest() - Rejet si durée invalide
    // ========================================
    it('should reject request with invalid duration', async () => {
      const dto = {
        reason: BreakGlassReason.MEDICAL_EMERGENCY,
        justification: 'Patient en urgence vitale avec arrêt cardiaque',
        targetPatientId: 100,
        requestedDurationMinutes: 200, // Max est 120
      };

      await expect(
        service.createRequest(mockRequesterMembership as any, dto),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ========================================
  // TEST 4: approveRequest() - Approval + création session
  // ========================================
  describe('approveRequest', () => {
    it('should approve request and create session', async () => {
      const dto = {
        requestId: mockRequest.id!,
        approvalNotes: 'Approved for medical emergency',
        grantedDurationMinutes: 30,
      };

      jest.spyOn(requestRepository, 'findOne').mockResolvedValue({
        ...mockRequest,
        requesterMembership: mockRequesterMembership,
      } as unknown as BreakGlassRequest);

      jest
        .spyOn(sessionRepository, 'create')
        .mockReturnValue(mockSession as unknown as BreakGlassSession);
      jest
        .spyOn(sessionRepository, 'save')
        .mockResolvedValue(mockSession as unknown as BreakGlassSession);
      jest.spyOn(requestRepository, 'save').mockResolvedValue({
        ...mockRequest,
        status: BreakGlassRequestStatus.APPROVED,
      } as unknown as BreakGlassRequest);

      const result = await service.approveRequest(
        mockApproverMembership as any,
        dto,
      );

      expect(result.request.status).toBe(BreakGlassRequestStatus.APPROVED);
      expect(result.session).toBeDefined();
      expect(sessionRepository.create).toHaveBeenCalled();
      expect(auditService.logAsync).toHaveBeenCalled();
    });

    // ========================================
    // TEST 5: approveRequest() - Rejet si auto-approbation
    // ========================================
    it('should reject self-approval', async () => {
      const dto = {
        requestId: mockRequest.id!,
        approvalNotes: 'Self-approval attempt',
      };

      jest.spyOn(requestRepository, 'findOne').mockResolvedValue({
        ...mockRequest,
        requesterMembership: mockRequesterMembership,
      } as unknown as BreakGlassRequest);

      await expect(
        service.approveRequest(mockRequesterMembership as any, dto),
      ).rejects.toThrow(ForbiddenException);
    });

    // ========================================
    // TEST 6: approveRequest() - Rejet si demande expirée
    // ========================================
    it('should reject approval of expired request', async () => {
      const expiredRequest = {
        ...mockRequest,
        expiresAt: new Date(Date.now() - 1000), // Expiré
        requesterMembership: mockRequesterMembership,
      };

      const dto = {
        requestId: mockRequest.id!,
      };

      jest
        .spyOn(requestRepository, 'findOne')
        .mockResolvedValue(expiredRequest as unknown as BreakGlassRequest);
      jest.spyOn(requestRepository, 'save').mockResolvedValue({
        ...expiredRequest,
        status: BreakGlassRequestStatus.EXPIRED,
      } as unknown as BreakGlassRequest);

      await expect(
        service.approveRequest(mockApproverMembership as any, dto),
      ).rejects.toThrow(BadRequestException);
    });
  });

  // ========================================
  // TEST 7: rejectRequest() - Rejection avec raison
  // ========================================
  describe('rejectRequest', () => {
    it('should reject request with reason', async () => {
      const dto = {
        requestId: mockRequest.id!,
        rejectionReason: 'Insufficient clinical justification',
      };

      jest
        .spyOn(requestRepository, 'findOne')
        .mockResolvedValue(mockRequest as unknown as BreakGlassRequest);
      jest.spyOn(requestRepository, 'save').mockResolvedValue({
        ...mockRequest,
        status: BreakGlassRequestStatus.REJECTED,
        rejectionReason: dto.rejectionReason,
      } as unknown as BreakGlassRequest);

      const result = await service.rejectRequest(
        mockApproverMembership as any,
        dto,
      );

      expect(result.status).toBe(BreakGlassRequestStatus.REJECTED);
      expect(result.rejectionReason).toBe(dto.rejectionReason);
      expect(auditService.logAsync).toHaveBeenCalled();
    });
  });

  // ========================================
  // TEST 8: getActiveSession() - Récupération session active
  // ========================================
  describe('getActiveSession', () => {
    it('should retrieve active session for staff', async () => {
      jest
        .spyOn(sessionRepository, 'findOne')
        .mockResolvedValue(mockSession as unknown as BreakGlassSession);

      const result = await service.getActiveSession(mockRequesterMembership.id);

      expect(result).toBeDefined();
      expect(result?.status).toBe(BreakGlassSessionStatus.ACTIVE);
    });

    it('should return null if no active session', async () => {
      jest.spyOn(sessionRepository, 'findOne').mockResolvedValue(null);

      const result = await service.getActiveSession('non-existent-id');

      expect(result).toBeNull();
    });
  });

  // ========================================
  // TEST 9: hasActiveAccessToPatient() - Vérification accès
  // ========================================
  describe('hasActiveAccessToPatient', () => {
    it('should return true if active session exists for patient', async () => {
      jest
        .spyOn(sessionRepository, 'findOne')
        .mockResolvedValue(mockSession as unknown as BreakGlassSession);

      const result = await service.hasActiveAccessToPatient(
        mockRequesterMembership.id,
        100,
      );

      expect(result).toBe(true);
    });

    it('should return false if no active session for patient', async () => {
      jest.spyOn(sessionRepository, 'findOne').mockResolvedValue(null);

      const result = await service.hasActiveAccessToPatient(
        mockRequesterMembership.id,
        999,
      );

      expect(result).toBe(false);
    });
  });

  // ========================================
  // TEST 10: revokeSession() - Révocation manuelle session
  // ========================================
  describe('revokeSession', () => {
    it('should revoke active session', async () => {
      const dto = {
        sessionId: mockSession.id!,
        revocationReason: 'Emergency resolved, no longer needed',
      };

      jest
        .spyOn(sessionRepository, 'findOne')
        .mockResolvedValue(mockSession as unknown as BreakGlassSession);
      jest.spyOn(sessionRepository, 'save').mockResolvedValue({
        ...mockSession,
        status: BreakGlassSessionStatus.REVOKED,
        revocationReason: dto.revocationReason,
      } as unknown as BreakGlassSession);

      const result = await service.revokeSession(
        mockApproverMembership as any,
        dto,
      );

      expect(result.status).toBe(BreakGlassSessionStatus.REVOKED);
      expect(result.revocationReason).toBe(dto.revocationReason);
      expect(auditService.logAsync).toHaveBeenCalled();
    });
  });

  // ========================================
  // TEST 11: expireStaleRequestsAndSessions() - Cron job expiration
  // ========================================
  describe('expireStaleRequestsAndSessions', () => {
    it('should expire stale requests and sessions', async () => {
      jest
        .spyOn(requestRepository, 'update')
        .mockResolvedValue({ affected: 2 } as any);
      jest
        .spyOn(sessionRepository, 'find')
        .mockResolvedValue([
          {
            ...mockSession,
            expiresAt: new Date(Date.now() - 1000),
          } as unknown as BreakGlassSession,
        ]);
      jest.spyOn(sessionRepository, 'save').mockResolvedValue({
        ...mockSession,
        status: BreakGlassSessionStatus.EXPIRED,
      } as unknown as BreakGlassSession);

      await service.expireStaleRequestsAndSessions();

      expect(requestRepository.update).toHaveBeenCalled();
      expect(sessionRepository.save).toHaveBeenCalled();
    });
  });

  // ========================================
  // TEST 12: getStatistics() - Statistiques monitoring
  // ========================================
  describe('getStatistics', () => {
    it('should return break-glass statistics', async () => {
      jest.spyOn(requestRepository, 'count').mockResolvedValueOnce(5); // pendingRequests
      jest.spyOn(sessionRepository, 'count').mockResolvedValueOnce(2); // activeSessions
      jest.spyOn(requestRepository, 'count').mockResolvedValueOnce(10); // totalRequestsLast24h
      jest.spyOn(requestRepository, 'count').mockResolvedValueOnce(8); // approvedRequestsLast24h
      jest.spyOn(requestRepository, 'count').mockResolvedValueOnce(2); // rejectedRequestsLast24h
      jest.spyOn(requestRepository, 'count').mockResolvedValueOnce(3); // pendingReviews

      const result = await service.getStatistics();

      expect(result).toEqual({
        pendingRequests: 5,
        activeSessions: 2,
        totalRequestsLast24h: 10,
        approvedRequestsLast24h: 8,
        rejectedRequestsLast24h: 2,
        pendingReviews: 3,
      });
    });
  });
});
