import { Test, TestingModule } from '@nestjs/testing';
import { ConsultationService } from './consultation.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Consultation } from './consultation.entity';
import { Repository } from 'typeorm';
import { ConsultationPolicy } from '../common/policies/consultation.policy';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { Department } from '../department/department.entity';
import { DossierMedicalService } from '../dossier-medical/dossier-medical.service';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ConfigService } from '@nestjs/config';
import { Staff } from '../staff/staff.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { AppLogger } from '../common/logger/logger.service';
import { AuditService } from '../audit/audit.service';
import { User } from '../user/user.entity';
import { PublicIdConverter } from '../common/utils/public-id-converter.helper';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { NotificationService } from '../notification/notification.service';
import { QuotaService } from '../quota/services/quota.service';

describe('ConsultationService', () => {
  let service: ConsultationService;
  let consultationRepo: any;
  let membershipRepo: any;
  let patientRepo: any;
  let examenRepo: any;
  let ordonnanceRepo: any;
  let policy: any;
  let dossierMedicalService: any;
  let configService: any;
  let staffRepo: any;
  let departmentRepo: any;
  let module: TestingModule;
  let cursorPaginationService: any;
  let quotaService: any;

  beforeEach(async () => {
    // Créer des mocks plus simples avec les méthodes nécessaires
    consultationRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn(),
      getMany: jest.fn(),
    };

    patientRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    examenRepo = {
      find: jest.fn(),
    };

    ordonnanceRepo = {
      find: jest.fn(),
    };

    staffRepo = {
      findOne: jest.fn(),
    };

    departmentRepo = {
      findOne: jest.fn(),
    };

    policy = {
      ensureUserCanAccess: jest.fn(),
    };

    dossierMedicalService = {
      create: jest.fn(),
      updateOrCreate: jest.fn(),
    };

    configService = {
      get: jest.fn().mockReturnValue('test-value'),
    };

    quotaService = {
      executeWithQuota: jest.fn(
        async (
          _userId: number,
          _module: unknown,
          callback: (manager: {
            getRepository: (entity: unknown) => typeof consultationRepo;
          }) => Promise<unknown>,
        ) =>
          callback({
            getRepository: () => consultationRepo,
          }),
      ),
    };

    module = await Test.createTestingModule({
      providers: [
        ConsultationService,
        {
          provide: getRepositoryToken(Consultation),
          useValue: consultationRepo,
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: patientRepo,
        },
        {
          provide: getRepositoryToken(Examen),
          useValue: examenRepo,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: ordonnanceRepo,
        },
        {
          provide: ConsultationPolicy,
          useValue: policy,
        },
        {
          provide: DossierMedicalService,
          useValue: dossierMedicalService,
        },
        {
          provide: ConfigService,
          useValue: configService,
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: staffRepo,
        },
        {
          provide: getRepositoryToken(Department),
          useValue: departmentRepo,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
            createAuditLog: jest.fn(),
            getAuditLogs: jest.fn(),
          },
        },
        {
          provide: PublicIdConverter,
          useValue: {
            convertStaffPublicIdToId: jest.fn().mockImplementation((input) => {
              if (typeof input === 'number') return Promise.resolve(input);
              if (typeof input === 'string') {
                // Simuler la conversion d'un publicId en id
                const match = input.match(/\d+/);
                return Promise.resolve(match ? parseInt(match[0], 10) : null);
              }
              return Promise.resolve(null);
            }),
            convertPatientPublicIdToId: jest
              .fn()
              .mockImplementation((input) => {
                if (typeof input === 'number') return Promise.resolve(input);
                if (typeof input === 'string') {
                  const match = input.match(/\d+/);
                  return Promise.resolve(match ? parseInt(match[0], 10) : null);
                }
                return Promise.resolve(null);
              }),
          },
        },
        {
          provide: CursorPaginationService,
          useValue: {
            paginate: jest.fn(),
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
          useValue: quotaService,
        },
      ],
    }).compile();

    service = module.get(ConsultationService);
    cursorPaginationService = module.get(CursorPaginationService);
    membershipRepo = module.get(getRepositoryToken(StaffMembership));
  });

  const buildConsultationQueryBuilder = (consultation: any) => ({
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(consultation),
  });

  it('doit lever ForbiddenException si accès interdit', async () => {
    const mockMembership = {
      id: 'membership-1',
      hasAdminRoles: () => false,
    } as any;
    consultationRepo.findOne.mockResolvedValue({ id: 1, medecin: { id: 2 } });
    await expect(service.remove(1, mockMembership, 2)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('doit lever NotFoundException si consultation non trouvée', async () => {
    const mockMembership = {
      id: 'membership-1',
      hasAdminRoles: () => true,
    } as any;
    consultationRepo.findOne.mockResolvedValue(null);
    await expect(service.remove(1, mockMembership, 2)).rejects.toThrow(
      NotFoundException,
    );
  });

  it('doit supprimer une consultation et logger', async () => {
    const mockMembership = {
      id: 'membership-1',
      hasAdminRoles: () => true,
    } as any;
    consultationRepo.findOne.mockResolvedValue({
      id: 1,
      user: { id: 2 },
      departmentId: 1,
      department: { id: 1 },
    });
    consultationRepo.remove.mockResolvedValue({ id: 1 });
    const result = await service.remove(1, mockMembership, 2);
    expect(result).toEqual({ message: 'Consultation successfully deleted' });
  });

  it('doit mapper les consultations vers le DTO dans findAllPaginated', async () => {
    const consultations = [
      {
        id: 1,
        patient: {},
        user: {},
        departement: { id: 1, name: 'Médecine Interne' },
        medecin: { id: 1, prenom: 'John', nom: 'Doe' },
        isValidated: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    const mockQueryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getCount: jest.fn().mockResolvedValue(1),
      getMany: jest.fn().mockResolvedValue(consultations),
      getManyAndCount: jest.fn().mockResolvedValue([consultations, 1]),
      alias: 'c',
    };
    consultationRepo.createQueryBuilder.mockReturnValue(
      mockQueryBuilder as any,
    );

    // Mock CursorPaginationService pour retourner les consultations
    jest.spyOn(cursorPaginationService, 'paginate').mockResolvedValue({
      data: consultations,
      nextCursor: null,
      hasMore: false,
      limit: 10,
    });

    const result = await service.findAllPaginated(1, { page: 1, limit: 10 });
    expect(result.data[0]).toHaveProperty('id', 1);
  });

  it('doit créer une consultation et retourner le DTO', async () => {
    const createDto = {
      patientId: 1,
      departementId: 1,
      medecinMembershipId: 'membership-1',
    };
    const mockMembership = {
      id: 'membership-1',
      structureId: 'structure-1',
      hasAdminRoles: () => false,
      hasMedicalRoles: () => true,
      hasNursingRoles: () => false,
      isCurrentlyActive: () => true,
    } as any;
    const mockPatient = {
      id: 1,
      user: { id: 2 },
      isArchived: false,
    };
    const mockMedecin = {
      id: 1,
      user: { id: 2 },
      role: 'MEDECIN',
      isActive: true,
      isDeleted: false,
    };
    const mockDepartement = {
      id: 1,
      name: 'Cardiologie',
    };

    patientRepo.findOne.mockResolvedValue(mockPatient);
    staffRepo.findOne.mockResolvedValue(mockMedecin);
    departmentRepo.findOne.mockResolvedValue(mockDepartement);

    // Mock the membership repository to return a membership
    const membershipRepo = module.get(getRepositoryToken(StaffMembership));
    membershipRepo.findOne.mockResolvedValue({
      id: 'membership-1',
      structureId: 'structure-1',
      hasMedicalRoles: () => true,
      hasNursingRoles: () => false,
      hasAdminRoles: () => false,
      isCurrentlyActive: () => true,
      roles: [],
    });

    consultationRepo.create.mockReturnValue({
      ...createDto,
      patient: mockPatient,
      medecin: mockMedecin,
      departement: mockDepartement,
      user: { id: 2 },
    });
    const savedConsultation = {
      id: 1,
      ...createDto,
      patient: mockPatient,
      medecin: mockMedecin,
      department: mockDepartement,
      user: { id: 2 },
    };
    consultationRepo.save.mockResolvedValue(savedConsultation);
    consultationRepo.find.mockResolvedValue([]);

    const result = await service.create(createDto, mockMembership, 2);
    expect(result).toBeDefined();
    expect(result.message).toBe('Consultation successfully created');
    expect(result.data).toBeDefined();
  });

  it('doit valider une consultation', async () => {
    const mockMembership = {
      id: 'membership-1',
      structureId: 'structure-1',
    } as any;
    const consultation = {
      id: 1,
      medecin: { id: 2 },
      patient: { id: 3 },
      user: { id: 2 },
      departmentId: 1,
      department: { id: 1 },
      motifConsultation: 'Test',
      diagnosticsConfirmes: ['Test'],
      planTraitement: 'Test',
    };
    const dto = {};

    consultationRepo.findOne.mockResolvedValue(consultation);
    consultationRepo.save.mockResolvedValue(consultation);

    const result = await service.validerConsultation(1, mockMembership, 2, dto);
    expect(result).toBeDefined();
    expect(result.message).toMatch(/Consultation successfully validated/);
  });

  it("doit lever une erreur si la consultation n'existe pas", async () => {
    const mockMembership = {
      id: 'membership-1',
      structureId: 'structure-1',
    } as any;
    const dto = {};
    consultationRepo.findOne.mockResolvedValue(null);

    await expect(
      service.validerConsultation(1, mockMembership, 2, dto),
    ).rejects.toThrow(NotFoundException);
  });

  it('doit retourner un message si la consultation est déjà validée', async () => {
    const mockMembership = {
      id: 'membership-1',
      structureId: 'structure-1',
    } as any;
    const mockConsultation = {
      id: 1,
      user: { id: 2 },
      patient: { id: 1, user: { id: 2 } },
      medecin: { id: 2 },
      departmentId: 1,
      department: { id: 1 },
      estValidee: true,
      ordonnances: [],
      examens: [],
    };
    const dto = {};

    consultationRepo.findOne.mockResolvedValue(mockConsultation);
    consultationRepo.save.mockResolvedValue(mockConsultation);

    const result = await service.validerConsultation(1, mockMembership, 2, dto);
    expect(result.message).toMatch(/Consultation successfully validated/);
  });

  it("doit récupérer les examens d'une consultation", async () => {
    const mockExamens = [
      { id: 1, type: 'BIOLOGIE', nature: 'Hématologie' },
      { id: 2, type: 'IMAGERIE', nature: 'Radiographie thorax' },
    ];
    const mockConsultation = {
      id: 1,
      user: { id: 2 },
      patient: { id: 1, user: { id: 2 } },
    };

    consultationRepo.findOne.mockResolvedValue(mockConsultation as any);
    examenRepo.find.mockResolvedValue(mockExamens);

    const result = await service.getExamensByConsultationId(1, 2);
    const data: any[] = result.data as any;
    expect(data).toHaveLength(2);
    expect(data[0]).toMatchObject(mockExamens[0] ?? {});
    expect(data[0].resultatsDisponibles).toBe(false);
    expect(result.message).toMatch(/Examens liés/);
    expect(examenRepo.find).toHaveBeenCalledWith({
      where: { consultationId: 1 },
      relations: ['patient', 'prescripteurMembership'],
      order: { createdAt: 'DESC' },
    });
  });

  it("doit récupérer les ordonnances d'une consultation", async () => {
    const mockOrdonnances = [
      { id: 1, medicaments: [{ nom: 'Med1', dosage: '500mg' }] },
      { id: 2, medicaments: [{ nom: 'Med2', dosage: '1g' }] },
    ];
    const mockConsultation = {
      id: 1,
      user: { id: 2 },
      patient: { id: 1, user: { id: 2 } },
    };

    consultationRepo.findOne.mockResolvedValue(mockConsultation as any);
    ordonnanceRepo.find.mockResolvedValue(mockOrdonnances);

    const result = await service.getOrdonnancesByConsultationId(1, 2);
    expect(result.data).toEqual(mockOrdonnances);
    expect(result.message).toMatch(/Ordonnances liées/);
  });

  it('autorise la 3e modification si le même créateur revient avec un autre membership de la même identité', async () => {
    const consultation = {
      id: 1,
      createdByMembershipId: 'membership-createur-1',
      createdByMembership: {
        id: 'membership-createur-1',
        identityId: 'identity-createur',
      },
      updateCount: 2,
      motifEtPlaintes: 'Ancien motif',
      user: { id: 2 },
    } as any;
    const queryBuilder = buildConsultationQueryBuilder(consultation);
    consultationRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);
    consultationRepo.save.mockImplementation(async (entity: any) => entity);

    const membership = {
      id: 'membership-createur-2',
      identityId: 'identity-createur',
    } as any;

    const result = await service.update(
      1,
      { motifEtPlaintes: 'Nouveau motif' } as any,
      membership,
      2,
    );

    expect(consultationRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        motifEtPlaintes: 'Nouveau motif',
        updateCount: 3,
      }),
    );
    expect(result.data.updateCount).toBe(3);
  });

  it("refuse la modification si l'identité authentifiée est différente, même pour un admin", async () => {
    const consultation = {
      id: 1,
      createdByMembershipId: 'membership-createur-1',
      createdByMembership: {
        id: 'membership-createur-1',
        identityId: 'identity-createur',
      },
      updateCount: 1,
      user: { id: 2 },
    } as any;
    const queryBuilder = buildConsultationQueryBuilder(consultation);
    consultationRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

    const membership = {
      id: 'membership-admin',
      identityId: 'identity-admin',
      hasAdminRoles: () => true,
    } as any;

    await expect(
      service.update(1, { motifEtPlaintes: 'Interdit' } as any, membership, 2),
    ).rejects.toThrow(ForbiddenException);
  });

  it('refuse toute 4e modification', async () => {
    const consultation = {
      id: 1,
      createdByMembershipId: 'membership-createur-1',
      createdByMembership: {
        id: 'membership-createur-1',
        identityId: 'identity-createur',
      },
      updateCount: 3,
      user: { id: 2 },
    } as any;
    const queryBuilder = buildConsultationQueryBuilder(consultation);
    consultationRepo.createQueryBuilder.mockReturnValue(queryBuilder as any);

    const membership = {
      id: 'membership-createur-2',
      identityId: 'identity-createur',
    } as any;

    await expect(
      service.update(1, { motifEtPlaintes: 'Trop tard' } as any, membership, 2),
    ).rejects.toThrow(ForbiddenException);
  });
});
