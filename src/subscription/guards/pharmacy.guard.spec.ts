/**
 * 🧪 src/subscription/guards/pharmacy.guard.spec.ts
 *
 * Tests unitaires et d'intégration pour PharmacyGuard
 * Couvre :
 * - Résolution du userId (tous les fallbacks)
 * - Authentification (pas de user → 403)
 * - Autorisation (plan sans pharmacie → 403)
 * - Succès (plan avec pharmacie → 200)
 * - Cas limites (userId=0, structureId vide, etc.)
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PharmacyGuard, REQUIRE_PHARMACY_ACCESS_KEY } from './pharmacy.guard';
import { SubscriptionService } from '../subscription.service';
import { TrackingService } from '../tracking.service';
import { SubscriptionStatus } from '../subscription.entity';
import { User } from '../../user/user.entity';

describe('PharmacyGuard', () => {
  let guard: PharmacyGuard;
  let reflector: Reflector;
  let subscriptionService: jest.Mocked<SubscriptionService>;
  let trackingService: jest.Mocked<TrackingService>;
  let userRepository: jest.Mocked<Repository<User>>;

  // Helpers pour créer des contextes d'exécution mock
  const createMockContext = (
    overrides: {
      user?: any;
      userId?: number;
      tenantId?: number;
      url?: string;
      method?: string;
      handlerMetadata?: boolean;
      classMetadata?: boolean;
    } = {},
  ): ExecutionContext => {
    const request = {
      user: overrides.user ?? null,
      userId: overrides.userId,
      tenantId: overrides.tenantId,
      url: overrides.url ?? '/pharmacie/medicaments',
      method: overrides.method ?? 'GET',
    };

    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as ExecutionContext;
  };

  beforeEach(async () => {
    subscriptionService = {
      getOrCreateDefaultSubscription: jest.fn(),
    } as any;

    trackingService = {
      recordPharmacyAccessBlocked: jest.fn(),
    } as any;

    userRepository = {
      findOne: jest.fn(),
    } as any;

    reflector = new Reflector();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PharmacyGuard,
        { provide: Reflector, useValue: reflector },
        { provide: SubscriptionService, useValue: subscriptionService },
        { provide: TrackingService, useValue: trackingService },
        { provide: getRepositoryToken(User), useValue: userRepository },
      ],
    }).compile();

    guard = module.get<PharmacyGuard>(PharmacyGuard);
  });

  // =====================================================
  // ✅ SUCCESS CASES
  // =====================================================

  describe('✅ SUCCÈS — Authentification et autorisation', () => {
    it("devrait autoriser l'accès quand le plan inclut la pharmacie", async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
        classMetadata: true,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it("devrait résoudre userId depuis request.user.userId (priorité 1)", async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(subscriptionService.getOrCreateDefaultSubscription).toHaveBeenCalledWith(42);
    });

    it("devrait résoudre userId depuis request.userId (fallback 1 - top-level)", async () => {
      const context = createMockContext({
        user: { sub: 'uuid-123', type: 'staff' },
        userId: 99,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(subscriptionService.getOrCreateDefaultSubscription).toHaveBeenCalledWith(99);
    });

    it("devrait résoudre userId depuis request.tenantId (fallback 2)", async () => {
      const context = createMockContext({
        user: { sub: 'uuid-123', type: 'staff' },
        tenantId: 77,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(subscriptionService.getOrCreateDefaultSubscription).toHaveBeenCalledWith(77);
    });

    it("devrait résoudre userId via structureId UUID lookup (fallback 3)", async () => {
      const context = createMockContext({
        user: { structureId: 'struct-uuid-123', sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      userRepository.findOne.mockResolvedValue({ id: 55 } as User);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { publicId: 'struct-uuid-123' },
        select: ['id'],
      });
      expect(subscriptionService.getOrCreateDefaultSubscription).toHaveBeenCalledWith(55);
    });

    it("devrait résoudre userId via membership.structureId UUID lookup (fallback 4)", async () => {
      const context = createMockContext({
        user: {
          sub: 'uuid-123',
          type: 'staff',
          membership: { structureId: 'member-struct-uuid' },
        },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      userRepository.findOne.mockResolvedValue({ id: 88 } as User);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'PROFESSIONAL',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(userRepository.findOne).toHaveBeenCalledWith({
        where: { publicId: 'member-struct-uuid' },
        select: ['id'],
      });
      expect(subscriptionService.getOrCreateDefaultSubscription).toHaveBeenCalledWith(88);
    });

    it("devrait autoriser l'accès pour un owner (isOwner)", async () => {
      const context = createMockContext({
        user: { userId: 1, isOwner: true, sub: 1, type: 'user' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it('devrait autoriser avec subscription TRIALING', async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.TRIALING,
        featurePharmacy: true,
      } as any);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
    });

    it("devrait bypasser si @RequirePharmacyAccess n'est pas présent", async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(false);

      const result = await guard.canActivate(context);
      expect(result).toBe(true);
      expect(subscriptionService.getOrCreateDefaultSubscription).not.toHaveBeenCalled();
    });
  });

  // =====================================================
  // ❌ ERROR CASES — Authentification (403)
  // =====================================================

  describe('❌ ERREUR 403 — Authentification (userId introuvable)', () => {
    it("devrait rejeter 403 quand aucun userId n'est disponible", async () => {
      const context = createMockContext({
        user: { sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      userRepository.findOne.mockResolvedValue(null);

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
      await expect(guard.canActivate(context)).rejects.toThrow('Utilisateur non authentifié');
    });

    it("devrait rejeter 403 quand request.user est null", async () => {
      const context = createMockContext({
        user: null,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it("devrait rejeter 403 quand request.user est undefined", async () => {
      const context = createMockContext({
        user: undefined,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
    });

    it("devrait rejeter 403 quand le UUID lookup ne trouve rien", async () => {
      const context = createMockContext({
        user: { structureId: 'nonexistent-uuid', sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      userRepository.findOne.mockResolvedValue(null);

      await expect(guard.canActivate(context)).rejects.toThrow('Utilisateur non authentifié');
    });

    it("devrait rejeter 403 quand le UUID lookup échoue (exception DB)", async () => {
      const context = createMockContext({
        user: { structureId: 'error-uuid', sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      userRepository.findOne.mockRejectedValue(new Error('DB connection error'));

      await expect(guard.canActivate(context)).rejects.toThrow('Utilisateur non authentifié');
    });
  });

  // =====================================================
  // ❌ ERROR CASES — Autorisation (plan sans pharmacie)
  // =====================================================

  describe("❌ ERREUR 403 — Autorisation (plan sans pharmacie)", () => {
    it('devrait rejeter 403 pour un plan FREE', async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'FREE',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: false,
      } as any);

      await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
      await expect(guard.canActivate(context)).rejects.toThrow(
        "Le module pharmacie n'est pas inclus dans votre abonnement actuel",
      );
    });

    it('devrait rejeter 403 pour un plan ESSENTIEL', async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'ESSENTIEL',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: false,
      } as any);

      await expect(guard.canActivate(context)).rejects.toThrow(
        "Le module pharmacie n'est pas inclus dans votre abonnement actuel",
      );
    });

    it("devrait tracker l'accès bloqué", async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'FREE',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: false,
      } as any);

      await expect(guard.canActivate(context)).rejects.toThrow();
      expect(trackingService.recordPharmacyAccessBlocked).toHaveBeenCalledWith(
        42,
        expect.stringContaining('FREE'),
      );
    });

    it("devrait rejeter 403 pour subscription INACTIVE même si le plan le permet", async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.CANCELLED,
        featurePharmacy: true,
      } as any);

      await expect(guard.canActivate(context)).rejects.toThrow(
        "Le module pharmacie n'est pas inclus dans votre abonnement actuel",
      );
    });
  });

  // =====================================================
  // 🔀 EDGE CASES
  // =====================================================

  describe('🔀 CAS LIMITES', () => {
    it("devrait gérer request.userId = 0 (falsy mais valide en JS, ignoré par le guard)", async () => {
      const context = createMockContext({
        user: { sub: 'uuid-123', type: 'staff' },
        userId: 0,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      userRepository.findOne.mockResolvedValue(null);

      // userId=0 est falsy en JS, donc le guard va aux fallbacks suivants
      await expect(guard.canActivate(context)).rejects.toThrow('Utilisateur non authentifié');
    });

    it("devrait prioriser request.user.userId sur request.userId", async () => {
      const context = createMockContext({
        user: { userId: 42, sub: 'uuid-123', type: 'staff' },
        userId: 99,
      });

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);
      subscriptionService.getOrCreateDefaultSubscription.mockResolvedValue({
        planType: 'STARTER',
        status: SubscriptionStatus.ACTIVE,
        featurePharmacy: true,
      } as any);

      await guard.canActivate(context);
      expect(subscriptionService.getOrCreateDefaultSubscription).toHaveBeenCalledWith(42);
    });

    it("devrait gérer l'absence totale de métadonnées user", async () => {
      const request = {};
      const context = {
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => ({}),
        getClass: () => ({}),
      } as ExecutionContext;

      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(true);

      await expect(guard.canActivate(context)).rejects.toThrow('Utilisateur non authentifié');
    });
  });
});
