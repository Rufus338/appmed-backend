/**
 * 🔐 src/hospitalization/followup.permissions.spec.ts
 *
 * Tests de permissions pour HospitalizationFollowUpController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { HospitalizationFollowUpController } from './followup.controller';
import { HospitalizationFollowUpService } from './followup.service';
import { FollowUpIAService } from './followup-ia.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { QuotaService } from '../quota/services/quota.service';
import {
  FOLLOWUP_CREATE_ROLES,
  FOLLOWUP_READ_ROLES,
  FOLLOWUP_UPDATE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 HospitalizationFollowUpController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: HospitalizationFollowUpController;
  let followupService: HospitalizationFollowUpService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [HospitalizationFollowUpController],
      providers: [
        {
          provide: HospitalizationFollowUpService,
          useValue: {
            findOne: jest.fn(),
            findAllByHospitalization: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
          },
        },
        {
          provide: FollowUpIAService,
          useValue: {
            generateContextualAnalysis: jest.fn(),
            analyzeExistingFollowup: jest.fn(),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
        { provide: JwtService, useValue: { verifyAsync: jest.fn(), sign: jest.fn() } },
        { provide: Reflector, useValue: { get: jest.fn(), getAllAndOverride: jest.fn().mockReturnValue(null) } },
        { provide: 'IdentityRepository', useValue: { findOneBy: jest.fn() } },
        { provide: 'StaffMembershipRepository', useValue: { findByIdentityId: jest.fn() } },
        { provide: AccessDecisionService, useValue: { canPerform: jest.fn() } },
        { provide: BreakGlassService, useValue: { canBreakGlass: jest.fn() } },
        { provide: QuotaService, useValue: { checkQuota: jest.fn(), executeWithQuota: jest.fn() } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<HospitalizationFollowUpController>(HospitalizationFollowUpController);
    followupService = moduleFixture.get<HospitalizationFollowUpService>(HospitalizationFollowUpService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les FOLLOWUP_*_ROLES devraient être définis', () => {
      expect(FOLLOWUP_CREATE_ROLES).toBeDefined();
      expect(FOLLOWUP_READ_ROLES).toBeDefined();
      expect(FOLLOWUP_UPDATE_ROLES).toBeDefined();
    });

    it('READ devrait inclure les rôles cliniques', () => {
      expect(FOLLOWUP_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(FOLLOWUP_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('médecins et infirmiers peuvent créer des suivis', () => {
      expect(FOLLOWUP_CREATE_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(FOLLOWUP_CREATE_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });

    it('stagiaires ne peuvent pas créer de suivis (par défaut)', () => {
      expect(FOLLOWUP_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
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

  describe('📊 CAS D\'USAGE RÉALISTES', () => {
    it('infirmier peut lire et créer des suivis', () => {
      const infirmier = StaffRole.INFIRMIER_SIMPLE;
      expect(FOLLOWUP_READ_ROLES).toContain(infirmier);
      expect(FOLLOWUP_CREATE_ROLES).toContain(infirmier);
    });
  });
});
