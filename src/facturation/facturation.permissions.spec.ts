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
import { CompteFinancierService } from './compte-financier.service';
import { AssuranceCalculationService } from './assurance-calculation.service';
import { PaymentAuthorizationService } from './payment-authorization.service';
import { DevisService } from './devis.service';
import { PackageMedicalService } from './package-medical.service';
import { StatistiqueService } from './statistique.service';
import { CaisseService } from './caisse.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { CapabilityService } from '../staff/services/capability.service';
import {
  BILLING_CREATE_ROLES,
  BILLING_READ_ROLES,
  BILLING_UPDATE_ROLES,
  BILLING_VALIDATE_ROLES,
  BILLING_DISCOUNT_ROLES,
  BILLING_DELETE_ROLES,
  BILLING_REFUND_ROLES,
  BILLING_CAUTION_ROLES,
  BILLING_REPORT_ROLES,
  BILLING_EXPORT_ROLES,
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
        { provide: CapabilityService, useValue: { hasCapability: jest.fn().mockResolvedValue(false), getCapabilities: jest.fn().mockResolvedValue([]) } },
        // Nouveaux services injectés dans le controller
        { provide: CompteFinancierService, useValue: { getComptes: jest.fn(), getCompte: jest.fn(), getOrCreateCompte: jest.fn(), recalculerCompte: jest.fn(), lierFacture: jest.fn() } },
        { provide: AssuranceCalculationService, useValue: { getPrisesEnCharge: jest.fn(), createPriseEnCharge: jest.fn(), calculerRepartition: jest.fn() } },
        { provide: PaymentAuthorizationService, useValue: { authorize: jest.fn() } },
        { provide: DevisService, useValue: { create: jest.fn(), findAll: jest.fn(), findOne: jest.fn(), update: jest.fn(), valider: jest.fn(), refuser: jest.fn(), transformerEnFacture: jest.fn() } },
        { provide: PackageMedicalService, useValue: { create: jest.fn(), findAll: jest.fn(), findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), genererFacture: jest.fn() } },
        { provide: StatistiqueService, useValue: { getStatistiques: jest.fn(), getStatsMoyensPaiement: jest.fn(), getStatistiquesRemises: jest.fn() } },
        { provide: CaisseService, useValue: { getCaisse: jest.fn(), ouvrirCaisse: jest.fn(), fermerCaisse: jest.fn(), mouvementCaisse: jest.fn() } },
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
      expect(BILLING_DISCOUNT_ROLES).toBeDefined();
      expect(BILLING_DELETE_ROLES).toBeDefined();
      expect(BILLING_REFUND_ROLES).toBeDefined();
      expect(BILLING_CAUTION_ROLES).toBeDefined();
      expect(BILLING_REPORT_ROLES).toBeDefined();
      expect(BILLING_EXPORT_ROLES).toBeDefined();
    });

    it('READ devrait être plus permissif que CREATE', () => {
      expect(BILLING_READ_ROLES.length).toBeGreaterThanOrEqual(BILLING_CREATE_ROLES.length);
    });

    it('DELETE devrait être très restreint', () => {
      expect(BILLING_DELETE_ROLES.length).toBeLessThanOrEqual(BILLING_CREATE_ROLES.length);
    });

    it('REPORT devrait être plus restrictif que READ', () => {
      expect(BILLING_REPORT_ROLES.length).toBeLessThan(BILLING_READ_ROLES.length);
    });

    it('EXPORT devrait être plus restrictif que REPORT', () => {
      expect(BILLING_EXPORT_ROLES.length).toBeLessThanOrEqual(BILLING_REPORT_ROLES.length);
    });

    it('CAUTION devrait être plus restrictif que READ', () => {
      expect(BILLING_CAUTION_ROLES.length).toBeLessThan(BILLING_READ_ROLES.length);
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

    it('roles financiers et direction peuvent lire les factures', () => {
      // BILLING_READ_ROLES reste large pour la lecture courante
      expect(BILLING_READ_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_READ_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(BILLING_READ_ROLES).toContain(StaffRole.COMPTABLE);
      expect(BILLING_READ_ROLES).toContain(StaffRole.CAISSIER);
      // ✅ Refonte RBAC v2 : le PHARMACIEN opérationnel n'a AUCUN accès financier
      expect(BILLING_READ_ROLES).not.toContain(StaffRole.PHARMACIEN);
      // ✅ Les gestionnaires de pôle accèdent aux factures de leur périmètre
      expect(BILLING_READ_ROLES).toContain(StaffRole.ADMIN_PHARMACIE);
      expect(BILLING_READ_ROLES).toContain(StaffRole.ADMIN_LABO_IMAGERIE);
      expect(BILLING_READ_ROLES).not.toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('validation restreinte aux roles autorises', () => {
      expect(BILLING_VALIDATE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_VALIDATE_ROLES).toContain(StaffRole.COMPTABLE);
      expect(BILLING_VALIDATE_ROLES).toContain(StaffRole.CAISSIER);
      // ✅ Les gestionnaires de pôle valident les factures de leur périmètre
      expect(BILLING_VALIDATE_ROLES).toContain(StaffRole.ADMIN_PHARMACIE);
      expect(BILLING_VALIDATE_ROLES).toContain(StaffRole.ADMIN_LABO_IMAGERIE);
      expect(BILLING_VALIDATE_ROLES).not.toContain(StaffRole.PHARMACIEN);
      expect(BILLING_VALIDATE_ROLES.length).toBe(7);
    });

    it('suppression tres restreinte (SUPER_ADMIN seulement)', () => {
      expect(BILLING_DELETE_ROLES).not.toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_DELETE_ROLES).toContain(StaffRole.SUPER_ADMIN);
      expect(BILLING_DELETE_ROLES.length).toBe(1);
    });

    it('remise reservee a la direction et a la comptabilite', () => {
      expect(BILLING_DISCOUNT_ROLES).toContain(StaffRole.SUPER_ADMIN);
      expect(BILLING_DISCOUNT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_DISCOUNT_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(BILLING_DISCOUNT_ROLES).toContain(StaffRole.COMPTABLE);
      // ❌ Le caissier, les secrétaires et les gestionnaires de pôle ne
      // peuvent pas accorder de remise.
      expect(BILLING_DISCOUNT_ROLES).not.toContain(StaffRole.CAISSIER);
      expect(BILLING_DISCOUNT_ROLES).not.toContain(StaffRole.SECRETAIRE);
      expect(BILLING_DISCOUNT_ROLES).not.toContain(StaffRole.ADMIN_PHARMACIE);
      expect(BILLING_DISCOUNT_ROLES.length).toBe(4);
    });

    it('reporting finance doit rester plus restrictif que la lecture courante', () => {
      expect(BILLING_REPORT_ROLES).toContain(StaffRole.SUPER_ADMIN);
      expect(BILLING_REPORT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_REPORT_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(BILLING_REPORT_ROLES).toContain(StaffRole.COMPTABLE);
      expect(BILLING_REPORT_ROLES).not.toContain(StaffRole.CAISSIER);
      expect(BILLING_REPORT_ROLES).not.toContain(StaffRole.SECRETAIRE);
    });

    it('export pdf doit etre plus restrictif que les rapports', () => {
      expect(BILLING_EXPORT_ROLES).toContain(StaffRole.SUPER_ADMIN);
      expect(BILLING_EXPORT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_EXPORT_ROLES).toContain(StaffRole.COMPTABLE);
      expect(BILLING_EXPORT_ROLES).not.toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(BILLING_EXPORT_ROLES.length).toBe(3);
    });

    it('gestion des cautions doit etre isolee', () => {
      expect(BILLING_CAUTION_ROLES).toContain(StaffRole.SUPER_ADMIN);
      expect(BILLING_CAUTION_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(BILLING_CAUTION_ROLES).toContain(StaffRole.COMPTABLE);
      expect(BILLING_CAUTION_ROLES).toContain(StaffRole.CAISSIER);
      expect(BILLING_CAUTION_ROLES).not.toContain(StaffRole.SECRETAIRE);
      expect(BILLING_CAUTION_ROLES).not.toContain(StaffRole.PHARMACIEN);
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

    it('medecin ne peut pas acceder aux finances (securite renforcee)', () => {
      const medecin = StaffRole.MEDECIN_SIMPLE;
      expect(BILLING_READ_ROLES).not.toContain(medecin);
      expect(BILLING_CREATE_ROLES).not.toContain(medecin);
    });

    it('admin a tous les droits sauf suppression', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(BILLING_CREATE_ROLES).toContain(admin);
      expect(BILLING_READ_ROLES).toContain(admin);
      expect(BILLING_UPDATE_ROLES).toContain(admin);
      expect(BILLING_VALIDATE_ROLES).toContain(admin);
      // Suppression reservee au SUPER_ADMIN (securite financiere renforcee)
      expect(BILLING_DELETE_ROLES).not.toContain(admin);
    });
  });

  describe('🔄 COHÉRENCE', () => {
    it('pas de doublons dans chaque groupe', () => {
      const groups = [
        BILLING_CREATE_ROLES,
        BILLING_READ_ROLES,
        BILLING_UPDATE_ROLES,
        BILLING_VALIDATE_ROLES,
        BILLING_DISCOUNT_ROLES,
        BILLING_DELETE_ROLES,
      ];

      groups.forEach(group => {
        const uniqueSize = new Set(group).size;
        expect(uniqueSize).toBe(group.length);
      });
    });
  });
});
