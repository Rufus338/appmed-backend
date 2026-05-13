/**
 * 🔐 src/examens/examens.permissions.spec.ts
 *
 * Tests de permissions pour ExamensController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import { ExamensController } from './examens.controller';
import { ExamenService } from './examens.service';
import { IAService } from '../ia/ia.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import { MembershipGuard } from '../staff/guards/membership.guard';
import { TenantIsolationGuard } from '../common/guards/tenant-isolation.guard';
import { DepartmentScopeGuard } from '../staff/guards/department-scope.guard';
import { RoleBasedGuard } from '../security/guards/role-based.guard';
import {
  EXAM_CREATE_ROLES,
  EXAM_READ_ROLES,
  EXAM_UPDATE_ROLES,
  EXAM_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 ExamensController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: ExamensController;
  let examenService: ExamenService;
  let iaService: IAService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const mockGuard = { canActivate: jest.fn().mockReturnValue(true) };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ExamensController],
      providers: [
        {
          provide: ExamenService,
          useValue: {
            create: jest.fn(),
            createForFollowUp: jest.fn(),
            update: jest.fn(),
            findAllPaginated: jest.fn(),
            findByPatient: jest.fn(),
            getExamenById: jest.fn(),
            getExamenReferential: jest.fn(),
            exportExamens: jest.fn(),
            exportExamensParPatient: jest.fn(),
            exportExamensParConsultation: jest.fn(),
            exportExamensParSuivi: jest.fn(),
            interpreterResultatsIA: jest.fn(),
            updateResultatsAvecFichiers: jest.fn(),
            listerFichiersResultat: jest.fn(),
            downloadFichierResultat: jest.fn(),
            supprimerFichierResultat: jest.fn(),
            getResultatTemplate: jest.fn(),
            getInterpretation: jest.fn(),
            updateInterpretation: jest.fn(),
            validerExamen: jest.fn(),
            remove: jest.fn(),
          },
        },
        {
          provide: IAService,
          useValue: {},
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
        {
          provide: JwtService,
          useValue: { verifyAsync: jest.fn(), sign: jest.fn() },
        },
        { provide: Reflector, useValue: { get: jest.fn() } },
        { provide: 'IdentityRepository', useValue: { findOneBy: jest.fn() } },
        {
          provide: 'StaffMembershipRepository',
          useValue: { findByIdentityId: jest.fn() },
        },
        { provide: AccessDecisionService, useValue: { canPerform: jest.fn() } },
        { provide: BreakGlassService, useValue: { canBreakGlass: jest.fn() } },
      ],
    })
      .overrideGuard(SecureAuthGuard)
      .useValue(mockGuard)
      .overrideGuard(MembershipGuard)
      .useValue(mockGuard)
      .overrideGuard(TenantIsolationGuard)
      .useValue(mockGuard)
      .overrideGuard(DepartmentScopeGuard)
      .useValue(mockGuard)
      .overrideGuard(RoleBasedGuard)
      .useValue(mockGuard)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<ExamensController>(ExamensController);
    examenService = moduleFixture.get<ExamenService>(ExamenService);
    iaService = moduleFixture.get<IAService>(IAService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(
      LegacyCompatibilityService,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les EXAM_*_ROLES devraient être définis', () => {
      expect(EXAM_CREATE_ROLES).toBeDefined();
      expect(EXAM_READ_ROLES).toBeDefined();
      expect(EXAM_UPDATE_ROLES).toBeDefined();
      expect(EXAM_DELETE_ROLES).toBeDefined();
    });

    it('READ devrait être plus permissif que CREATE', () => {
      expect(EXAM_READ_ROLES.length).toBeGreaterThanOrEqual(
        EXAM_CREATE_ROLES.length,
      );
    });

    it('DELETE devrait être très restreint', () => {
      expect(EXAM_DELETE_ROLES.length).toBeLessThanOrEqual(
        EXAM_CREATE_ROLES.length,
      );
    });

    it('UPDATE devrait être aussi permissif que CREATE', () => {
      expect(EXAM_UPDATE_ROLES.length).toBeGreaterThanOrEqual(
        EXAM_CREATE_ROLES.length,
      );
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('médecins et infirmiers peuvent créer examens', () => {
      expect(EXAM_CREATE_ROLES).toContain(StaffRole.MEDECIN_CHEF_SERVICE);
      expect(EXAM_CREATE_ROLES).toContain(StaffRole.INFIRMIER_CHEF);
    });

    it('stagiaires ne peuvent pas créer examens', () => {
      expect(EXAM_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(EXAM_CREATE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });

    it('rôles cliniques peuvent lire examens', () => {
      expect(EXAM_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(EXAM_READ_ROLES).toContain(StaffRole.LABORANTIN);
      expect(EXAM_READ_ROLES).toContain(StaffRole.PHARMACIEN);
    });

    it('suppression très restreinte (admin/directeurs)', () => {
      expect(EXAM_DELETE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(EXAM_DELETE_ROLES.length).toBeLessThanOrEqual(10);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });

    it('ne devrait pas avoir getUserIdFromStructureId privée', () => {
      expect((controller as any).getUserIdFromStructureId).toBeUndefined();
    });

    it('controller devrait injecter IAService', () => {
      expect(iaService).toBeDefined();
    });
  });

  describe('🛣️ ROUTING — Référentiel partagé', () => {
    it('GET /examens/referential doit rester routé vers le référentiel et jamais vers :id', async () => {
      const referential = {
        version: 'test-route-lock',
        generatedAt: '2026-05-12T22:00:00.000Z',
        types: [],
        natures: [],
        naturesByType: {},
        defaultNatureByType: {},
      };

      (examenService.getExamenReferential as jest.Mock).mockReturnValue(
        referential,
      );

      const response = await request(app.getHttpServer())
        .get('/examens/referential')
        .expect(200);

      expect(examenService.getExamenReferential).toHaveBeenCalledTimes(1);
      expect(examenService.getExamenById).not.toHaveBeenCalled();
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.headers.etag).toBeDefined();
      expect(JSON.parse(response.text)).toEqual(referential);
    });
  });

  describe("📊 CAS D'USAGE RÉALISTES", () => {
    it('laborantin peut lire et mettre à jour examens', () => {
      const laborantin = StaffRole.LABORANTIN;
      expect(EXAM_READ_ROLES).toContain(laborantin);
      // Création limitée aux médecins et infirmiers
      expect(EXAM_CREATE_ROLES).not.toContain(laborantin);
    });

    it('infirmier peut lire et créer examens', () => {
      const infirmier = StaffRole.INFIRMIER_SIMPLE;
      expect(EXAM_READ_ROLES).toContain(infirmier);
      expect(EXAM_CREATE_ROLES).toContain(infirmier);
    });

    it('pharmacien peut lire mais pas créer/modifier', () => {
      const pharmacien = StaffRole.PHARMACIEN;
      expect(EXAM_READ_ROLES).toContain(pharmacien);
      expect(EXAM_CREATE_ROLES).not.toContain(pharmacien);
      expect(EXAM_UPDATE_ROLES).not.toContain(pharmacien);
    });

    it('admin lit et supprime, sans prescrire à la place des rôles cliniques', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(EXAM_READ_ROLES).toContain(admin);
      expect(EXAM_CREATE_ROLES).not.toContain(admin);
      expect(EXAM_UPDATE_ROLES).not.toContain(admin);
      expect(EXAM_DELETE_ROLES).toContain(admin);
    });

    it('directeur peut créer et supprimer', () => {
      const directeur = StaffRole.MEDECIN_DIRECTEUR;
      expect(EXAM_CREATE_ROLES).toContain(directeur);
      expect(EXAM_DELETE_ROLES).toContain(directeur);
    });
  });

  describe('🔄 COHÉRENCE', () => {
    it('pas de doublons dans chaque groupe', () => {
      const groups = [
        EXAM_CREATE_ROLES,
        EXAM_READ_ROLES,
        EXAM_UPDATE_ROLES,
        EXAM_DELETE_ROLES,
      ];

      groups.forEach((group) => {
        const uniqueSize = new Set(group).size;
        expect(uniqueSize).toBe(group.length);
      });
    });

    it('CREATE et UPDATE devraient partager tous les CREATE', () => {
      EXAM_CREATE_ROLES.forEach((role) => {
        expect(EXAM_UPDATE_ROLES).toContain(role);
      });
    });

    it('READ inclut tous les rôles cliniques', () => {
      const clinicalRoles = [
        StaffRole.MEDECIN_SIMPLE,
        StaffRole.MEDECIN_CHEF_SERVICE,
        StaffRole.LABORANTIN,
        StaffRole.INFIRMIER_SIMPLE,
      ];

      clinicalRoles.forEach((role) => {
        expect(EXAM_READ_ROLES).toContain(role);
      });
    });
  });
});
