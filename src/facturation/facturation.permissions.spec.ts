/**
 * 🔐 src/facturation/facturation.permissions.spec.ts
 *
 * Tests de permissions pour FacturationController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { FacturationController } from './facturation.controller';
import { FacturationService } from './facturation.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  BILLING_CREATE_ROLES,
  BILLING_READ_ROLES,
  BILLING_UPDATE_ROLES,
  BILLING_VALIDATE_ROLES,
  BILLING_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 FacturationController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: FacturationController;
  let facturationService: FacturationService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [FacturationController],
      providers: [
        {
          provide: FacturationService,
          useValue: {
            createFacture: jest.fn(),
            getFactures: jest.fn(),
            getFactureById: jest.fn(),
            updateFacture: jest.fn(),
            deleteFacture: jest.fn(),
            validerFacture: jest.fn(),
            appliquerRemise: jest.fn(),
            createPaiement: jest.fn(),
            confirmPaiement: jest.fn(),
            annulerPaiement: jest.fn(),
            getStatistiquesFacturation: jest.fn(),
            getStatsMoyensPaiement: jest.fn(),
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
    controller = moduleFixture.get<FacturationController>(FacturationController);
    facturationService = moduleFixture.get<FacturationService>(FacturationService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les BILLING_*_ROLES devraient être définis', () => {
      expect(BILLING_CREATE_ROLES).toBeDefined();
      expect(BILLING_READ_ROLES).toBeDefined();
      expect(BILLING_UPDATE_ROLES).toBeDefined();
      expect(BILLING_VALIDATE_ROLES).toBeDefined();
      expect(BILLING_DELETE_ROLES).toBeDefined();
    });

    it('READ devrait être plus permissif que CREATE', () => {
      expect(BILLING_READ_ROLES.length).toBeGreaterThanOrEqual(BILLING_CREATE_ROLES.length);
    });

    it('DELETE devrait être très restreint', () => {
      expect(BILLING_DELETE_ROLES.length).toBeLessThanOrEqual(BILLING_CREATE_ROLES.length);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('secrétaires et admins peuvent créer les factures', () => {
      expect(BILLING_CREATE_ROLES).toContain(StaffRole.SECRETAIRE);
      expect(BILLING_CREATE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('stagiaires ne peuvent pas créer les factures', () => {
      expect(BILLING_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(BILLING_CREATE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });

    it('rôles cliniques peuvent lire les factures', () => {
      expect(BILLING_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(BILLING_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(BILLING_READ_ROLES).toContain(StaffRole.PHARMACIEN);
    });

    it('validation restreinte à admin/direction', () => {
      expect(BILLING_VALIDATE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_VALIDATE_ROLES.length).toBeLessThanOrEqual(2);
    });

    it('suppression très restreinte (admin seulement)', () => {
      expect(BILLING_DELETE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_DELETE_ROLES.length).toBe(1);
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
    it('secrétaire peut créer mais pas valider', () => {
      const secretaire = StaffRole.SECRETAIRE;
      expect(BILLING_CREATE_ROLES).toContain(secretaire);
      expect(BILLING_VALIDATE_ROLES).not.toContain(secretaire);
    });

    it('médecin peut lire mais pas créer', () => {
      const medecin = StaffRole.MEDECIN_SIMPLE;
      expect(BILLING_READ_ROLES).toContain(medecin);
      expect(BILLING_CREATE_ROLES).not.toContain(medecin);
    });

    it('admin a tous les droits', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(BILLING_CREATE_ROLES).toContain(admin);
      expect(BILLING_READ_ROLES).toContain(admin);
      expect(BILLING_UPDATE_ROLES).toContain(admin);
      expect(BILLING_VALIDATE_ROLES).toContain(admin);
      expect(BILLING_DELETE_ROLES).toContain(admin);
    });
  });

  describe('🔄 COHÉRENCE', () => {
    it('pas de doublons dans chaque groupe', () => {
      const groups = [
        BILLING_CREATE_ROLES,
        BILLING_READ_ROLES,
        BILLING_UPDATE_ROLES,
        BILLING_VALIDATE_ROLES,
        BILLING_DELETE_ROLES,
      ];

      groups.forEach(group => {
        const uniqueSize = new Set(group).size;
        expect(uniqueSize).toBe(group.length);
      });
    });
  });
});
