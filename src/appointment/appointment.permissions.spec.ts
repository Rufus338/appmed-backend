/**
 * 🔐 src/appointment/appointment.permissions.spec.ts
 *
 * Tests de permissions pour AppointmentController
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { AppointmentController } from './appointment.controller';
import { AppointmentService } from './appointment.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import {
  APPOINTMENT_CREATE_ROLES,
  APPOINTMENT_READ_ROLES,
  APPOINTMENT_UPDATE_ROLES,
  APPOINTMENT_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { StaffRole } from '../staff/entities/membership-role.entity';

describe('🔐 AppointmentController — Tests de permissions', () => {
  let app: INestApplication;
  let controller: AppointmentController;
  let appointmentService: AppointmentService;
  let legacyService: LegacyCompatibilityService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [AppointmentController],
      providers: [
        {
          provide: AppointmentService,
          useValue: {
            create: jest.fn(),
            getAll: jest.fn(),
            getTodayAppointments: jest.fn(),
            getStats: jest.fn(),
            getAvailableSlots: jest.fn(),
            getById: jest.fn(),
            update: jest.fn(),
            confirm: jest.fn(),
            checkIn: jest.fn(),
            start: jest.fn(),
            complete: jest.fn(),
            cancel: jest.fn(),
            markNoShow: jest.fn(),
            reschedule: jest.fn(),
            delete: jest.fn(),
            createSchedule: jest.fn(),
            getSchedules: jest.fn(),
            updateSchedule: jest.fn(),
            deleteSchedule: jest.fn(),
            createException: jest.fn(),
            deleteException: jest.fn(),
            notifyTodayAppointments: jest.fn(),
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
    controller = moduleFixture.get<AppointmentController>(AppointmentController);
    appointmentService = moduleFixture.get<AppointmentService>(AppointmentService);
    legacyService = moduleFixture.get<LegacyCompatibilityService>(LegacyCompatibilityService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('✅ ROLE GROUPS — Vérification', () => {
    it('tous les APPOINTMENT_*_ROLES devraient être définis', () => {
      expect(APPOINTMENT_CREATE_ROLES).toBeDefined();
      expect(APPOINTMENT_READ_ROLES).toBeDefined();
      expect(APPOINTMENT_UPDATE_ROLES).toBeDefined();
      expect(APPOINTMENT_DELETE_ROLES).toBeDefined();
    });

    it('READ devrait inclure secrétaires et cliniques', () => {
      expect(APPOINTMENT_READ_ROLES).toContain(StaffRole.SECRETAIRE);
      expect(APPOINTMENT_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('DELETE devrait être restreint', () => {
      expect(APPOINTMENT_DELETE_ROLES).toContain(StaffRole.ADMIN_HOPITAL);
      expect(APPOINTMENT_DELETE_ROLES).toContain(StaffRole.SECRETAIRE);
    });
  });

  describe('🔒 SÉCURITÉ — Hiérarchie des rôles', () => {
    it('secrétaire peut créer des rendez-vous', () => {
      expect(APPOINTMENT_CREATE_ROLES).toContain(StaffRole.SECRETAIRE);
    });

    it('médecin peut voir ses rendez-vous', () => {
      expect(APPOINTMENT_READ_ROLES).toContain(StaffRole.MEDECIN_SIMPLE);
    });

    it('stagiaires ne peuvent pas supprimer de rendez-vous', () => {
      expect(APPOINTMENT_DELETE_ROLES).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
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

  describe('📊 CAS D\'USAGE RÉALISTES', () => {
    it('admin a tous les droits sur les rendez-vous', () => {
      const admin = StaffRole.ADMIN_HOPITAL;
      expect(APPOINTMENT_CREATE_ROLES).toContain(admin);
      expect(APPOINTMENT_READ_ROLES).toContain(admin);
      expect(APPOINTMENT_UPDATE_ROLES).toContain(admin);
      expect(APPOINTMENT_DELETE_ROLES).toContain(admin);
    });
  });
});
