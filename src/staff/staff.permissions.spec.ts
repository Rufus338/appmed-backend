/**
 * 🔐 src/staff/staff.permissions.spec.ts
 *
 * Tests de permissions pour StaffController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { InvitationService } from './services/invitation.service';
import { PendingInvitationService } from './services/pending-invitation.service';
import { MembershipRoleService } from './services/membership-role.service';
import { LegacyCompatibilityService } from './services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  STAFF_MANAGEMENT_ROLES,
  CLINICAL_READ_ROLES,
} from './permissions/role-groups';
import { StaffRole } from './entities/membership-role.entity';

describe('🔐 StaffController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: StaffController;
  let staffService: StaffService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [StaffController],
      providers: [
        {
          provide: StaffService,
          useValue: {
            findAll: jest.fn(),
            findOne: jest.fn(),
            create: jest.fn(),
            update: jest.fn(),
            delete: jest.fn(),
            getStaffByRole: jest.fn(),
          },
        },
        {
          provide: InvitationService,
          useValue: {},
        },
        {
          provide: PendingInvitationService,
          useValue: {
            initiateVerification: jest.fn(),
            acceptAndCreateIdentity: jest.fn(),
            verifyAndConsent: jest.fn(),
          },
        },
        {
          provide: MembershipRoleService,
          useValue: {
            getAvailableRoles: jest.fn(),
            getRoleForStaffType: jest.fn(),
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
        { provide: 'UserRepository', useValue: { findOne: jest.fn(), find: jest.fn() } },
        { provide: 'StaffRepository', useValue: { findOne: jest.fn(), find: jest.fn() } },
        { provide: 'StaffIdentityMappingRepository', useValue: { findOne: jest.fn() } },
        { provide: 'StaffMembershipRepository', useValue: { findByIdentityId: jest.fn() } },
        { provide: AccessDecisionService, useValue: { canPerform: jest.fn() } },
        { provide: BreakGlassService, useValue: { canBreakGlass: jest.fn() } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<StaffController>(StaffController);
    staffService = moduleFixture.get<StaffService>(StaffService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('STAFF_MANAGEMENT_ROLES et CLINICAL_READ_ROLES devraient être définis', () => {
      expect(STAFF_MANAGEMENT_ROLES).toBeDefined();
      expect(CLINICAL_READ_ROLES).toBeDefined();
    });

    it('STAFF_MANAGEMENT_ROLES devrait inclure admin et direction', () => {
      expect(STAFF_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(STAFF_MANAGEMENT_ROLES).toContain(StaffRole.MEDECIN_DIRECTEUR);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('management requiert admin ou directeur', () => {
      expect(STAFF_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(STAFF_MANAGEMENT_ROLES.length).toBeLessThanOrEqual(2);
    });

    it('read (list staff) accessible aux rôles cliniques', () => {
      expect(CLINICAL_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(CLINICAL_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });

    it('stagiaires ne peuvent pas gérer staff', () => {
      expect(STAFF_MANAGEMENT_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(STAFF_MANAGEMENT_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });

    it('controller devrait injecter StaffService', () => {
      expect(staffService).toBeDefined();
    });
  });

  describe('📊 CAS D\'USAGE RÉALISTES', () => {
    it('admin peut gérer staff', () => {
      expect(STAFF_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('médecin simple peut lire staff list mais pas gérer', () => {
      expect(CLINICAL_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(STAFF_MANAGEMENT_ROLES).not.toContain(StaffRole.MEDECIN_SIMPLE);
    });
  });
});
