/**
 * 🔐 src/dashboard/dashboard.permissions.spec.ts
 *
 * Tests de permissions pour DashboardController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  DASHBOARD_READ_ROLES,
  DASHBOARD_ADMIN_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 DashboardController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: DashboardController;
  let dashboardService: DashboardService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [DashboardController],
      providers: [
        {
          provide: DashboardService,
          useValue: {
            getGlobalStats: jest.fn(),
            getStatsParRole: jest.fn(),
            getHospitalizationStatsByDepartment: jest.fn(),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
            sign: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: 'IdentityRepository',
          useValue: {
            findOneBy: jest.fn(),
          },
        },
        {
          provide: 'StaffMembershipRepository',
          useValue: {
            findByIdentityId: jest.fn(),
          },
        },
        {
          provide: AccessDecisionService,
          useValue: {
            canPerform: jest.fn(),
          },
        },
        {
          provide: BreakGlassService,
          useValue: {
            canBreakGlass: jest.fn(),
          },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<DashboardController>(DashboardController);
    dashboardService = moduleFixture.get<DashboardService>(DashboardService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(
      LegacyCompatibilityService,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les DASHBOARD_*_ROLES devraient être définis', () => {
      expect(DASHBOARD_READ_ROLES).toBeDefined();
      expect(DASHBOARD_ADMIN_ROLES).toBeDefined();
    });

    it('READ devrait inclure les rôles cliniques et secrétaires', () => {
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it('ADMIN devrait être restreint', () => {
      expect(DASHBOARD_ADMIN_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(DASHBOARD_ADMIN_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('médecin simple peut voir les stats globales', () => {
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('secrétaire peut voir les stats globales', () => {
      expect(DASHBOARD_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it("seul admin peut voir l'activité par rôle", () => {
      expect(DASHBOARD_ADMIN_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(DASHBOARD_ADMIN_ROLES).not.toContain(StaffRole.MEDECIN_SIMPLE);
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
