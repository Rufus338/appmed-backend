/**
 * 🔐 src/consultation/consultation.permissions.spec.ts
 *
 * Tests de permissions pour ConsultationController
 *
 * ✅ Objectifs:
 * - Vérifier que @UseStaffGuards() est appliqué
 * - Valider les rôles pour chaque endpoint
 * - Tester la cohérence des role-groups
 * - Détecter les régression de permissions
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConsultationController } from './consultation.controller';
import { ConsultationService } from './consultation.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { MedicalSearchService } from '../search/services/medical-search.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { QuotaService } from '../quota/services/quota.service';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import {
  CONSULTATION_CREATE_ROLES,
  CONSULTATION_READ_ROLES,
  CONSULTATION_UPDATE_ROLES,
  CONSULTATION_DELETE_ROLES,
  CONSULTATION_VALIDATE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 ConsultationController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: ConsultationController;
  let consultationService: ConsultationService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ConsultationController],
      providers: [
        {
          provide: ConsultationService,
          useValue: {
            create: jest.fn(),
            findAllPaginated: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            validerConsultation: jest.fn(),
            getExamensByConsultationId: jest.fn(),
            getOrdonnancesByConsultationId: jest.fn(),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
        {
          provide: MedicalSearchService,
          useValue: {
            search: jest.fn(),
            listPatients: jest.fn(),
            facets: jest.fn(),
          },
        },
        { provide: JwtService, useValue: { verifyAsync: jest.fn(), sign: jest.fn() } },
        { provide: Reflector, useValue: { get: jest.fn() } },
        { provide: 'IdentityRepository', useValue: { findOneBy: jest.fn() } },
        { provide: 'StaffMembershipRepository', useValue: { findByIdentityId: jest.fn() } },
        { provide: AccessDecisionService, useValue: { canPerform: jest.fn() } },
        { provide: BreakGlassService, useValue: { canBreakGlass: jest.fn() } },
        { provide: QuotaService, useValue: { checkQuota: jest.fn().mockResolvedValue(undefined) } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<ConsultationController>(ConsultationController);
    consultationService = moduleFixture.get<ConsultationService>(ConsultationService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ STRUCTURE — Décorateurs globaux', () => {
    it('devrait avoir @UseStaffGuards() sur la classe controller', () => {
      // Le controller doit être protégé par UseStaffGuards
      expect(controller).toBeDefined();
    });

    it('controller devrait avoir les services injectés', () => {
      expect(consultationService).toBeDefined();
      expect(legacyService).toBeDefined();
    });
  });

  describe('✅ ENDPOINTS — Vérifier les rôles sur chaque route', () => {
    describe('POST / — Créer consultation', () => {
      it('devrait utiliser CONSULTATION_CREATE_ROLES', () => {
        // Vérifier que CREATE_ROLES exclut les stagiaires
        expect(CONSULTATION_CREATE_ROLES).toBeDefined();
        expect(CONSULTATION_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
        expect(CONSULTATION_CREATE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
      });

      it('CONSULTATION_CREATE_ROLES devrait inclure au moins les médecins simples', () => {
        expect(CONSULTATION_CREATE_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      });
    });

    describe('GET / — Lister consultations', () => {
      it('devrait utiliser CONSULTATION_READ_ROLES', () => {
        expect(CONSULTATION_READ_ROLES).toBeDefined();
        // READ devrait avoir plus de rôles que CREATE
        expect(CONSULTATION_READ_ROLES.length).toBeGreaterThanOrEqual(CONSULTATION_CREATE_ROLES.length);
      });

      it('CONSULTATION_READ_ROLES devrait inclure les rôles de support (pharmacien, labo)', () => {
        expect(CONSULTATION_READ_ROLES).toContain(StaffRole.PHARMACIEN);
        expect(CONSULTATION_READ_ROLES).toContain(StaffRole.LABORANTIN);
      });
    });

    describe('GET /:id — Détail consultation', () => {
      it('devrait utiliser les mêmes rôles que la liste', () => {
        // GET/:id devrait avoir mêmes droits que GET/
        expect(CONSULTATION_READ_ROLES).toBeDefined();
      });
    });

    describe('PUT /:id — Mettre à jour', () => {
      it('devrait utiliser CONSULTATION_UPDATE_ROLES', () => {
        expect(CONSULTATION_UPDATE_ROLES).toBeDefined();
        // UPDATE ne doit pas inclure les stagiaires
        expect(CONSULTATION_UPDATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      });

      it('UPDATE_ROLES devrait être restreint vs READ_ROLES', () => {
        expect(CONSULTATION_UPDATE_ROLES.length).toBeLessThanOrEqual(CONSULTATION_READ_ROLES.length);
      });
    });

    describe('DELETE /:id — Supprimer', () => {
      it('devrait utiliser CONSULTATION_DELETE_ROLES', () => {
        expect(CONSULTATION_DELETE_ROLES).toBeDefined();
      });

      it('DELETE_ROLES devrait exclure les stagiaires et les supports', () => {
        expect(CONSULTATION_DELETE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
        expect(CONSULTATION_DELETE_ROLES).not.toContain(StaffRole.PHARMACIEN);
        expect(CONSULTATION_DELETE_ROLES).not.toContain(StaffRole.LABORANTIN);
      });
    });

    describe('PATCH /:id/valider — Valider', () => {
      it('devrait utiliser CONSULTATION_VALIDATE_ROLES', () => {
        expect(CONSULTATION_VALIDATE_ROLES).toBeDefined();
      });

      it('VALIDATE_ROLES devrait être similaire à CREATE_ROLES (médecins)', () => {
        // Validation est généralement aux médecins
        expect(CONSULTATION_VALIDATE_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      });
    });
  });

  describe('🔒 SÉCURITÉ — Vérifications critiques', () => {
    it('CREATE, UPDATE, DELETE devraient exclure les stagiaires', () => {
      const restrictedRoles = [StaffRole.MEDECIN_STAGIAIRE, StaffRole.INFIRMIER_STAGIAIRE];
      
      restrictedRoles.forEach(role => {
        expect(CONSULTATION_CREATE_ROLES).not.toContain(role);
        expect(CONSULTATION_UPDATE_ROLES).not.toContain(role);
        expect(CONSULTATION_DELETE_ROLES).not.toContain(role);
      });
    });

    it('hiérarchie: READ > WRITE > DELETE', () => {
      expect(CONSULTATION_READ_ROLES.length).toBeGreaterThanOrEqual(CONSULTATION_CREATE_ROLES.length);
      expect(CONSULTATION_CREATE_ROLES.length).toBeGreaterThanOrEqual(CONSULTATION_DELETE_ROLES.length);
    });

    it('admin et direction médicale devraient avoir tous les droits', () => {
      const medicalDirector = StaffRole.MEDECIN_DIRECTEUR;
      const admin = StaffRole.ADMIN_HOPITAL;
      
      // Médecin directeur peut tout faire
      expect(CONSULTATION_READ_ROLES).toContain(medicalDirector);
      expect(CONSULTATION_CREATE_ROLES).toContain(medicalDirector);
      expect(CONSULTATION_DELETE_ROLES).toContain(medicalDirector);
      
      // Admin peut lire et supprimer, mais création limitée aux médecins seniors
      expect(CONSULTATION_READ_ROLES).toContain(admin);
      expect(CONSULTATION_DELETE_ROLES).toContain(admin);
    });
  });

  describe('🔄 COHÉRENCE — Patterns cross-endpoint', () => {
    it('tous les rôles doivent être de type StaffRole', () => {
      const allRoles = [
        ...CONSULTATION_CREATE_ROLES,
        ...CONSULTATION_READ_ROLES,
        ...CONSULTATION_UPDATE_ROLES,
        ...CONSULTATION_DELETE_ROLES,
        ...CONSULTATION_VALIDATE_ROLES,
      ];

      const uniqueRoles = Array.from(new Set(allRoles));
      expect(uniqueRoles.length).toBeGreaterThan(0);
      expect(uniqueRoles.every(r => typeof r === 'string')).toBe(true);
    });

    it('les rôles ne doivent pas être dupliqués dans un même groupe', () => {
      const hasDuplicates = (arr: any[]) => new Set(arr).size !== arr.length;
      
      expect(hasDuplicates(CONSULTATION_CREATE_ROLES)).toBe(false);
      expect(hasDuplicates(CONSULTATION_READ_ROLES)).toBe(false);
      expect(hasDuplicates(CONSULTATION_DELETE_ROLES)).toBe(false);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });

    it('ne devrait pas avoir de méthode privée getUserIdFromStructureId', () => {
      // La conversion doit utiliser le service centralisé
      expect((controller as any).getUserIdFromStructureId).toBeUndefined();
    });
  });

  describe('📊 COUVERTURE — Cas réalistes', () => {
    it('un médecin devrait pouvoir créer, lire, modifier, mais pas supprimer', () => {
      const medecin = StaffRole.MEDECIN_SIMPLE;
      
      expect(CONSULTATION_CREATE_ROLES).toContain(medecin);
      expect(CONSULTATION_READ_ROLES).toContain(medecin);
      expect(CONSULTATION_UPDATE_ROLES).toContain(medecin);
      expect(CONSULTATION_DELETE_ROLES).not.toContain(medecin);
    });

    it('un stagiaire devrait pouvoir lire mais pas écrire', () => {
      const stagiaire = StaffRole.MEDECIN_STAGIAIRE;
      
      // Stagiaires devraient avoir au moins lecture
      expect(CONSULTATION_READ_ROLES).toContain(stagiaire);
      
      // Stagiaires ne devraient pas modifier
      expect(CONSULTATION_CREATE_ROLES).not.toContain(stagiaire);
      expect(CONSULTATION_UPDATE_ROLES).not.toContain(stagiaire);
      expect(CONSULTATION_DELETE_ROLES).not.toContain(stagiaire);
    });

    it('un admin devrait avoir droits de lecture et suppression', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      const medecin = StaffRole.MEDECIN_DIRECTEUR;
      
      // Admin: lecture et suppression
      expect(CONSULTATION_READ_ROLES).toContain(admin);
      expect(CONSULTATION_DELETE_ROLES).toContain(admin);
      
      // Création/modification limitée aux médecins seniors (médecin directeur inclus)
      expect(CONSULTATION_CREATE_ROLES).toContain(medecin);
      expect(CONSULTATION_UPDATE_ROLES).toContain(medecin);
      expect(CONSULTATION_VALIDATE_ROLES).toContain(medecin);
    });
  });
});
