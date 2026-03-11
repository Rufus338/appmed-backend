import { Test, TestingModule } from '@nestjs/testing';
import { OrdonnanceController } from './ordonnance.controller';
import { OrdonnanceService } from './ordonnance.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';
import { StaffRole } from '../staff/staff.entity';
import { UserRole } from '../user/user.entity';
import { StaffGuard } from '../staff/staff.guard';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { StaffService } from '../staff/staff.service';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import {
  MembershipStatus,
  StaffMembership,
} from '../staff/entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { User } from '../user/user.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

describe('OrdonnanceController', () => {
  let controller: OrdonnanceController;
  let service: OrdonnanceService;

  // Mock staff object
  const mockStaff = {
    id: 1,
    nom: 'Dr. Smith',
    email: 'drsmith@example.com',
    password: 'hashedpassword',
    role: StaffRole.MEDECIN,
    createdAt: new Date(),
    updatedAt: new Date(),
    user: {
      id: 1,
      username: 'drsmith',
      email: 'drsmith@example.com',
      country: 'Country',
      city: 'City',
      hashedPassword: 'hashedpassword',
      role: UserRole.ADMIN,
      emailVerified: true,
      phoneVerified: false,
      revokedRefreshTokenJtis: [],
      isTwoFactorEnabled: false,
      passwordHistory: [],
      patients: [],
      consultations: [],
      dossiers: [],
      actesChirurgicaux: [],
      staff: [],
      emailTokens: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      isActive: true,
      isDeleted: false,
    },
  };

  beforeEach(async () => {
    const mockOrdonnanceService = {
      getOrdonnancesByConsultationId: jest.fn().mockResolvedValue({
        message: 'Ordonnances trouvées',
        data: [
          {
            id: 1,
            consultationId: 1,
            medicaments: [
              {
                nom: 'Med1',
                forme: 'comprimé',
                dose: '500mg',
                frequence: '2x/jour',
                duree: '7 jours',
              },
              {
                nom: 'Med2',
                forme: 'sirop',
                dose: '10ml',
                frequence: '3x/jour',
                duree: '5 jours',
              },
            ],
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
      }),
      exportCsvByConsultation: jest
        .fn()
        .mockResolvedValue(Buffer.from('csv data')),
      exportPdfByConsultation: jest
        .fn()
        .mockResolvedValue(Buffer.from('pdf data')),
      create: jest.fn(),
      update: jest.fn(),
      remove: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdonnanceController],
      providers: [
        {
          provide: OrdonnanceService,
          useValue: mockOrdonnanceService,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: {},
        },
        StaffGuard,
        {
          provide: JwtService,
          useValue: {
            verify: jest.fn(),
            verifyAsync: jest.fn(),
          },
        },
        {
          provide: StaffService,
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              if (key === 'JWT_SECRET') return 'test-secret';
              return undefined;
            }),
          },
        },
        Reflector,
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: () => 'any value',
            set: () => jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {},
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {},
        },
        {
          provide: AccessDecisionService,
          useValue: {
            decide: jest.fn().mockResolvedValue({ allowed: true }),
          },
        },
        {
          provide: BreakGlassService,
          useValue: {
            isBreakGlassActive: jest.fn().mockReturnValue(false),
            getActiveSessions: jest.fn().mockReturnValue([]),
            recordBreakGlassAction: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest
              .fn()
              .mockResolvedValue({ id: 1, publicId: 'structure-123' }),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
            getLegacyStaffIdFromMembership: jest.fn().mockResolvedValue(1),
            convertMembershipToLegacyStaff: jest.fn(),
            resolveUserStructure: jest
              .fn()
              .mockResolvedValue({ user: { id: 1 }, userId: 1 }),
            resolveBatchMemberships: jest.fn(),
            isMigrated: jest.fn(),
            getMigrationStats: jest.fn(),
          },
        },
      ],
    }).compile();

    controller = module.get<OrdonnanceController>(OrdonnanceController);
    service = module.get<OrdonnanceService>(OrdonnanceService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getByConsultation', () => {
    it('should return ordonnances for a consultation', async () => {
      const consultationId = 1;
      const mockMembership = {
        id: 'membership-123',
        structureId: 'structure-123',
        identityId: 'identity-123',
        status: 'ACTIVE' as MembershipStatus,
        startDate: new Date(),
        endDate: undefined,
        isCurrentlyActive: jest.fn().mockReturnValue(true),
        getActiveRoles: jest.fn().mockReturnValue([{ role: 'MEDECIN_SIMPLE' }]),
        hasAdminRoles: jest.fn().mockReturnValue(false),
        hasRole: jest.fn().mockReturnValue(false),
        getPrimaryRole: jest.fn().mockReturnValue(null),
        activate: jest.fn(),
        suspend: jest.fn(),
        terminate: jest.fn(),
        canAccessDepartment: jest.fn().mockReturnValue(true),
        hasMedicalRoles: jest.fn().mockReturnValue(true),
        hasNursingRoles: jest.fn().mockReturnValue(false),
        getMaxAuthorizationLevel: jest.fn().mockReturnValue(4),
        exportData: jest.fn().mockReturnValue({}),
        validateMembership: jest.fn(),
        identity: {} as Identity,
        roles: [],
        careTeams: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: undefined,
        updatedBy: undefined,
        terminationReason: undefined,
        lastActivityAt: undefined,
        lastLoginAt: undefined,
        matricule: undefined,
        positionTitle: undefined,
        departmentId: undefined,
      };
      const mockOrdonnances = [
        {
          id: 1,
          consultationId: 1,
          medicaments: [
            {
              nom: 'Med1',
              forme: 'comprimé',
              dose: '500mg',
              frequence: '2x/jour',
              duree: '7 jours',
            },
            {
              nom: 'Med2',
              forme: 'sirop',
              dose: '10ml',
              frequence: '3x/jour',
              duree: '5 jours',
            },
          ],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
      jest.spyOn(service, 'getOrdonnancesByConsultationId').mockResolvedValue({
        message: 'Ordonnances trouvées',
        data: mockOrdonnances,
      } as any);
      const result = await controller.getByConsultation(
        consultationId,
        mockMembership,
      );
      expect(service.getOrdonnancesByConsultationId).toHaveBeenCalledWith(
        consultationId,
        1,
      ); // userId = 1
      expect(result).toEqual({
        message: 'Ordonnances trouvées',
        data: mockOrdonnances,
      });
    });

    it('doit lever une erreur si les ordonnances ne sont pas trouvées', async () => {
      const error = new Error('Ordonnances not found');
      jest
        .spyOn(service, 'getOrdonnancesByConsultationId')
        .mockRejectedValue(error);
      const mockMembership = {
        id: 'membership-123',
        structureId: 'structure-123',
        identityId: 'identity-123',
        status: 'ACTIVE' as MembershipStatus,
        startDate: new Date(),
        endDate: undefined,
        isCurrentlyActive: jest.fn().mockReturnValue(true),
        getActiveRoles: jest.fn().mockReturnValue([{ role: 'MEDECIN_SIMPLE' }]),
        hasAdminRoles: jest.fn().mockReturnValue(false),
        hasRole: jest.fn().mockReturnValue(false),
        getPrimaryRole: jest.fn().mockReturnValue(null),
        activate: jest.fn(),
        suspend: jest.fn(),
        terminate: jest.fn(),
        canAccessDepartment: jest.fn().mockReturnValue(true),
        hasMedicalRoles: jest.fn().mockReturnValue(true),
        hasNursingRoles: jest.fn().mockReturnValue(false),
        getMaxAuthorizationLevel: jest.fn().mockReturnValue(4),
        exportData: jest.fn().mockReturnValue({}),
        validateMembership: jest.fn(),
        identity: {} as Identity,
        roles: [],
        careTeams: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: undefined,
        updatedBy: undefined,
        terminationReason: undefined,
        lastActivityAt: undefined,
        lastLoginAt: undefined,
        matricule: undefined,
        positionTitle: undefined,
        departmentId: undefined,
      };

      await expect(
        controller.getByConsultation(1, mockMembership),
      ).rejects.toThrow(error);
    });
  });

  describe('exportCsv', () => {
    it('should export ordonnances as CSV', async () => {
      const consultationId = 1;
      const mockMembership = {
        id: 'membership-123',
        structureId: 'structure-123',
        identityId: 'identity-123',
        status: 'ACTIVE' as MembershipStatus,
        startDate: new Date(),
        endDate: undefined,
        isCurrentlyActive: jest.fn().mockReturnValue(true),
        getActiveRoles: jest.fn().mockReturnValue([{ role: 'MEDECIN_SIMPLE' }]),
        hasAdminRoles: jest.fn().mockReturnValue(false),
        hasRole: jest.fn().mockReturnValue(false),
        getPrimaryRole: jest.fn().mockReturnValue(null),
        activate: jest.fn(),
        suspend: jest.fn(),
        terminate: jest.fn(),
        canAccessDepartment: jest.fn().mockReturnValue(true),
        hasMedicalRoles: jest.fn().mockReturnValue(true),
        hasNursingRoles: jest.fn().mockReturnValue(false),
        getMaxAuthorizationLevel: jest.fn().mockReturnValue(4),
        exportData: jest.fn().mockReturnValue({}),
        validateMembership: jest.fn(),
        identity: {} as Identity,
        roles: [],
        careTeams: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        createdBy: undefined,
        updatedBy: undefined,
        terminationReason: undefined,
        lastActivityAt: undefined,
        lastLoginAt: undefined,
        matricule: undefined,
        positionTitle: undefined,
        departmentId: undefined,
      };
      const mockRes = {
        type: jest.fn().mockReturnThis(),
        set: jest.fn().mockReturnThis(),
        send: jest.fn(),
      };

      jest
        .spyOn(service, 'exportCsvByConsultation')
        .mockResolvedValue(Buffer.from('csv data'));

      await controller.exportCsv(
        consultationId,
        mockMembership,
        mockRes as any,
      );

      expect(service.exportCsvByConsultation).toHaveBeenCalledWith(
        consultationId,
        1,
      );
      expect(mockRes.type).toHaveBeenCalledWith('text/csv');
      expect(mockRes.set).toHaveBeenCalledWith(
        'Content-Disposition',
        expect.stringContaining('ordonnances_consultation_1.csv'),
      );
      expect(mockRes.send).toHaveBeenCalled();
    });
  });
});
