/**
 * 🔐 src/schedule/controllers/schedule.permissions.spec.ts
 *
 * Tests de permissions pour ScheduleController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { ScheduleController } from './schedule.controller';
import { PeriodicScheduleService } from '../periodic/services/periodic-schedule.service';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../../security/access-decision.service';
import { BreakGlassService } from '../../security/break-glass.service';
import {
  SCHEDULE_CREATE_ROLES,
  SCHEDULE_READ_ROLES,
  SCHEDULE_UPDATE_ROLES,
  SCHEDULE_DELETE_ROLES,
} from '../../staff/permissions/role-groups';
import { StaffRole } from '../../staff/entities/membership-role.entity';

describe('🔐 ScheduleController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: ScheduleController;
  let scheduleService: PeriodicScheduleService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [ScheduleController],
      providers: [
        {
          provide: PeriodicScheduleService,
          useValue: {
            create: jest.fn(),
            findAll: jest.fn(),
            findArchived: jest.fn(),
            findOne: jest.fn(),
            getTodaySchedule: jest.fn(),
            getWeekSchedule: jest.fn(),
            getMonthSchedule: jest.fn(),
            addDailyAssignment: jest.fn(),
            confirm: jest.fn(),
            activate: jest.fn(),
            cancel: jest.fn(),
            delete: jest.fn(),
            createRotationPattern: jest.fn(),
            getRotationPatterns: jest.fn(),
            applyRotationPattern: jest.fn(),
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
    controller = moduleFixture.get<ScheduleController>(ScheduleController);
    scheduleService = moduleFixture.get<PeriodicScheduleService>(
      PeriodicScheduleService,
    );
    legacyService = moduleFixture.get<LegacyCompatibilityService>(
      LegacyCompatibilityService,
    );
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les SCHEDULE_*_ROLES devraient être définis', () => {
      expect(SCHEDULE_CREATE_ROLES).toBeDefined();
      expect(SCHEDULE_READ_ROLES).toBeDefined();
      expect(SCHEDULE_UPDATE_ROLES).toBeDefined();
      expect(SCHEDULE_DELETE_ROLES).toBeDefined();
    });

    it('READ devrait inclure les rôles cliniques et secrétariat', () => {
      expect(SCHEDULE_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(SCHEDULE_READ_ROLES).toContain(StaffRole.INFIRMIER_SIMPLE);
      expect(SCHEDULE_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it('CREATE/UPDATE/DELETE devraient être restreints (admin)', () => {
      expect(SCHEDULE_CREATE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(SCHEDULE_CREATE_ROLES.length).toBeLessThanOrEqual(2);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('admin peut tout faire', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(SCHEDULE_CREATE_ROLES).toContain(admin);
      expect(SCHEDULE_READ_ROLES).toContain(admin);
      expect(SCHEDULE_UPDATE_ROLES).toContain(admin);
      expect(SCHEDULE_DELETE_ROLES).toContain(admin);
    });

    it('médecin peut lire mais pas créer de programme global', () => {
      const medecin = StaffRole.MEDECIN_SIMPLE;
      expect(SCHEDULE_READ_ROLES).toContain(medecin);
      expect(SCHEDULE_CREATE_ROLES).not.toContain(medecin);
    });

    it('stagiaires ne devraient pas avoir accès au planning (par défaut)', () => {
      expect(SCHEDULE_READ_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
      expect(SCHEDULE_READ_ROLES).not.toContain(StaffRole.INFIRMIER_STAGIAIRE);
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

  describe("📊 CAS D'USAGE RÉALISTES", () => {
    it('secrétaire peut lire le planning du jour', () => {
      expect(SCHEDULE_READ_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it('infirmier chef peut voir le planning mensuel', () => {
      expect(SCHEDULE_READ_ROLES).toContain(StaffRole.INFIRMIER_CHEF);
    });
  });
});
