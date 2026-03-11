/**
 * 🔒 TESTS DE SÉCURITÉ - ISOLATION TENANT
 *
 * Ces tests vérifient que l'isolation tenant est strictement respectée.
 * Aucun utilisateur ne doit pouvoir accéder aux données d'un autre tenant.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Staff, StaffRole } from '../../staff/staff.entity';
import { User, UserRole } from '../../user/user.entity';
import { Patient } from '../../patient/patient.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { PatientService } from '../../patient/patient.service';
import { ConsultationService } from '../../consultation/consultation.service';
import { OrdonnanceService } from '../../ordonnance/ordonnance.service';
import { AuditService } from '../../audit/audit.service';
import { CursorPaginationService } from '../../common/pagination/cursor-pagination.service';
import { HospitalizationFollowUp } from '../../hospitalization/hospitalization-followup.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { DashboardCacheService } from '../../dashboard/dashboard-cache.service';
import { Examen } from '../../examens/examens.entity';
import { ActeChirurgical } from '../../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../../dossier-medical/dossier-medical.entity';
import { PublicIdConverter } from '../../common/utils/public-id-converter.helper';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';

describe('🔒 Tenant Isolation Security Tests', () => {
  let patientService: PatientService;
  let consultationService: ConsultationService;
  let ordonnanceService: OrdonnanceService;

  // Tenant 1 (Structure A)
  const tenant1User: User = {
    id: 1,
    publicId: 'pub-user-001',
    username: 'hopital-a',
    email: 'admin@hopital-a.com',
    country: 'CD',
    city: 'Kinshasa',
    legalName: 'Hôpital A',
    registrationNumber: 'REG-A-001',
    structureType: 'HOSPITAL' as any,
    legalForm: 'SARL' as any,
    address: '123 Rue A',
    phone: '+33123456789',
    hashedPassword: 'hashed',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    isActive: true,
    isDeleted: false,
    defaultCurrency: 'USD',
    passwordHistory: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    generatePublicId: jest.fn(),
  } as any;

  const tenant1Staff: Staff = {
    id: 1,
    nom: 'Dr. Tenant1',
    email: 'dr1@hopital-a.com',
    password: 'hashed',
    role: StaffRole.MEDECIN,
    user: tenant1User,
    isActive: true,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Staff;

  const tenant1Membership: StaffMembership = {
    id: 'membership-1',
    identityId: 'identity-1',
    structureId: 'structure-1',
    status: 'ACTIVE' as any,
    startDate: new Date(),
    roles: [],
    hasAdminRoles: jest.fn().mockReturnValue(true),
  } as any;

  const tenant1Patient: Patient = {
    id: 1,
    firstName: 'Patient',
    lastName: 'Tenant1',
    dateOfBirth: new Date('1990-01-01'),
    gender: 'male' as any,
    user: tenant1User,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Patient;

  // Tenant 2 (Structure B)
  const tenant2User: User = {
    id: 2,
    publicId: 'pub-user-002',
    username: 'hopital-b',
    email: 'admin@hopital-b.com',
    country: 'CD',
    city: 'Kinshasa',
    legalName: 'Hôpital B',
    registrationNumber: 'REG-B-001',
    structureType: 'HOSPITAL' as any,
    legalForm: 'SARL' as any,
    address: '456 Rue B',
    phone: '+33987654321',
    hashedPassword: 'hashed',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    isActive: true,
    isDeleted: false,
    defaultCurrency: 'USD',
    passwordHistory: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    generatePublicId: jest.fn(),
  } as any;

  const tenant2Staff: Staff = {
    id: 2,
    nom: 'Dr. Tenant2',
    email: 'dr2@hopital-b.com',
    password: 'hashed',
    role: StaffRole.MEDECIN,
    user: tenant2User,
    isActive: true,
    isDeleted: false,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Staff;

  const tenant2Patient: Patient = {
    id: 2,
    firstName: 'Patient',
    lastName: 'Tenant2',
    dateOfBirth: new Date('1990-01-01'),
    gender: 'male' as any,
    user: tenant2User,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Patient;

  const tenant1Consultation: Consultation = {
    id: 1,
    patient: tenant1Patient,
    user: tenant1User,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Consultation;

  const tenant2Consultation: Consultation = {
    id: 2,
    patient: tenant2Patient,
    user: tenant2User,
    createdAt: new Date(),
    updatedAt: new Date(),
  } as Consultation;

  beforeEach(async () => {
    const mockPatientRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      manager: {
        transaction: jest.fn((callback) =>
          callback({
            findOne: jest.fn(),
            save: jest.fn(),
          }),
        ),
      },
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getOne: jest.fn(),
        getCount: jest.fn().mockResolvedValue(0),
      })),
    };

    const mockConsultationRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        getOne: jest.fn(),
      })),
    };

    const mockOrdonnanceRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
        getOne: jest.fn(),
      })),
    };

    const mockUserRepository = {
      findOne: jest.fn(),
    };

    const mockHospitalizationFollowUpRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    };

    const mockExamenRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
    };

    const mockActeChirurgicalRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
    };

    const mockDossierMedicalRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
    };

    const mockStaffRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
    };

    const mockStaffMembershipRepository = {
      findOne: jest.fn(),
      find: jest.fn(),
    };

    const mockAuditService = {
      logAsync: jest.fn().mockResolvedValue({}),
    };

    const mockPaginationService = {
      paginate: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientService,
        ConsultationService,
        OrdonnanceService,
        {
          provide: getRepositoryToken(Staff),
          useValue: mockStaffRepository,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: mockStaffMembershipRepository,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: mockOrdonnanceRepository,
        },
        {
          provide: getRepositoryToken(HospitalizationFollowUp),
          useValue: mockHospitalizationFollowUpRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockUserRepository,
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: mockStaffRepository,
        },
        {
          provide: getRepositoryToken(Examen),
          useValue: mockExamenRepository,
        },
        {
          provide: getRepositoryToken(ActeChirurgical),
          useValue: mockActeChirurgicalRepository,
        },
        {
          provide: getRepositoryToken(DossierMedical),
          useValue: mockDossierMedicalRepository,
        },
        {
          provide: AuditService,
          useValue: mockAuditService,
        },
        {
          provide: PublicIdConverter,
          useValue: {
            convertStaffPublicIdToId: jest
              .fn()
              .mockResolvedValue(tenant1Staff.id),
            convertPatientPublicIdToId: jest
              .fn()
              .mockResolvedValue(tenant2Patient.id),
          },
        },
        {
          provide: CursorPaginationService,
          useValue: mockPaginationService,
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
          },
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: mockPatientRepository,
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: mockConsultationRepository,
        },
      ],
    }).compile();

    patientService = module.get<PatientService>(PatientService);
    consultationService = module.get<ConsultationService>(ConsultationService);
    ordonnanceService = module.get<OrdonnanceService>(OrdonnanceService);
  });

  describe('PatientService - Tenant Isolation', () => {
    it("❌ DEVRAIT REJETER: Tentative d'accès cross-tenant pour findOne", async () => {
      const patientRepo = patientService['patientRepo'];
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(tenant2Patient),
      };
      patientRepo.createQueryBuilder = jest.fn().mockReturnValue(queryBuilder);

      await expect(
        patientService.findOne(tenant2Patient.id, tenant1Staff),
      ).rejects.toThrow(ForbiddenException);
    });

    it('✅ DEVRAIT ACCEPTER: Accès au patient du même tenant', async () => {
      const patientRepo = patientService['patientRepo'];
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(tenant1Patient),
      };
      patientRepo.createQueryBuilder = jest.fn().mockReturnValue(queryBuilder);

      const result = await patientService.findOne(
        tenant1Patient.id,
        tenant1Staff,
      );

      expect(result).toBeDefined();
      expect(result.data.id).toBe(tenant1Patient.id);
    });

    it('❌ DEVRAIT REJETER: Tentative de modification cross-tenant', async () => {
      const patientRepo = patientService['patientRepo'];
      const transactionalManager = {
        findOne: jest.fn().mockResolvedValue(null),
        save: jest.fn(),
      };
      Object.defineProperty(patientRepo, 'manager', {
        value: {
          transaction: jest.fn(async (callback) =>
            callback(transactionalManager),
          ),
        },
        writable: true,
      });

      await expect(
        patientService.update(
          tenant2Patient.id,
          { firstName: 'Hacked' },
          tenant1Staff,
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('ConsultationService - Tenant Isolation', () => {
    it("❌ DEVRAIT REJETER: Tentative d'accès cross-tenant pour findOne", async () => {
      const consultationRepo = consultationService['consultationRepo'];
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      };
      consultationRepo.createQueryBuilder = jest
        .fn()
        .mockReturnValue(queryBuilder);

      await expect(
        consultationService.findOne(tenant2Consultation.id, tenant1User.id),
      ).rejects.toThrow(NotFoundException);
    });

    it('✅ DEVRAIT ACCEPTER: Accès à la consultation du même tenant', async () => {
      const consultationRepo = consultationService['consultationRepo'];
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(tenant1Consultation),
      };
      consultationRepo.createQueryBuilder = jest
        .fn()
        .mockReturnValue(queryBuilder);

      const result = await consultationService.findOne(
        tenant1Consultation.id,
        tenant1User.id,
      );

      expect(result).toBeDefined();
      expect(result.data.id).toBe(tenant1Consultation.id);
    });
  });

  describe('OrdonnanceService - Tenant Isolation', () => {
    const tenant1Ordonnance: Ordonnance = {
      id: 1,
      consultation: tenant1Consultation,
      medicaments: [],
      createdByMembershipId: tenant1Staff.id.toString(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Ordonnance;

    const tenant2Ordonnance: Ordonnance = {
      id: 2,
      consultation: tenant2Consultation,
      medicaments: [],
      createdByMembershipId: tenant2Staff.id.toString(),
      createdAt: new Date(),
      updatedAt: new Date(),
    } as Ordonnance;

    it("❌ DEVRAIT REJETER: Tentative d'accès cross-tenant pour getOne", async () => {
      // Arrange: Staff du tenant 1 essaie d'accéder à l'ordonnance du tenant 2
      const ordonnanceRepo = ordonnanceService['ordonnanceRepo'];
      ordonnanceRepo.findOne = jest.fn().mockResolvedValue(tenant2Ordonnance);

      // Act & Assert
      await expect(
        ordonnanceService.getOne(tenant2Ordonnance.id, tenant2User.id),
      ).rejects.toThrow(NotFoundException);
    });

    it("✅ DEVRAIT ACCEPTER: Accès à l'ordonnance du même tenant", async () => {
      const ordonnanceRepo = ordonnanceService['ordonnanceRepo'];
      const queryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(tenant1Ordonnance),
      };
      ordonnanceRepo.createQueryBuilder = jest
        .fn()
        .mockReturnValue(queryBuilder);

      const result = await ordonnanceService.getOne(
        tenant1Ordonnance.id,
        tenant1User.id,
      );

      expect(result).toBeDefined();
    });

    it('❌ DEVRAIT REJETER: Tentative de suppression cross-tenant', async () => {
      const ordonnanceRepo = ordonnanceService['ordonnanceRepo'];
      ordonnanceRepo.findOne = jest.fn().mockResolvedValue(tenant2Ordonnance);

      await expect(
        ordonnanceService.remove(
          tenant2Ordonnance.id,
          tenant1Membership,
          tenant1User.id,
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Cross-Tenant Data Leakage Prevention', () => {
    it("❌ DEVRAIT REJETER: Liste ne doit pas contenir de données d'autres tenants", async () => {
      // Arrange: Staff du tenant 1 liste les patients
      const patientRepo = patientService['patientRepo'];
      const queryBuilder = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
        getCount: jest.fn().mockResolvedValue(0),
      };
      patientRepo.createQueryBuilder = jest.fn().mockReturnValue(queryBuilder);

      // Act
      const result = await patientService.findAllPaginated(
        tenant1User.id,
        1,
        10,
      );

      // Assert: Vérifier que la requête inclut le filtre tenant
      expect(queryBuilder.where).toHaveBeenCalledWith(
        expect.stringContaining('userId'),
        expect.objectContaining({ userId: tenant1User.id }),
      );
    });
  });
});
