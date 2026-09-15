// ordonnance.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { OrdonnanceService } from './ordonnance.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { TreatmentProtocol } from '../protocols/entities/treatment-protocol.entity';
import { AuditService } from '../audit/audit.service';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';

const mockOrdonnanceRepo = {
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

describe('OrdonnanceService', () => {
  let service: OrdonnanceService;

  beforeEach(async () => {
    const mockRepository = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
      save: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdonnanceService,
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: mockOrdonnanceRepo,
        },
        {
          provide: getRepositoryToken(HospitalizationFollowUp),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Hospitalization),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(TreatmentProtocol),
          useValue: mockRepository,
        },
        {
          provide: AuditService,
          useValue: { logAsync: jest.fn().mockResolvedValue(undefined) },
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
          provide: DashboardCacheService,
          useValue: {
            invalidateStats: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<OrdonnanceService>(OrdonnanceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
