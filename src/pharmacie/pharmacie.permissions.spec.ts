/**
 * 🔐 src/pharmacie/pharmacie.permissions.spec.ts
 *
 * Tests de permissions pour PharmacieController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { PharmacieController } from './pharmacie.controller';
import { PharmacieService } from './pharmacie.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  MEDICATION_CREATE_ROLES,
  MEDICATION_READ_ROLES,
  MEDICATION_UPDATE_ROLES,
  MEDICATION_DELETE_ROLES,
  STOCK_MANAGEMENT_ROLES,
  DISPENSATION_CREATE_ROLES,
  DISPENSATION_DISPENSE_ROLES,
  DISPENSATION_READ_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 PharmacieController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: PharmacieController;
  let pharmacieService: PharmacieService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [PharmacieController],
      providers: [
        {
          provide: PharmacieService,
          useValue: {
            createMedicament: jest.fn(),
            getMedicaments: jest.fn(),
            getMedicament: jest.fn(),
            updateMedicament: jest.fn(),
            deleteMedicament: jest.fn(),
            getStocks: jest.fn(),
            getStocksFaibles: jest.fn(),
            createEntree: jest.fn(),
            validerEntree: jest.fn(),
            creerDispensation: jest.fn(),
            dispenser: jest.fn(),
            getDispensationsByOrdonnance: jest.fn(),
            getDispensationsByPatient: jest.fn(),
            getDispensation: jest.fn(),
            getDispensations: jest.fn(),
            getInventaires: jest.fn(),
            getSorties: jest.fn(),
            getPharmacieStats: jest.fn(),
            getRupturesStock: jest.fn(),
            getPeremptionsProches: jest.fn(),
            getTopDispensations: jest.fn(),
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
    controller = moduleFixture.get<PharmacieController>(PharmacieController);
    pharmacieService = moduleFixture.get<PharmacieService>(PharmacieService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification des groupes', () => {
    it('MEDICATION_*_ROLES doivent être définis', () => {
      expect(MEDICATION_CREATE_ROLES).toBeDefined();
      expect(MEDICATION_READ_ROLES).toBeDefined();
      expect(MEDICATION_UPDATE_ROLES).toBeDefined();
      expect(MEDICATION_DELETE_ROLES).toBeDefined();
    });

    it('STOCK_MANAGEMENT_ROLES doit être défini', () => {
      expect(STOCK_MANAGEMENT_ROLES).toBeDefined();
      expect(Array.isArray(STOCK_MANAGEMENT_ROLES)).toBe(true);
      expect(STOCK_MANAGEMENT_ROLES.length).toBeGreaterThan(0);
    });

    it('DISPENSATION_*_ROLES doivent être définis', () => {
      expect(DISPENSATION_CREATE_ROLES).toBeDefined();
      expect(DISPENSATION_DISPENSE_ROLES).toBeDefined();
      expect(DISPENSATION_READ_ROLES).toBeDefined();
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des permissions', () => {
    it('création de médicaments restreinte aux pharmaciens et admins', () => {
      expect(MEDICATION_CREATE_ROLES).toContain(StaffRole.PHARMACIEN);
      expect(MEDICATION_CREATE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(MEDICATION_CREATE_ROLES).not.toContain(StaffRole.LABORANTIN);
    });

    it('lecture des médicaments permise aux rôles cliniques', () => {
      expect(MEDICATION_READ_ROLES.length).toBeGreaterThan(MEDICATION_CREATE_ROLES.length);
      expect(MEDICATION_READ_ROLES).toContain(StaffRole.PHARMACIEN);
      expect(MEDICATION_READ_ROLES).toContain(StaffRole.LABORANTIN);
    });

    it('suppression de médicaments très restrictive', () => {
      expect(MEDICATION_DELETE_ROLES).not.toContain(StaffRole.PHARMACIEN);
      expect(MEDICATION_DELETE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('dispensation permise aux infirmiers et pharmaciens', () => {
      expect(DISPENSATION_DISPENSE_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(DISPENSATION_DISPENSE_ROLES).toContain(StaffRole.PHARMACIEN);
      expect(DISPENSATION_DISPENSE_ROLES).not.toContain(StaffRole.LABORANTIN);
    });
  });

  describe('📊 STOCK MANAGEMENT — Permissions', () => {
    it('gestion des stocks permise aux rôles clés', () => {
      expect(STOCK_MANAGEMENT_ROLES).toContain(StaffRole.PHARMACIEN);
      expect(STOCK_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('gestion des stocks permise aux rôles clés (pharmaciens, admin, secrétaires)', () => {
      expect(STOCK_MANAGEMENT_ROLES).toContain(StaffRole.PHARMACIEN);
      expect(STOCK_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(STOCK_MANAGEMENT_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it('stagiaires ne gèrent pas les stocks', () => {
      expect(STOCK_MANAGEMENT_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(STOCK_MANAGEMENT_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });

    it('ne devrait pas avoir de getUserIdFromStructureId privée', () => {
      expect((controller as any).getUserIdFromStructureId).toBeUndefined();
    });
  });

  describe('🔄 COHÉRENCE — Patterns cross-groupe', () => {
    it('READ >= CREATE', () => {
      expect(MEDICATION_READ_ROLES.length).toBeGreaterThanOrEqual(MEDICATION_CREATE_ROLES.length);
      expect(DISPENSATION_READ_ROLES.length).toBeGreaterThanOrEqual(DISPENSATION_CREATE_ROLES.length);
    });

    it('CREATE >= DELETE', () => {
      expect(MEDICATION_CREATE_ROLES.length).toBeGreaterThanOrEqual(MEDICATION_DELETE_ROLES.length);
    });

    it('pas de doublons dans chaque groupe', () => {
      const groups = [
        MEDICATION_CREATE_ROLES,
        MEDICATION_READ_ROLES,
        MEDICATION_UPDATE_ROLES,
        MEDICATION_DELETE_ROLES,
        STOCK_MANAGEMENT_ROLES,
        DISPENSATION_CREATE_ROLES,
        DISPENSATION_DISPENSE_ROLES,
        DISPENSATION_READ_ROLES,
      ];

      groups.forEach(group => {
        const uniqueSize = new Set(group).size;
        expect(uniqueSize).toBe(group.length);
      });
    });
  });

  describe('📝 CAS D\'USAGE RÉALISTES', () => {
    it('pharmacien peut gérer les médicaments et stocks', () => {
      const pharma = StaffRole.PHARMACIEN;
      expect(MEDICATION_CREATE_ROLES).toContain(pharma);
      expect(MEDICATION_UPDATE_ROLES).toContain(pharma);
      expect(STOCK_MANAGEMENT_ROLES).toContain(pharma);
      expect(DISPENSATION_DISPENSE_ROLES).toContain(pharma);
    });

    it('infirmier peut dispenser mais pas créer des médicaments', () => {
      const infirmier = StaffRole.INFIRMIER_SIMPLE;
      expect(DISPENSATION_DISPENSE_ROLES).toContain(infirmier);
      expect(MEDICATION_CREATE_ROLES).not.toContain(infirmier);
    });

    it('laborantin peut lire mais pas écrire', () => {
      const labo = StaffRole.LABORANTIN;
      expect(MEDICATION_READ_ROLES).toContain(labo);
      expect(MEDICATION_CREATE_ROLES).not.toContain(labo);
      expect(DISPENSATION_DISPENSE_ROLES).not.toContain(labo);
    });

    it('admin a tous les droits sur la pharmacie', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(MEDICATION_CREATE_ROLES).toContain(admin);
      expect(MEDICATION_READ_ROLES).toContain(admin);
      expect(MEDICATION_UPDATE_ROLES).toContain(admin);
      expect(MEDICATION_DELETE_ROLES).toContain(admin);
      expect(STOCK_MANAGEMENT_ROLES).toContain(admin);
    });
  });
});
