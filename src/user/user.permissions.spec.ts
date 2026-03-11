/**
 * 🔐 src/user/user.permissions.spec.ts
 *
 * Tests de permissions pour UserController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  USER_MANAGEMENT_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 UserController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: UserController;
  let userService: UserService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        {
          provide: UserService,
          useValue: {
            create: jest.fn(),
            getById: jest.fn(),
            getAllUsers: jest.fn(),
            updateStructureInfo: jest.fn(),
            updateProfilePhoto: jest.fn(),
            deleteProfilePhoto: jest.fn(),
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
        { provide: 'CACHE_MANAGER', useValue: { get: jest.fn(), set: jest.fn() } },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<UserController>(UserController);
    userService = moduleFixture.get<UserService>(UserService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('USER_MANAGEMENT_ROLES devrait être défini', () => {
      expect(USER_MANAGEMENT_ROLES).toBeDefined();
    });

    it('MANAGEMENT devrait être restreint (admin)', () => {
      expect(USER_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(USER_MANAGEMENT_ROLES.length).toBe(1);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('admin peut lister les utilisateurs', () => {
      expect(USER_MANAGEMENT_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('médecin simple ne peut pas lister les utilisateurs', () => {
      expect(USER_MANAGEMENT_ROLES).not.toContain(StaffRole.MEDECIN_SIMPLE);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });
  });
});
