/**
 * 🔐 src/ordonnance/ordonnance.permissions.spec.ts
 *
 * Tests de permissions pour OrdonnanceController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OrdonnanceController } from './ordonnance.controller';
import { OrdonnanceService } from './ordonnance.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  PRESCRIPTION_READ_ROLES,
  PRESCRIPTION_CREATE_ROLES,
  PRESCRIPTION_UPDATE_ROLES,
  PRESCRIPTION_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 OrdonnanceController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: OrdonnanceController;
  let ordonnanceService: OrdonnanceService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [OrdonnanceController],
      providers: [
        {
          provide: OrdonnanceService,
          useValue: {
            findByUser: jest.fn(),
            getOrdonnancesByConsultationId: jest.fn(),
            getOrdonnancesByPatientId: jest.fn(),
            exportCsvByConsultation: jest.fn(),
            exportPdfByConsultation: jest.fn(),
            create: jest.fn(),
            createForFollowUp: jest.fn(),
            update: jest.fn(),
            getOne: jest.fn(),
            remove: jest.fn(),
            listMedicaments: jest.fn(),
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
        { provide: EventEmitter2, useValue: { emit: jest.fn() } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<OrdonnanceController>(OrdonnanceController);
    ordonnanceService = moduleFixture.get<OrdonnanceService>(OrdonnanceService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('PRESCRIPTION_READ_ROLES devrait être défini', () => {
      expect(PRESCRIPTION_READ_ROLES).toBeDefined();
      expect(Array.isArray(PRESCRIPTION_READ_ROLES)).toBe(true);
    });

    it('PRESCRIPTION_CREATE_ROLES devrait être plus restrictif que READ', () => {
      expect(PRESCRIPTION_CREATE_ROLES.length).toBeLessThanOrEqual(PRESCRIPTION_READ_ROLES.length);
    });

    it('PRESCRIPTION_DELETE_ROLES devrait être très restrictif', () => {
      expect(PRESCRIPTION_DELETE_ROLES).toBeDefined();
      expect(PRESCRIPTION_DELETE_ROLES.length).toBeLessThanOrEqual(PRESCRIPTION_CREATE_ROLES.length);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('stagiaires ne doivent pas pouvoir créer', () => {
      expect(PRESCRIPTION_CREATE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(PRESCRIPTION_CREATE_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });

    it('stagiaires peuvent lire les ordonnances', () => {
      expect(PRESCRIPTION_READ_ROLES).toContain(StaffRole.MEDECIN_STAGIAIRE);
    });

    it('pharmaciens peuvent créer et lire', () => {
      expect(PRESCRIPTION_CREATE_ROLES).toContain(StaffRole.PHARMACIEN);
      expect(PRESCRIPTION_READ_ROLES).toContain(StaffRole.PHARMACIEN);
    });

    it('admin a accès à la lecture et création', () => {
      expect(PRESCRIPTION_CREATE_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
      expect(PRESCRIPTION_READ_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      // La suppression est réservée au médecin directeur uniquement
      expect(PRESCRIPTION_DELETE_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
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

  describe('📊 CAS D\'USAGE', () => {
    it('un médecin simple devrait créer et valider', () => {
      const medecin = StaffRole.MEDECIN_SIMPLE;
      expect(PRESCRIPTION_CREATE_ROLES).toContain(medecin);
    });

    it('un infirmier devrait pouvoir créer mais pas supprimer', () => {
      const infirmier = StaffRole.INFIRMIER_SIMPLE;
      expect(PRESCRIPTION_CREATE_ROLES).toContain(infirmier);
      expect(PRESCRIPTION_DELETE_ROLES).not.toContain(infirmier);
    });
  });
});
