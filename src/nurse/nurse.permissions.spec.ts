/**
 * 🔐 src/nurse/nurse.permissions.spec.ts
 *
 * Tests de permissions pour les controllers Nurse
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { NurseActionController } from './nurse-action.controller';
import { NurseActionService } from './nurse-action.service';
import { NurseObservationController } from './nurse-observation.controller';
import { NurseObservationService } from './nurse-observation.service';
import { NurseCareSheetController } from './nurse-care-sheet.controller';
import { NurseCareSheetService } from './nurse-care-sheet.service';
import { NurseMedicationAdministrationController } from './nurse-medication-administration.controller';
import { NurseMedicationAdministrationService } from './nurse-medication-administration.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  NURSE_READ_ROLES,
  NURSE_ACTION_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 NurseControllers — Tests de permissions', () => {
  let app: INestApplication;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [
        NurseActionController,
        NurseObservationController,
        NurseCareSheetController,
        NurseMedicationAdministrationController,
      ],
      providers: [
        { provide: NurseActionService, useValue: {} },
        { provide: NurseObservationService, useValue: {} },
        { provide: NurseCareSheetService, useValue: {} },
        { provide: NurseMedicationAdministrationService, useValue: {} },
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
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('NURSE_READ_ROLES et NURSE_ACTION_ROLES devraient être définis', () => {
      expect(NURSE_READ_ROLES).toBeDefined();
      expect(NURSE_ACTION_ROLES).toBeDefined();
    });

    it('READ devrait inclure infirmiers et médecins', () => {
      expect(NURSE_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(NURSE_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('ACTION devrait inclure infirmiers', () => {
      expect(NURSE_ACTION_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('infirmier simple peut effectuer des actions de soins', () => {
      expect(NURSE_ACTION_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });

    it('médecin simple peut lire les observations infirmières', () => {
      expect(NURSE_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('secrétaire peut lire mais pas effectuer d\'actions', () => {
      // Depending on definitions
      expect(NURSE_READ_ROLES).toContain(StaffRole.SECRETAIRE);
      expect(NURSE_ACTION_ROLES).not.toContain(StaffRole.SECRETAIRE);
    });
  });
});
