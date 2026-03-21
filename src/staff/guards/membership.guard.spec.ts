/**
 * 📋 src/staff/guards/membership.guard.spec.ts
 *
 * Tests MembershipGuard - Vérification de membership actif.
 *
 * ✅ OBJECTIF :
 * - Vérifier que MembershipGuard rejette les memberships inactifs
 * - Tester les transitions d'état (PENDING, SUSPENDED, TERMINATED, ACTIVE)
 * - Vérifier la validation des dates de validité
 * - Sécuriser contre les accès après révocation/expiration
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MembershipGuard } from './membership.guard';
import {
  StaffMembership,
  MembershipStatus,
} from '../entities/staff-membership.entity';

describe('🛡️ MembershipGuard - Tests de contrat Membership', () => {
  let guard: MembershipGuard;
  let membershipRepository: Repository<StaffMembership>;
  let mockRequest: any;
  let mockContext: ExecutionContext;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MembershipGuard,
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn().mockReturnValue(false),
          },
        },
      ],
    }).compile();

    guard = module.get<MembershipGuard>(MembershipGuard);
    membershipRepository = module.get<Repository<StaffMembership>>(
      getRepositoryToken(StaffMembership),
    );

    mockRequest = {
      user: {
        membership: null,
      },
      url: '/patients',
      method: 'GET',
      ip: '127.0.0.1',
    };

    mockContext = {
      switchToHttp: jest.fn().mockReturnValue({
        getRequest: jest.fn().mockReturnValue(mockRequest),
      }),
      getHandler: jest.fn().mockReturnValue(() => {}),
      getClass: jest.fn().mockReturnValue(class {}),
    } as any;
  });

  describe('✅ APPROBATION - Membership ACTIVE', () => {
    it('devrait approuver un membership ACTIVE avec dates valides', async () => {
      const now = new Date();
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 86400000), // hier
        endDate: new Date(now.getTime() + 86400000), // demain
        isCurrentlyActive: () => true,
      };

      mockRequest.user.membership = membership;
      jest
        .spyOn(membershipRepository, 'findOne')
        .mockResolvedValue(membership as any);

      const result = await guard.canActivate(mockContext);

      expect(result).toBe(true);
      expect(mockRequest.user.membership).toEqual(membership);
    });

    it('devrait approuver un membership ACTIVE sans endDate', async () => {
      const now = new Date();
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
        isCurrentlyActive: () => true,
      };

      mockRequest.user.membership = membership;
      jest
        .spyOn(membershipRepository, 'findOne')
        .mockResolvedValue(membership as any);

      const result = await guard.canActivate(mockContext);

      expect(result).toBe(true);
    });
  });

  describe('🔴 INTERDICTION - Membership INACTIVE', () => {
    it('devrait rejeter un membership PENDING', async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.PENDING,
        startDate: new Date(),
        endDate: undefined,
      };

      mockRequest.user.membership = membership;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('devrait rejeter un membership SUSPENDED', async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.SUSPENDED,
        startDate: new Date(),
        endDate: undefined,
      };

      mockRequest.user.membership = membership;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('devrait rejeter un membership TERMINATED', async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.TERMINATED,
        startDate: new Date(),
        endDate: undefined,
      };

      mockRequest.user.membership = membership;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('📅 DATES - Validation temporelle', () => {
    it('devrait rejeter un membership dont la date de début est future', async () => {
      const now = new Date();
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() + 86400000), // demain
        endDate: undefined,
      };

      mockRequest.user.membership = membership;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('devrait rejeter un membership expiré', async () => {
      const now = new Date();
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 172800000), // 2 jours ago
        endDate: new Date(now.getTime() - 86400000), // hier
      };

      mockRequest.user.membership = membership;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('🔄 REFRAIS - Récupération depuis DB', () => {
    it('devrait mettre à jour le membership depuis la DB', async () => {
      const now = new Date();
      const oldMembership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
      };

      const freshMembership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
        updatedAt: new Date(),
        roles: [],
      };

      mockRequest.user.membership = oldMembership;
      jest
        .spyOn(membershipRepository, 'findOne')
        .mockResolvedValue(freshMembership as any);

      const result = await guard.canActivate(mockContext);

      expect(result).toBe(true);
      expect(membershipRepository.findOne).toHaveBeenCalled();
      expect(mockRequest.user.membership).toEqual(freshMembership);
    });

    it('devrait rejeter si membership disparaît de la DB', async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(),
        endDate: undefined,
      };

      mockRequest.user.membership = membership;
      jest.spyOn(membershipRepository, 'findOne').mockResolvedValue(null);

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('devrait rejeter si le statut change à SUSPENDED en DB', async () => {
      const now = new Date();
      const oldMembership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
      };

      const freshMembership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.SUSPENDED, // Statut changé !
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
      };

      mockRequest.user.membership = oldMembership;
      jest
        .spyOn(membershipRepository, 'findOne')
        .mockResolvedValue(freshMembership as any);

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('🚨 SÉCURITÉ - Contexte manquant', () => {
    it('devrait rejeter si pas de user dans la request', async () => {
      mockRequest.user = null;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('devrait rejeter si pas de membership dans le user', async () => {
      mockRequest.user = {};

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('📝 MESSAGES - Feedback utilisateur', () => {
    it('devrait fournir un message approprié pour PENDING', async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.PENDING,
        startDate: new Date(),
        endDate: undefined,
      };

      mockRequest.user.membership = membership;

      try {
        await guard.canActivate(mockContext);
        fail('Devrait avoir lancé une exception');
      } catch (error: any) {
        expect(error.message).toContain('attente');
      }
    });

    it('devrait fournir un message approprié pour SUSPENDED', async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.SUSPENDED,
        startDate: new Date(),
        endDate: undefined,
      };

      mockRequest.user.membership = membership;

      try {
        await guard.canActivate(mockContext);
        fail('Devrait avoir lancé une exception');
      } catch (error: any) {
        expect(error.message).toContain('suspendu');
      }
    });
  });

  describe('🔍 AUDIT - Logging', () => {
    it("devrait logger les tentatives d'accès refusées", async () => {
      const membership: Partial<StaffMembership> = {
        id: 'mem-123',
        status: MembershipStatus.SUSPENDED,
        startDate: new Date(),
        endDate: undefined,
        identityId: 'id-456',
        structureId: 'struct-789',
      };

      mockRequest.user.membership = membership;
      const loggerWarnSpy = jest.spyOn(guard['logger'], 'warn');

      try {
        await guard.canActivate(mockContext);
      } catch (error) {
        // Attendu
      }

      expect(loggerWarnSpy).toHaveBeenCalled();
    });
  });

  describe("✅ CAS RÉELS - Scénarios d'utilisation", () => {
    it('devrait gérer une session active normal', async () => {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

      const membership: Partial<StaffMembership> = {
        id: 'mem-staff-001',
        status: MembershipStatus.ACTIVE,
        startDate: startOfMonth,
        endDate: endOfMonth,
        isCurrentlyActive: () => true,
      };

      mockRequest.user.membership = membership;
      jest
        .spyOn(membershipRepository, 'findOne')
        .mockResolvedValue(membership as any);

      const result = await guard.canActivate(mockContext);
      expect(result).toBe(true);
    });

    it('devrait rejeter après expiration prévue', async () => {
      const now = new Date();
      const yesterday = new Date(now.getTime() - 86400000);

      const membership: Partial<StaffMembership> = {
        id: 'mem-staff-002',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 2592000000), // 30 jours ago
        endDate: yesterday, // Expiré hier
      };

      mockRequest.user.membership = membership;

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it("devrait gérer une suspension d'urgence", async () => {
      const now = new Date();

      // Commencer actif
      const originalMembership: Partial<StaffMembership> = {
        id: 'mem-emergency-001',
        status: MembershipStatus.ACTIVE,
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
      };

      mockRequest.user.membership = originalMembership;

      // Puis être suspendu en DB
      const suspendedMembership: Partial<StaffMembership> = {
        id: 'mem-emergency-001',
        status: MembershipStatus.SUSPENDED, // SUSPENSION D'URGENCE
        startDate: new Date(now.getTime() - 86400000),
        endDate: undefined,
      };

      jest
        .spyOn(membershipRepository, 'findOne')
        .mockResolvedValue(suspendedMembership as any);

      await expect(guard.canActivate(mockContext)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(membershipRepository.findOne).toHaveBeenCalled();
    });
  });
});
