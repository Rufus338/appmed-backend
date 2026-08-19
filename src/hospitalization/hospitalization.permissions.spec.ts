/**
 * 🔐 src/hospitalization/hospitalization.permissions.spec.ts
 *
 * Tests de permissions pour HospitalizationController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { HospitalizationController } from './hospitalization.controller';
import { HospitalizationService } from './hospitalization.service';
import { HospitalizationFollowUpService } from './followup.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { QuotaService } from '../quota/services/quota.service';
import {
  HOSPITALIZATION_CREATE_ROLES,
  HOSPITALIZATION_READ_ROLES,
  HOSPITALIZATION_UPDATE_ROLES,
  HOSPITALIZATION_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 HospitalizationController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: HospitalizationController;
  let hospitalizationService: HospitalizationService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [HospitalizationController],
      providers: [
        {
          provide: HospitalizationService,
          useValue: {
            findAll: jest.fn(),
            findOne: jest.fn(),
            findByPatient: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            getPatientsCritiques: jest.fn(),
            getSortiesPrevues: jest.fn(),
            getTerminatedHospitalizationsStats: jest.fn(),
            setPendingDischarge: jest.fn(),
            dischargePatient: jest.fn(),
            transferPatient: jest.fn(),
            reopenHospitalization: jest.fn(),
          },
        },
        {
          provide: HospitalizationFollowUpService,
          useValue: {
            findAllByHospitalization: jest.fn().mockResolvedValue([]),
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
    controller = moduleFixture.get<HospitalizationController>(HospitalizationController);
    hospitalizationService = moduleFixture.get<HospitalizationService>(HospitalizationService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les HOSPITALIZATION_*_ROLES devraient être définis', () => {
      expect(HOSPITALIZATION_CREATE_ROLES).toBeDefined();
      expect(HOSPITALIZATION_READ_ROLES).toBeDefined();
      expect(HOSPITALIZATION_UPDATE_ROLES).toBeDefined();
      expect(HOSPITALIZATION_DELETE_ROLES).toBeDefined();
    });

    it('READ devrait être plus permissif que CREATE', () => {
      expect(HOSPITALIZATION_READ_ROLES.length).toBeGreaterThanOrEqual(HOSPITALIZATION_CREATE_ROLES.length);
    });

    it('DELETE devrait être très restreint', () => {
      expect(HOSPITALIZATION_DELETE_ROLES.length).toBeLessThanOrEqual(HOSPITALIZATION_CREATE_ROLES.length);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('médecins peuvent créer hospitalisations', () => {
      expect(HOSPITALIZATION_CREATE_ROLES).toContain(StaffRole.MEDECIN_CHEF_SERVICE);
      expect(HOSPITALIZATION_CREATE_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
    });

    it('stagiaires ne peuvent pas créer hospitalisations', () => {
      expect(HOSPITALIZATION_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(HOSPITALIZATION_CREATE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });

    it('rôles cliniques peuvent lire hospitalisations', () => {
      expect(HOSPITALIZATION_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(HOSPITALIZATION_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(HOSPITALIZATION_READ_ROLES).toContain(StaffRole.PHARMACIEN);
    });

    it('suppression très restreinte (directeur/admin/superadmin)', () => {
      expect(HOSPITALIZATION_DELETE_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(HOSPITALIZATION_DELETE_ROLES).toContain(StaffRole.SUPER_ADMIN);
      // ADMIN_HOPITAL + MEDECIN_DIRECTEUR + SUPER_ADMIN = 3 (règle métier v6.0)
      expect(HOSPITALIZATION_DELETE_ROLES.length).toBeLessThanOrEqual(3);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });

    it('ne devrait pas avoir getUserIdFromStructureId privée', () => {
      expect((controller as any).getUserIdFromStructureId).toBeUndefined();
    });
  });

  describe('📊 CAS D\'USAGE RÉALISTES', () => {
    it('médecin chef peut créer et mettre à jour', () => {
      const medecin = StaffRole.MEDECIN_CHEF_SERVICE;
      expect(HOSPITALIZATION_CREATE_ROLES).toContain(medecin);
      expect(HOSPITALIZATION_UPDATE_ROLES).toContain(medecin);
    });

    it('infirmier peut lire mais pas supprimer', () => {
      const infirmier = StaffRole.INFIRMIER_SIMPLE;
      expect(HOSPITALIZATION_READ_ROLES).toContain(infirmier);
      expect(HOSPITALIZATION_DELETE_ROLES).not.toContain(infirmier);
    });

    it('admin a tous les droits', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(HOSPITALIZATION_READ_ROLES).toContain(admin);
      expect(HOSPITALIZATION_DELETE_ROLES).toContain(admin);
      expect(HOSPITALIZATION_UPDATE_ROLES).toContain(admin);
      // Création limitée aux médecins
      expect(HOSPITALIZATION_CREATE_ROLES).toContain(admin);
    });
  });

  describe('🔄 COHÉRENCE', () => {
    it('pas de doublons dans chaque groupe', () => {
      const groups = [
        HOSPITALIZATION_CREATE_ROLES,
        HOSPITALIZATION_READ_ROLES,
        HOSPITALIZATION_UPDATE_ROLES,
        HOSPITALIZATION_DELETE_ROLES,
      ];

      groups.forEach(group => {
        const uniqueSize = new Set(group).size;
        expect(uniqueSize).toBe(group.length);
      });
    });
  });
});
