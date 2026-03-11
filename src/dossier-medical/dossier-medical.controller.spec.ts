import { Test, TestingModule } from '@nestjs/testing';
import { DossierMedicalController } from './dossier-medical.controller';
import { DossierMedicalService } from './dossier-medical.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DossierMedical } from './dossier-medical.entity';
import { StaffRole } from '../staff/staff.entity';
import { UserRole } from '../user/user.entity';
import { StaffGuard } from '../staff/staff.guard';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { StaffService } from '../staff/staff.service';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CreateDossierMedicalDto } from './dto/create-dossier-medical.dto';
import { GetDossiersDto } from './dto/get-dossiers.dto';
import { Staff } from '../staff/staff.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../staff/entities/staff-membership.entity';
import { Identity } from '../auth/entities/identity.entity';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { User } from '../user/user.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

// Mock services
const mockDossierMedicalService = () => ({
  findByPatient: jest.fn(),
  create: jest.fn(),
});

describe('DossierMedicalController', () => {
  let controller: DossierMedicalController;
  let service: DossierMedicalService;

  // Mock membership object
  const mockMembership: StaffMembership = {
    id: 'membership-123',
    identityId: 'identity-123',
    structureId: 'structure-123',
    status: MembershipStatus.ACTIVE,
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
  } as unknown as StaffMembership;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DossierMedicalController],
      providers: [
        {
          provide: DossierMedicalService,
          useFactory: mockDossierMedicalService,
        },
        {
          provide: getRepositoryToken(DossierMedical),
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

    controller = module.get<DossierMedicalController>(DossierMedicalController);
    service = module.get<DossierMedicalService>(DossierMedicalService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should find dossiers medicaux by patient id', async () => {
    const dossierMock = {
      id: 1,
      patientId: 1,
      userId: 1,
      resume: 'Clinical summary',
    };
    (service.findByPatient as jest.Mock).mockResolvedValue({
      items: [dossierMock],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });

    const query: GetDossiersDto = {
      page: 1,
      limit: 10,
      sort: 'ASC',
      search: 'test',
      startDate: '2024-01-01',
      endDate: '2024-12-31',
    };

    const result = await controller.findByPatient(1, query, mockMembership);

    expect(service.findByPatient).toHaveBeenCalledWith(1, 1, query);
    expect(result.data[0]).toEqual(
      expect.objectContaining({ resume: dossierMock.resume }),
    );
  });

  it('should create a new dossier medical', async () => {
    const createDto: CreateDossierMedicalDto = {
      patientId: 1,
      typeSource: 'Consultation',
      source: 'Dr. Test',
      resume: 'Test resume',
    };
    const createdDossierMock = {
      id: 2,
      ...createDto,
      userId: 1,
    };

    (service.create as jest.Mock).mockResolvedValue(createdDossierMock);

    const result = await controller.create(createDto, mockMembership);

    expect(service.create).toHaveBeenCalledWith(createDto, 1);
    expect(result).toEqual(
      expect.objectContaining({ resume: createdDossierMock.resume }),
    );
  });

  // Ajoutez des tests pour les autres méthodes: findAllByUser, exportDossiers, remove
});
