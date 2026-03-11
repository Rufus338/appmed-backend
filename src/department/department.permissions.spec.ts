/**
 * 🔐 src/department/department.permissions.spec.ts
 *
 * Tests de permissions pour DepartmentController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { DepartmentController } from './department.controller';
import { DepartmentService } from './department.service';
import { DepartmentSeeder } from './department.seeder';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  DEPARTMENT_READ_ROLES,
  DEPARTMENT_MANAGE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 DepartmentController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: DepartmentController;
  let departmentService: DepartmentService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [DepartmentController],
      providers: [
        {
          provide: DepartmentService,
          useValue: {
            findAll: jest.fn(),
            findOne: jest.fn(),
            getHospitalizationStatsByDepartment: jest.fn(),
            getConsultationStatsByDepartment: jest.fn(),
            getWaitingQueueStatsByDepartment: jest.fn(),
            getDepartmentStats: jest.fn(),
            getConsultationsByDepartment: jest.fn(),
            getAllConsultationsByDepartment: jest.fn(),
          },
        },
        {
          provide: DepartmentSeeder,
          useValue: {
            seed: jest.fn(),
            clear: jest.fn(),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
            sign: jest.fn(),
          },
        },
        {
          provide: Reflector,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: 'IdentityRepository',
          useValue: {
            findOneBy: jest.fn(),
          },
        },
        {
          provide: 'StaffMembershipRepository',
          useValue: {
            findByIdentityId: jest.fn(),
          },
        },
        {
          provide: AccessDecisionService,
          useValue: {
            canPerform: jest.fn(),
          },
        },
        {
          provide: BreakGlassService,
          useValue: {
            canBreakGlass: jest.fn(),
          },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    controller = moduleFixture.get<DepartmentController>(DepartmentController);
    departmentService = moduleFixture.get<DepartmentService>(DepartmentService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(
      LegacyCompatibilityService,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les DEPARTMENT_*_ROLES devraient être définis', () => {
      expect(DEPARTMENT_READ_ROLES).toBeDefined();
      expect(DEPARTMENT_MANAGE_ROLES).toBeDefined();
    });

    it('READ devrait inclure les rôles cliniques', () => {
      expect(DEPARTMENT_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(DEPARTMENT_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
    });

    it('MANAGE devrait être restreint (admin)', () => {
      expect(DEPARTMENT_MANAGE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(DEPARTMENT_MANAGE_ROLES.length).toBe(1);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('admin peut seeder les départements', () => {
      expect(DEPARTMENT_MANAGE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
    });

    it('médecin peut voir les stats des départements', () => {
      expect(DEPARTMENT_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('secrétaire peut voir la liste des départements', () => {
      expect(DEPARTMENT_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });
  });

  describe('✨ UTILISATION — LegacyCompatibilityService', () => {
    it('controller devrait injecter LegacyCompatibilityService', () => {
      expect(legacyService).toBeDefined();
    });
  });
});
