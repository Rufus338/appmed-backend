import { Test, TestingModule } from '@nestjs/testing';
import { HospitalizationService } from './hospitalization.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  Hospitalization,
  HospitalizationStatus,
  DischargeType,
} from './hospitalization.entity';
import {
  HospitalizationFollowUp,
  FollowUpType,
} from './hospitalization-followup.entity';
import { Patient, Gender } from '../patient/patient.entity';
import {
  Consultation,
  ConsultationOutcome,
} from '../consultation/consultation.entity';
import { Staff, StaffRole } from '../staff/staff.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Department, DepartmentType } from '../department/department.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service';
import { User, UserRole } from '../user/user.entity';
import { HospitalizationGateway } from './hospitalization.gateway';
import { NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { Repository, DeepPartial } from 'typeorm';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { SubscriptionLimitsService } from '../subscription/subscription-limits.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { NotificationService } from '../notification/notification.service';
import { QuotaService } from '../quota/services/quota.service';

describe('HospitalizationService', () => {
  let service: HospitalizationService;
  let hospitalizationRepo: jest.Mocked<Repository<Hospitalization>>;
  let followUpRepo: jest.Mocked<Repository<HospitalizationFollowUp>>;
  let patientRepo: jest.Mocked<Repository<Patient>>;
  let consultationRepo: jest.Mocked<Repository<Consultation>>;
  let staffRepo: jest.Mocked<Repository<StaffMembership>>;
  let departmentRepo: jest.Mocked<Repository<Department>>;
  let userRepo: jest.Mocked<Repository<User>>;
  let eventEmitter: jest.Mocked<EventEmitter2>;
  let auditService: jest.Mocked<AuditService>;

  const mockUser = {
    id: 1,
    username: 'testuser',
    email: 'test@test.com',
    country: 'FR',
    city: 'Paris',
    legalName: 'Test Hospital',
    registrationNumber: 'REG-12345',
    structureType: 'HOSPITAL' as any,
    legalForm: 'SARL' as any,
    address: '123 Test Street',
    phone: '+1234567890',
    hashedPassword: 'hashedPassword',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    isActive: true,
    isDeleted: false,
    passwordHistory: [],
    patients: [],
    actesChirurgicaux: [],
    staff: [],
    emailTokens: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    publicId: 'pub-user-001',
    defaultCurrency: 'USD',
    generatePublicId: jest.fn(),
  } as any;

  const mockPatient = {
    id: 1,
    firstName: 'John',
    lastName: 'Doe',
    dateOfBirth: new Date('1990-01-01'),
    gender: Gender.MALE,
    user: mockUser,
    status: 'active' as any,
    isArchived: false,
    isTransferred: false,
    consultations: [],
    dossiers: [],
    actesChirurgicaux: [],
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Patient;

  const mockDoctor = {
    id: 1,
    firstName: 'Dr',
    lastName: 'House',
    nom: 'House',
    email: 'house@hospital.com',
    password: 'hashedPassword',
    role: StaffRole.MEDECIN,
    user: mockUser,
    isActive: true,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
    canManageStaff: () => false,
    canAccessPatientData: () => true,
    canPrescribe: () => true,
    getDisplayName: () => 'Dr House',
  } as Staff;

  const mockDepartment = {
    id: 1,
    name: 'Cardiologie',
    code: 'CARDIO',
    type: DepartmentType.BOTH,
    description: 'Service de cardiologie',
    capacity: 20,
    isActive: true,
    staff: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    hasSurgicalBlock: false,
  } as any;

  const mockMembership = {
    id: '201cdd74-eaf6-4687-8e04-cde42148c0b4',
    structureId: 'structure-1',
    roles: [],
    getActiveRoles: () => [],
    isCurrentlyActive: () => true,
    hasMedicalRoles: () => true,
    hasAdminRoles: () => true,
  } as any;

  beforeEach(async () => {
    const repoMockFactory = jest.fn(() => ({
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(() => ({
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
        getMany: jest.fn().mockResolvedValue([]),
      })),
    }));

    const txHospitalizationRepo = repoMockFactory();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HospitalizationService,
        {
          provide: getRepositoryToken(Hospitalization),
          useValue: txHospitalizationRepo,
        },
        {
          provide: getRepositoryToken(HospitalizationFollowUp),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(Patient),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(Consultation),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(Staff),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(Department),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(User),
          useFactory: repoMockFactory,
        },
        {
          provide: EventEmitter2,
          useValue: {
            emit: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: HospitalizationGateway,
          useValue: {
            emitToRoom: jest.fn(),
            emitToAll: jest.fn(),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
            del: jest.fn().mockResolvedValue(undefined),
            reset: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: CursorPaginationService,
          useValue: {
            paginate: jest.fn(),
          },
        },
        {
          provide: SubscriptionLimitsService,
          useValue: {
            checkLimit: jest.fn().mockResolvedValue(true),
            checkHospitalizationLimit: jest.fn().mockResolvedValue(undefined),
            incrementUsage: jest.fn(),
          },
        },
        {
          provide: DashboardCacheService,
          useValue: {
            invalidateStats: jest.fn(),
            invalidateDashboardCache: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            createNotification: jest.fn(),
          },
        },
        {
          provide: QuotaService,
          useValue: {
            executeWithQuota: jest.fn().mockImplementation(
              async (_userId: number, _module: unknown, callback: (tx: any) => Promise<any>, _opts?: any) => {
                const tx = { getRepository: () => txHospitalizationRepo };
                return callback(tx);
              },
            ),
          },
        },
      ],
    }).compile();

    service = module.get<HospitalizationService>(HospitalizationService);
    hospitalizationRepo = module.get(getRepositoryToken(Hospitalization));
    followUpRepo = module.get(getRepositoryToken(HospitalizationFollowUp));
    patientRepo = module.get(getRepositoryToken(Patient));
    consultationRepo = module.get(getRepositoryToken(Consultation));
    staffRepo = module.get(getRepositoryToken(StaffMembership));
    departmentRepo = module.get(getRepositoryToken(Department));
    userRepo = module.get(getRepositoryToken(User));
    eventEmitter = module.get(EventEmitter2);
    auditService = module.get(AuditService);

    // Mock userRepo.findOne pour retourner mockUser quand on cherche par id
    userRepo.findOne = jest.fn((options: any) => {
      if (options?.where?.id === mockUser.id) {
        return Promise.resolve(mockUser);
      }
      return Promise.resolve(null);
    }) as any;
    (userRepo as any).findOne = jest.fn().mockResolvedValue(mockUser);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return an array of hospitalizations', async () => {
      const mockHospitalizations = [
        {
          id: 1,
          patient: mockPatient,
          responsibleDoctorMembership: { id: mockMembership.id },
          responsibleDoctorMembershipId: mockMembership.id,
          department: mockDepartment,
          user: mockUser,
          admissionReason: 'Chest pain',
          admissionDate: new Date(),
          status: HospitalizationStatus.ADMITTED,
          examens: [],
          ordonnances: [],
          createdAt: new Date(),
          updatedAt: new Date(),
          createdByMembershipId: mockMembership.id,
        },
      ] as unknown as Hospitalization[];

      hospitalizationRepo.find.mockResolvedValue(mockHospitalizations);

      const result = await service.findAll(mockUser);
      expect(result).toEqual(mockHospitalizations);
      expect(hospitalizationRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { user: { id: mockUser.id } },
          order: { admissionDate: 'DESC' },
        })
      );
    });
  });

  describe('create', () => {
    it('should create a new hospitalization', async () => {
      const createDto = {
        patientId: 1,
        responsibleDoctorMembershipId: mockMembership.id,
        departmentId: 1,
        admissionReason: 'Chest pain',
        admissionDate: new Date(),
        room: '101',
        bed: 'A',
        medicalNotes: 'Initial observation required',
        treatmentPlan: 'Monitor vitals',
      };

      patientRepo.findOne.mockResolvedValue(mockPatient);
      staffRepo.findOne.mockResolvedValue(mockMembership);
      departmentRepo.findOne.mockResolvedValue(mockDepartment);

      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: {
          id: mockMembership.id,
          identityId: 'test-identity-id',
          structureId: 'structure-1',
          status: 'active',
          roles: [],
          identity: mockUser,
          startDate: new Date(),
          careTeams: [],
          getActiveRoles: () => [],
          isCurrentlyActive: () => true,
          createdAt: new Date(),
          updatedAt: new Date(),
          validateMembership: jest.fn(),
          hasRole: jest.fn(),
          getPrimaryRole: jest.fn(),
          activate: jest.fn(),
          suspend: jest.fn(),
          terminate: jest.fn(),
          removePendingRequests: jest.fn(),
        },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: createDto.admissionReason,
        admissionDate: createDto.admissionDate,
        status: HospitalizationStatus.ADMITTED,
        room: createDto.room,
        bed: createDto.bed,
        medicalNotes: createDto.medicalNotes,
        treatmentPlan: createDto.treatmentPlan,
        examens: [],
        ordonnances: [],
        followups: [],
        createdByMembershipId: mockMembership.id,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as Hospitalization;

      hospitalizationRepo.create.mockReturnValue(mockHospitalization);
      hospitalizationRepo.save.mockResolvedValue(mockHospitalization);
      hospitalizationRepo.count.mockResolvedValue(0);
      patientRepo.findOne.mockResolvedValue(mockPatient);
      departmentRepo.findOne.mockResolvedValue(mockDepartment);
      staffRepo.findOne.mockResolvedValue(mockMembership);

      const result = await service.create(
        createDto,
        mockMembership,
        mockUser.id,
      );

      expect(result).toEqual(mockHospitalization);
      expect(auditService.logAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          action: AuditAction.CREATE,
          resourceType: AuditResourceType.HOSPITALIZATION,
          resourceId: mockHospitalization.id,
          userId: mockUser.id,
          endpoint: '/api/hospitalizations',
          httpMethod: 'POST',
          membershipId: mockMembership.id,
          newValues: expect.objectContaining({
            id: mockHospitalization.id,
            patientId: mockPatient.id,
            departmentId: mockDepartment.id,
            responsibleDoctorMembershipId: mockMembership.id,
          }),
          metadata: expect.objectContaining({
            message: 'Hospitalisation créée',
            patientId: mockPatient.id,
            departmentId: mockDepartment.id,
          }),
        }),
      );
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'patient.hospitalized',
        expect.any(Object),
      );
    });

    it('should throw NotFoundException when patient not found', async () => {
      const createDto = {
        patientId: 999,
        responsibleDoctorMembershipId: mockMembership.id,
        departmentId: 1,
        admissionReason: 'Test',
        admissionDate: new Date(),
      };

      patientRepo.findOne.mockResolvedValue(null);

      await expect(
        service.create(createDto, mockMembership, mockUser.id),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('updateStatus', () => {
    it('should update hospitalization status', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date(),
        status: HospitalizationStatus.ADMITTED,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Hospitalization;

      const updatedHospitalization = {
        ...mockHospitalization,
        status: HospitalizationStatus.IN_TREATMENT,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );
      hospitalizationRepo.save.mockResolvedValue(updatedHospitalization);

      const result = await service.updateStatus(
        1,
        HospitalizationStatus.IN_TREATMENT,
        'Patient started treatment',
        mockUser,
      );

      expect(result.status).toBe(HospitalizationStatus.IN_TREATMENT);
      expect(hospitalizationRepo.save).toHaveBeenCalled();
    });
  });

  describe('dischargePatient', () => {
    it('should discharge a patient', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date(),
        status: HospitalizationStatus.PENDING_DISCHARGE,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Hospitalization;

      const dischargedHospitalization = {
        ...mockHospitalization,
        status: HospitalizationStatus.DISCHARGED,
        dischargeType: DischargeType.NORMAL,
        dischargeSummary: 'Patient recovered well',
        dischargeDate: new Date(),
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );
      hospitalizationRepo.save.mockResolvedValue(dischargedHospitalization);

      const result = await service.dischargePatient(
        1,
        DischargeType.NORMAL,
        'Patient recovered well',
        mockUser,
      );

      expect(result.status).toBe(HospitalizationStatus.DISCHARGED);
      expect(hospitalizationRepo.save).toHaveBeenCalled();
      expect(eventEmitter.emit).toHaveBeenCalledWith('patient.discharged', {
        hospitalizationId: mockHospitalization.id,
        patientId: mockPatient.id,
        dischargeType: DischargeType.NORMAL,
        dischargeSummary: 'Patient recovered well',
      });
    });

    it('should throw BadRequestException when trying to discharge non-pending patient', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date(),
        status: HospitalizationStatus.DISCHARGED, // Déjà déchargé
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );

      await expect(
        service.dischargePatient(1, DischargeType.NORMAL, 'Test', mockUser),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('getFollowUps', () => {
    it('should return follow-ups for a hospitalization', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date(),
        status: HospitalizationStatus.ADMITTED,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as Hospitalization;

      const mockFollowUps = [
        {
          id: 1,
          hospitalization: mockHospitalization,
          staffMembership: { id: mockMembership.id },
          staffMembershipId: mockMembership.id,
          dateTime: new Date(),
          type: FollowUpType.ROUTINE,
          notes: 'Patient stable',
          alertDoctor: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ] as HospitalizationFollowUp[];

      hospitalizationRepo.findOne.mockResolvedValue(mockHospitalization);
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );
      followUpRepo.find.mockResolvedValue(mockFollowUps);

      const result = await service.getFollowUps(1, mockUser);
      expect(result).toEqual(mockFollowUps);
      expect(followUpRepo.find).toHaveBeenCalled();
    });
  });

  describe('getHospitalizationStatsByDepartment', () => {
    it('should return hospitalization statistics by department', async () => {
      const mockUser = { id: 1 } as User;
      const mockStats = [
        {
          departmentId: '1',
          departmentName: 'Médecine Interne',
          departmentCode: 'MED_INT',
          totalHospitalizations: '15',
          admitted: '5',
          inTreatment: '3',
          stable: '0',
          critical: '0',
          pendingDischarge: '2',
          discharged: '10',
          transferred: '0',
        },
      ];

      const mockTotalStats = {
        totalHospitalizations: '15',
        activeHospitalizations: '10',
        dischargedHospitalizations: '10',
      };

      (hospitalizationRepo as any).createQueryBuilder = jest
        .fn()
        .mockReturnValue({
          select: jest.fn().mockReturnThis(),
          leftJoin: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          setParameter: jest.fn().mockReturnThis(),
          groupBy: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getRawMany: jest.fn().mockResolvedValue(mockStats),
          getRawOne: jest.fn().mockResolvedValue(mockTotalStats),
        });

      const result =
        await service.getHospitalizationStatsByDepartment(mockUser);

      expect(result).toEqual({
        period: { startDate: null, endDate: null },
        summary: {
          totalDepartments: 1,
          totalHospitalizations: 15,
          activeHospitalizations: 10, // v6.0: ADMITTED + IN_TREATMENT + PENDING_DISCHARGE
          dischargedHospitalizations: 10,
        },
        byDepartment: [
          {
            departmentId: 1,
            departmentName: 'Médecine Interne',
            departmentCode: 'MED_INT',
            totalHospitalizations: 15,
            byStatus: {
              admitted: 5,
              inTreatment: 3,
              stable: 0,
              critical: 0,
              pendingDischarge: 2,
              discharged: 10,
              transferred: 0,
            },
            activePatients: 10, // 5 + 3 + 2 (v6.0)
          },
        ],
      });
    });
  });

  describe('getCurrentHospitalizedPatientsByDepartment', () => {
    it('should return current hospitalized patients by department', async () => {
      const mockUser = { id: 1 } as User;
      const mockStats = [
        {
          departmentId: '1',
          departmentName: 'Médecine Interne',
          departmentCode: 'MED_INT',
          currentPatients: '8',
        },
      ];

      (hospitalizationRepo as any).createQueryBuilder = jest
        .fn()
        .mockReturnValue({
          select: jest.fn().mockReturnThis(),
          leftJoin: jest.fn().mockReturnThis(),
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          groupBy: jest.fn().mockReturnThis(),
          orderBy: jest.fn().mockReturnThis(),
          getRawMany: jest.fn().mockResolvedValue(mockStats),
        });

      const result =
        await service.getCurrentHospitalizedPatientsByDepartment(mockUser);

      expect(result).toEqual({
        totalActivePatients: 8,
        departments: [
          {
            departmentId: 1,
            departmentName: 'Médecine Interne',
            departmentCode: 'MED_INT',
            currentPatients: 8,
          },
        ],
      });
    });
  });

  describe("Règles métier de fin d'hospitalisation", () => {
    it('isTerminalStatus: DISCHARGED / TRANSFERRED / DECEASED / AGAINST_ADVICE sont terminaux', () => {
      expect(
        HospitalizationService.isTerminalStatus(
          HospitalizationStatus.DISCHARGED,
        ),
      ).toBe(true);
      expect(
        HospitalizationService.isTerminalStatus(
          HospitalizationStatus.TRANSFERRED,
        ),
      ).toBe(true);
      expect(
        HospitalizationService.isTerminalStatus(
          HospitalizationStatus.IN_TREATMENT,
          DischargeType.DECEASED,
        ),
      ).toBe(true);
      expect(
        HospitalizationService.isTerminalStatus(
          HospitalizationStatus.IN_TREATMENT,
          DischargeType.AGAINST_ADVICE,
        ),
      ).toBe(true);
      expect(
        HospitalizationService.isTerminalStatus(
          HospitalizationStatus.IN_TREATMENT,
        ),
      ).toBe(false);
    });

    it('calculeNombreJoursHospitalisation: arrête le comptage à la date de fin', () => {
      const admission = new Date('2026-08-01T08:00:00');
      const discharge = new Date('2026-08-06T10:00:00');
      const jours = HospitalizationService.calculeNombreJoursHospitalisation(
        admission,
        discharge,
      );
      // 5 jours + 1 (jour d'admission compté) = 6 (ceil de 5.08)
      expect(jours).toBe(6);
    });

    it('transferPatient: définit dischargeDate, dischargeType=TRANSFER et émet la facturation', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.IN_TREATMENT,
        roomType: 'VIP',
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );
      hospitalizationRepo.save.mockImplementation(async (h: any) => h);

      const result = await service.transferPatient(
        1,
        mockUser.id,
        mockMembership,
        'Transfert vers chir',
        new Date('2026-08-04T09:00:00'),
      );

      expect(result.status).toBe(HospitalizationStatus.TRANSFERRED);
      expect(result.dischargeType).toBe(DischargeType.TRANSFER);
      expect(result.dischargeDate).toEqual(new Date('2026-08-04T09:00:00'));
      // Facturation des jours + clôture émis
      const jourEvents = eventEmitter.emit.mock.calls.filter(
        (call) => call[0] === 'hospitalisation.jour.facturable',
      );
      expect(jourEvents.length).toBeGreaterThan(0);
      expect(
        eventEmitter.emit.mock.calls.some(
          (call) => call[0] === 'hospitalisation.sortie',
        ),
      ).toBe(true);
    });

    it('transferPatient: refuse un transfert si l\u2019hospitalisation est déjà terminée', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.DISCHARGED,
        dischargeType: DischargeType.NORMAL,
        dischargeDate: new Date('2026-08-06T10:00:00'),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );

      await expect(
        service.transferPatient(1, mockUser.id, mockMembership),
      ).rejects.toThrow(BadRequestException);
    });

    it('updateStatus: refuse de modifier une hospitalisation terminée', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.DISCHARGED,
        dischargeType: DischargeType.NORMAL,
        dischargeDate: new Date('2026-08-06T10:00:00'),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );

      await expect(
        service.updateStatus(
          1,
          HospitalizationStatus.IN_TREATMENT,
          '',
          mockUser,
        ),
      ).rejects.toThrow('terminée');
    });

    it('dischargePatient: refuse une sortie si l\u2019hospitalisation est déjà terminée (décès)', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.IN_TREATMENT,
        dischargeType: DischargeType.DECEASED,
        dischargeDate: new Date('2026-08-03T08:00:00'),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );

      await expect(
        service.dischargePatient(
          1,
          DischargeType.NORMAL,
          'Sortie',
          mockUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('reopenHospitalization: autorise la réouverture d\u2019une sortie normale', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.DISCHARGED,
        dischargeType: DischargeType.NORMAL,
        dischargeDate: new Date('2026-08-06T10:00:00'),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );
      hospitalizationRepo.save.mockImplementation(async (h: any) => h);

      const result = await service.reopenHospitalization(
        1,
        mockUser.id,
        mockMembership,
      );
      expect(result.status).toBe(HospitalizationStatus.IN_TREATMENT);
      expect(result.dischargeDate).toBeUndefined();
      expect(result.dischargeType).toBeUndefined();
    });

    it('reopenHospitalization: autorise la réouverture d\u2019un transfert', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.TRANSFERRED,
        dischargeType: DischargeType.TRANSFER,
        dischargeDate: new Date('2026-08-04T09:00:00'),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );
      hospitalizationRepo.save.mockImplementation(async (h: any) => h);

      const result = await service.reopenHospitalization(
        1,
        mockUser.id,
        mockMembership,
      );
      expect(result.status).toBe(HospitalizationStatus.IN_TREATMENT);
    });

    it('reopenHospitalization: refuse la réouverture d\u2019un décès', async () => {
      const mockHospitalization = {
        id: 1,
        patient: mockPatient,
        responsibleDoctorMembership: { id: mockMembership.id },
        responsibleDoctorMembershipId: mockMembership.id,
        department: mockDepartment,
        user: mockUser,
        admissionReason: 'Initial reason',
        admissionDate: new Date('2026-08-01T08:00:00'),
        status: HospitalizationStatus.DISCHARGED,
        dischargeType: DischargeType.DECEASED,
        dischargeDate: new Date('2026-08-03T08:00:00'),
        createdAt: new Date(),
        updatedAt: new Date(),
        createdByMembershipId: mockMembership.id,
      } as Hospitalization;

      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(mockHospitalization),
      };
      hospitalizationRepo.createQueryBuilder.mockReturnValue(
        queryBuilder as any,
      );

      await expect(
        service.reopenHospitalization(1, mockUser.id, mockMembership),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
