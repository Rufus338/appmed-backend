import { Test, TestingModule } from '@nestjs/testing';
import { PatientService } from './patient.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Patient, Gender } from './patient.entity';
import { Repository } from 'typeorm';
import {
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { User } from '../user/user.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Staff, StaffRole } from '../staff/staff.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { UserRole } from '../user/user.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { AuditService } from '../audit/audit.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { QuotaService } from '../quota/services/quota.service';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

describe('PatientService', () => {
  let service: PatientService;
  let patientRepo: Repository<Patient>;
  let auditService: { logAsync: jest.Mock };
  let dashboardCacheService: { invalidateDashboardCache: jest.Mock };
  let quotaService: { executeWithQuota: jest.Mock };
  let cacheManager: {
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    reset: jest.Mock;
  };

  const mockUser: User = {
    id: 1,
    publicId: 'pub-user-001',
    username: 'testuser',
    email: 'test@example.com',
    hashedPassword: 'hashedPassword',
    country: 'France',
    city: 'Paris',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isActive: true,
    isDeleted: false,
    isTwoFactorEnabled: false,
    twoFactorSecret: undefined,
    hashedTwoFactorBackupCodes: undefined,
    passwordHistory: [],
    defaultCurrency: 'USD',
    patients: [],
    actesChirurgicaux: [],
    staff: [],
    emailTokens: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    hashedRefreshToken: 'hashedRefreshToken',
    generatePublicId: jest.fn(),
  } as unknown as User;

  const mockStaff: Staff = {
    id: 1,
    nom: 'Doe',
    prenom: 'John',
    firstName: 'John',
    lastName: 'Doe',
    email: 'john.doe@example.com',
    password: 'password',
    role: StaffRole.SECRETAIRE,
    user: mockUser,
    isActive: true,
    isDeleted: false,
    lastLoginAt: new Date(),
    patients: [],
    consultations: [],
    ordonnances: [],
    examens: [],
    actesChirurgicaux: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    canManageStaff: false,
    canAccessPatientData: true,
    canPrescribe: false,
    getDisplayName: () => 'John Doe',
  } as unknown as Staff;

  const mockMembership: StaffMembership = {
    id: 'membership-1',
    structureId: 'test-structure-id',
    departmentId: 7,
    roles: [],
    getActiveRoles: jest.fn(() => []),
  } as unknown as StaffMembership;

  const mockPatient: Patient = {
    id: 1,
    firstName: 'Jane',
    lastName: 'Smith',
    dateOfBirth: new Date('1990-01-01'),
    gender: Gender.MALE,
    phone: '123456789',
    address: '123 Main St',
    profession: 'Engineer',
    antecedentsMedicaux: 'None',
    antecedentsChirurgicaux: 'None',
    allergies: 'None',
    groupeSanguin: 'A+',
    rhesus: 'Positive',
    user: mockUser,
    staff: mockStaff,
    consultations: [],
    ordonnances: [],
    examens: [],
    actesChirurgicaux: [],
    hospitalizations: [],
    dossierMedical: null,
    lastTransferDate: new Date(),
    isArchived: false,
    dossiers: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  } as unknown as Patient;

  const mockQueryBuilder = {
    select: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    distinct: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getOne: jest.fn(),
    getMany: jest.fn().mockResolvedValue([mockPatient]),
    getManyAndCount: jest.fn().mockResolvedValue([[mockPatient], 1]),
    getCount: jest.fn().mockResolvedValue(0),
  };

  const mockHistoryQueryBuilder = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  };

  const mockPatientRepoCreate = jest.fn();
  const mockPatientRepoSave = jest.fn();

  const mockPatientRepo = {
    create: mockPatientRepoCreate,
    save: mockPatientRepoSave,
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
    manager: {
      transaction: jest.fn((callback: (tx: any) => unknown) => {
        const transactionalManager: any = {
          getRepository: jest.fn().mockReturnValue({
            create: mockPatientRepoCreate,
            save: mockPatientRepoSave,
          }),
          findOne: jest.fn(),
          save: jest.fn(),
        };
        return callback(transactionalManager);
      }),
    },
  };

  const mockConsultationRepo = {
    createQueryBuilder: jest.fn().mockReturnValue(mockHistoryQueryBuilder),
  };

  const mockActeChirurgicalRepo = {
    find: jest.fn().mockResolvedValue([]),
  };

  const mockDossierMedicalRepo = {
    find: jest.fn().mockResolvedValue([]),
  };

  const mockAuditService = {
    logAsync: jest.fn().mockResolvedValue(undefined),
  };

  const mockDashboardCacheService = {
    invalidateStats: jest.fn(),
    invalidateDashboardCache: jest.fn().mockResolvedValue(undefined),
  };

  const mockQuotaService = {
    executeWithQuota: jest.fn(),
  };

  const mockCacheManager = {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(undefined),
    del: jest.fn().mockResolvedValue(undefined),
    reset: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientService,
        {
          provide: getRepositoryToken(Patient),
          useValue: mockPatientRepo,
        },
        {
          provide: getRepositoryToken(User),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: mockConsultationRepo,
        },
        {
          provide: getRepositoryToken(Examen),
          useValue: {},
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: {},
        },
        {
          provide: getRepositoryToken(ActeChirurgical),
          useValue: mockActeChirurgicalRepo,
        },
        {
          provide: getRepositoryToken(DossierMedical),
          useValue: mockDossierMedicalRepo,
        },
        {
          provide: CursorPaginationService,
          useValue: {
            paginate: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: CACHE_MANAGER,
          useValue: mockCacheManager,
        },
        {
          provide: DashboardCacheService,
          useValue: mockDashboardCacheService,
        },
        {
          provide: QuotaService,
          useValue: mockQuotaService,
        },
      ],
    }).compile();

    service = module.get<PatientService>(PatientService);
    patientRepo = module.get<Repository<Patient>>(getRepositoryToken(Patient));
    auditService = module.get(AuditService);
    dashboardCacheService = module.get(DashboardCacheService);
    quotaService = module.get(QuotaService);
    cacheManager = module.get(CACHE_MANAGER);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('should create a patient successfully', async () => {
      const createDto: CreatePatientDto = {
        firstName: 'John',
        lastName: 'Doe',
        dateOfBirth: '1990-01-01',
        address: '123 Main St',
        phone: '555-1234',
        gender: Gender.MALE,
        allergies: 'None',
      };

      const patientData = {
        ...createDto,
        user: { id: mockStaff.user.id },
        createdByStaffId: mockStaff.id,
      };
      const savedPatient = { id: 1, ...patientData };
      const transactionalRepo = {
        create: jest.fn().mockReturnValue(patientData as any),
        save: jest.fn().mockResolvedValue(savedPatient as any),
      };
      const transactionalManager = {
        getRepository: jest.fn().mockReturnValue(transactionalRepo),
      };

      mockQuotaService.executeWithQuota.mockImplementation(
        async (
          _userId: number,
          _module: unknown,
          callback: (tx: any) => Promise<any>,
        ) => callback(transactionalManager),
      );

      const result = await service.create(createDto, mockStaff);

      expect(quotaService.executeWithQuota).toHaveBeenCalledWith(
        mockStaff.user.id,
        'patients',
        expect.any(Function),
        { bypassLimit: false },
      );
      expect(transactionalRepo.create).toHaveBeenCalledWith(patientData);
      expect(transactionalRepo.save).toHaveBeenCalledWith(patientData);
      expect(auditService.logAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceId: savedPatient.id,
          staffId: mockStaff.id,
          userId: mockStaff.user.id,
        }),
      );
      expect(
        dashboardCacheService.invalidateDashboardCache,
      ).toHaveBeenCalledWith(mockStaff.user.id);
      expect((result.data as any)?.firstName).toEqual(createDto.firstName);
    });

    it('should bypass quota for owner accounts and avoid legacy staffId in audit', async () => {
      const ownerStaff = {
        ...mockStaff,
        id: 0,
        role: 'ADMIN_HOPITAL',
        isOwner: true,
      } as any;

      const createDto: CreatePatientDto = {
        firstName: 'Owner',
        lastName: 'Patient',
        dateOfBirth: '1990-01-01',
        address: 'Kinshasa',
        phone: '555123456',
        gender: Gender.MALE,
      };

      const patientData = {
        ...createDto,
        user: { id: mockStaff.user.id },
        createdByStaffId: undefined,
      };
      const savedPatient = { id: 77, ...patientData };

      mockPatientRepo.create.mockReturnValue(patientData as any);
      mockPatientRepo.save.mockResolvedValue(savedPatient as any);

      mockQuotaService.executeWithQuota.mockImplementation(
        async (
          _userId: number,
          _module: unknown,
          callback: (tx: any) => Promise<any>,
        ) =>
          callback({
            getRepository: () => ({ create: mockPatientRepoCreate, save: mockPatientRepoSave }),
          }),
      );

      const result = await service.create(createDto, ownerStaff);

      expect(quotaService.executeWithQuota).toHaveBeenCalledWith(
        mockStaff.user.id,
        'patients',
        expect.any(Function),
        { bypassLimit: true },
      );
      expect(mockPatientRepo.create).toHaveBeenCalledWith(patientData);
      expect(mockPatientRepo.save).toHaveBeenCalledWith(patientData);
      expect(auditService.logAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          resourceId: savedPatient.id,
          staffId: undefined,
          userId: mockStaff.user.id,
        }),
      );
      expect((result.data as any)?.id).toEqual(savedPatient.id);
    });

    it('should keep patient creation successful when audit and cache invalidation fail', async () => {
      const createDto: CreatePatientDto = {
        firstName: 'Grace',
        lastName: 'Hopper',
        dateOfBirth: '1990-01-01',
        address: 'Paris',
        phone: '555123456',
        gender: Gender.FEMALE,
      };

      const patientData = {
        ...createDto,
        user: { id: mockStaff.user.id },
        createdByStaffId: mockStaff.id,
      };
      const savedPatient = { id: 5, ...patientData };
      const transactionalRepo = {
        create: jest.fn().mockReturnValue(patientData as any),
        save: jest.fn().mockResolvedValue(savedPatient as any),
      };
      const transactionalManager = {
        getRepository: jest.fn().mockReturnValue(transactionalRepo),
      };

      mockQuotaService.executeWithQuota.mockImplementation(
        async (
          _userId: number,
          _module: unknown,
          callback: (tx: any) => Promise<any>,
        ) => callback(transactionalManager),
      );
      mockAuditService.logAsync.mockRejectedValueOnce(
        new Error('audit failed'),
      );
      mockDashboardCacheService.invalidateDashboardCache.mockRejectedValueOnce(
        new Error('cache failed'),
      );

      const result = await service.create(createDto, mockStaff);

      expect(result.data).toEqual(
        expect.objectContaining({
          id: savedPatient.id,
          firstName: savedPatient.firstName,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should return a patient by id', async () => {
      const mockStaff = { id: 1, user: { id: 1 }, role: 'MEDECIN' } as any;
      mockQueryBuilder.getOne.mockResolvedValue(mockPatient);

      const result = await service.findOne(1, mockStaff, mockMembership);

      expect(result.data).toEqual(
        expect.objectContaining({
          id: mockPatient.id,
          firstName: mockPatient.firstName,
        }),
      );
      expect(cacheManager.get).toHaveBeenCalledWith(
        'patient:v1:1:1:membership:membership-1:departments:7',
      );
      expect(mockPatientRepo.createQueryBuilder).toHaveBeenCalledWith(
        'patient',
      );
    });

    it('should throw NotFoundException when patient not found', async () => {
      const mockStaff = { id: 1, user: { id: 1 }, role: 'MEDECIN' } as any;
      mockQueryBuilder.getOne.mockResolvedValue(null);

      await expect(service.findOne(1, mockStaff)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getPatientHistory', () => {
    it('should scope consultations by accessible departments in patient history', async () => {
      const scopedConsultation = {
        id: 11,
        createdAt: new Date('2024-01-02T10:00:00.000Z'),
        examens: [{ id: 101 }],
        ordonnances: [{ id: 201 }],
      } as unknown as Consultation;

      mockPatientRepo.findOne.mockResolvedValue(mockPatient);
      mockHistoryQueryBuilder.getMany.mockResolvedValue([scopedConsultation]);
      mockActeChirurgicalRepo.find.mockResolvedValue([]);
      mockDossierMedicalRepo.find.mockResolvedValue([]);

      const result = await service.getPatientHistory(1, 1, mockMembership);

      expect(mockConsultationRepo.createQueryBuilder).toHaveBeenCalledWith(
        'consultation',
      );
      expect(mockHistoryQueryBuilder.andWhere).toHaveBeenCalledWith(
        '(consultation.departmentId IN (:...scopedDepartmentIds))',
        { scopedDepartmentIds: [7] },
      );
      expect(result.data.summary).toEqual(
        expect.objectContaining({
          totalConsultations: 1,
          totalExamens: 1,
          totalOrdonnances: 1,
        }),
      );
    });
  });

  describe('findAllPaginated', () => {
    it('should return paginated patients', async () => {
      const mockPatients = [mockPatient];
      mockQueryBuilder.getCount.mockResolvedValue(1);

      mockQueryBuilder.getMany.mockResolvedValue(mockPatients);
      const result = await service.findAllPaginated(1, 1, 10, 'Doe');

      expect(result.data).toBeDefined();
      expect(result.total).toBe(1);
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith(
        'patient.createdAt',
        'DESC',
      );
      expect(mockQueryBuilder.skip).toHaveBeenCalled();
      expect(mockQueryBuilder.take).toHaveBeenCalledWith(10);
      expect(mockQueryBuilder.getMany).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should update patient successfully', async () => {
      const updateDto: UpdatePatientDto = {
        phone: '0987654321',
        address: 'Updated Address',
      };

      const transactionalManager = {
        findOne: jest.fn().mockResolvedValue(mockPatient),
        save: jest.fn().mockResolvedValue({
          ...mockPatient,
          ...updateDto,
        }),
      };
      mockPatientRepo.manager.transaction = jest.fn((callback) =>
        callback(transactionalManager),
      );

      const result = await service.update(1, updateDto, mockStaff);

      expect(result.data).toBeDefined();
      expect(transactionalManager.save).toHaveBeenCalled();
    });

    it('should throw NotFoundException when patient not found for update', async () => {
      const transactionalManager = {
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn(),
      };
      mockPatientRepo.manager.transaction = jest.fn((callback) =>
        callback(transactionalManager),
      );

      await expect(service.update(1, {}, mockStaff)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('should archive patient successfully', async () => {
      const adminStaff = { ...mockStaff, role: StaffRole.ADMIN_LOCAL } as Staff;
      mockPatientRepo.findOne.mockResolvedValue(mockPatient);
      mockPatientRepo.save.mockResolvedValue({
        ...mockPatient,
        isArchived: true,
      });

      const result = await service.remove(1, adminStaff);

      expect(result.message).toBe('Patient successfully archived');
      expect(mockPatientRepo.save).toHaveBeenCalledWith({
        ...mockPatient,
        isArchived: true,
      });
    });

    it('should throw NotFoundException when patient not found for deletion', async () => {
      const adminStaff = { ...mockStaff, role: StaffRole.ADMIN_LOCAL } as Staff;
      mockPatientRepo.findOne.mockResolvedValue(null);

      await expect(service.remove(1, adminStaff)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('getPatientById', () => {
    it('should return patient by id', async () => {
      mockPatientRepo.findOne.mockResolvedValue(mockPatient);

      const result = await service.getPatientById(1);

      expect(result).toEqual(mockPatient);
      expect(mockPatientRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should throw NotFoundException when patient not found', async () => {
      mockPatientRepo.findOne.mockResolvedValue(null);

      await expect(service.getPatientById(1)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('error handling', () => {
    it('should handle database errors gracefully', async () => {
      const mockStaff = { id: 1, user: { id: 1 }, role: 'MEDECIN' } as any;
      mockQueryBuilder.getOne.mockRejectedValue(new Error('Database error'));

      await expect(service.findOne(1, mockStaff)).rejects.toThrow(
        'Database error',
      );
    });

    it('should handle validation errors', async () => {
      const invalidPatientDto = {
        firstName: 'A', // Trop court
        lastName: 'Doe',
        dateOfBirth: 'invalid-date',
        gender: 'Invalid' as any,
      };

      await expect(
        service.create(invalidPatientDto as any, mockStaff),
      ).rejects.toThrow('Le prénom doit contenir au moins 2 caractères');
    });
  });

  describe('advancedSearch', () => {
    it('should scope consultation-derived filters to accessible departments', async () => {
      mockQueryBuilder.getMany.mockResolvedValue([mockPatient]);

      await service.advancedSearch(
        {
          diagnosis: 'hta',
          lastConsultationDays: 30,
        },
        1,
        mockMembership,
      );

      expect(mockQueryBuilder.innerJoin).toHaveBeenCalledWith(
        'patient.consultations',
        'consultationFilters',
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        '(consultationFilters.departmentId IN (:...scopedDepartmentIds))',
        { scopedDepartmentIds: [7] },
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'consultationFilters.hypotheseDiagnostique ILIKE :diagnosis',
        { diagnosis: '%hta%' },
      );
      expect(mockQueryBuilder.distinct).toHaveBeenCalledWith(true);
    });
  });
});
