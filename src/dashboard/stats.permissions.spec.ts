/**
 * 🔐 src/dashboard/stats.permissions.spec.ts
 *
 * Tests de permissions pour StatsController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { StatsController } from './stats.controller';
import { StatsService } from './stats.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  DASHBOARD_READ_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 StatsController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: StatsController;
  let statsService: StatsService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [StatsController],
      providers: [
        {
          provide: StatsService,
          useValue: {
            getConsultationStats: jest.fn(),
            getPatientStats: jest.fn(),
            getExamStats: jest.fn(),
            getOrdonnanceStats: jest.fn(),
            getGeneralStats: jest.fn(),
            getTimeSeriesStats: jest.fn(),
            getDistributionStats: jest.fn(),
            getOverviewStats: jest.fn(),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
        { provide: JwtService, useValue: { verifyAsync: jest.fn(), sign: jest.fn() } },
        { provide: Reflector, useValue: { get: jest.fn() } },
        { provide: 'IdentityRepository', useValue: { findOneBy: jest.fn() } },
        { provide: 'StaffMembershipRepository', useValue: { findByIdentityId: jest.fn() } },
        { provide: AccessDecisionService, useValue: { canPerform: jest.fn() } },
        { provide: BreakGlassService, useValue: { canBreakGlass: jest.fn() } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<StatsController>(StatsController);
    statsService = moduleFixture.get<StatsService>(StatsService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('DASHBOARD_READ_ROLES devrait être défini', () => {
      expect(DASHBOARD_READ_ROLES).toBeDefined();
    });

    it('READ devrait inclure les rôles cliniques et secrétaires', () => {
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('médecin simple peut voir les stats de consultations', () => {
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('secrétaire peut voir les stats de patients', () => {
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });

    it('ne devrait plus avoir de userRepository injecté directement', () => {
      expect((controller as any).userRepository).toBeUndefined();
    });
  });
});
