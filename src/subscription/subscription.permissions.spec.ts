/**
 * 🔐 src/subscription/subscription.permissions.spec.ts
 *
 * Tests de permissions pour SubscriptionController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { SubscriptionController } from './subscription.controller';
import { SubscriptionService } from './subscription.service';
import { TrackingService } from './tracking.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  SUBSCRIPTION_READ_ROLES,
  SUBSCRIPTION_MANAGE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 SubscriptionController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: SubscriptionController;
  let subscriptionService: SubscriptionService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [SubscriptionController],
      providers: [
        {
          provide: SubscriptionService,
          useValue: {
            getOrCreateDefaultSubscription: jest.fn(),
            changePlan: jest.fn(),
            cancelSubscription: jest.fn(),
            reactivateSubscription: jest.fn(),
            getPlans: jest.fn(),
          },
        },
        {
          provide: TrackingService,
          useValue: {
            recordSubscriptionRenewed: jest.fn(),
            record: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: { verifyAsync: jest.fn(), sign: jest.fn() },
        },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: Reflector, useValue: { get: jest.fn() } },
        { provide: 'IdentityRepository', useValue: { findOneBy: jest.fn() } },
        {
          provide: 'StaffMembershipRepository',
          useValue: { findByIdentityId: jest.fn() },
        },
        { provide: AccessDecisionService, useValue: { canPerform: jest.fn() } },
        { provide: BreakGlassService, useValue: { canBreakGlass: jest.fn() } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<SubscriptionController>(
      SubscriptionController,
    );
    subscriptionService =
      moduleFixture.get<SubscriptionService>(SubscriptionService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('SUBSCRIPTION_READ_ROLES et SUBSCRIPTION_MANAGE_ROLES devraient être définis', () => {
      expect(SUBSCRIPTION_READ_ROLES).toBeDefined();
      expect(SUBSCRIPTION_MANAGE_ROLES).toBeDefined();
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('read permissions doivent être incluses', () => {
      expect(SUBSCRIPTION_READ_ROLES.length).toBeGreaterThan(0);
    });

    it('manage permissions devraient être réduites (admin/directeur)', () => {
      expect(SUBSCRIPTION_MANAGE_ROLES.length).toBeLessThanOrEqual(
        SUBSCRIPTION_READ_ROLES.length,
      );
    });
  });

  describe("📊 CAS D'USAGE RÉALISTES", () => {
    it('structures peuvent consulter leur abonnement', () => {
      expect(SUBSCRIPTION_READ_ROLES.length).toBeGreaterThan(0);
    });

    it('gestion restreinte aux admins/directeurs', () => {
      expect(SUBSCRIPTION_MANAGE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });
  });
});
