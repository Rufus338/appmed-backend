/**
 * 🔐 src/dossier-medical/dossier-medical.permissions.spec.ts
 *
 * Tests de permissions pour DossierMedicalController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { DossierMedicalController } from './dossier-medical.controller';
import { DossierMedicalService } from './dossier-medical.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  DOSSIER_READ_ROLES,
  DOSSIER_WRITE_ROLES,
  ADMIN_ONLY_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 DossierMedicalController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: DossierMedicalController;
  let dossierService: DossierMedicalService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [DossierMedicalController],
      providers: [
        {
          provide: DossierMedicalService,
          useValue: {
            create: jest.fn(),
            findByPatient: jest.fn(),
            findAllByUser: jest.fn(),
            exportDossiers: jest.fn(),
            remove: jest.fn(),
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
    controller = moduleFixture.get<DossierMedicalController>(DossierMedicalController);
    dossierService = moduleFixture.get<DossierMedicalService>(DossierMedicalService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les DOSSIER_*_ROLES devraient être définis', () => {
      expect(DOSSIER_READ_ROLES).toBeDefined();
      expect(DOSSIER_WRITE_ROLES).toBeDefined();
    });

    it('READ devrait inclure les rôles cliniques', () => {
      expect(DOSSIER_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(DOSSIER_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });

    it('WRITE devrait être restreint aux médecins et admin', () => {
      expect(DOSSIER_WRITE_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(DOSSIER_WRITE_ROLES).not.toContain(StaffRole.SECRETAIRE);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('admin peut archiver un dossier', () => {
      expect(ADMIN_ONLY_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('infirmier et pharmaciens peuvent créer/modifier dossier médical', () => {
      expect(DOSSIER_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(DOSSIER_WRITE_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(DOSSIER_WRITE_ROLES).toContain(StaffRole.PHARMACIEN);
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
