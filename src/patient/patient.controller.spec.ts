import { Test, TestingModule } from '@nestjs/testing';
import { PatientController } from './patient.controller';
import { PatientService } from './patient.service';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../user/user.entity';
import { StaffIdentityMapping } from '../staff/entities/staff-identity-mapping.entity';
import { Identity } from '../auth/entities/identity.entity';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { QuotaGuard } from '../quota/guards/quota.guard';
import { QuotaService } from '../quota/services/quota.service';

describe('PatientController', () => {
  let controller: PatientController;
  let service: PatientService;
  const mockStaff: StaffMembership = {
    id: 'test-membership-id',
    identityId: 'test-identity-id',
    structureId: 'test-structure-id',
    departmentId: 7,
    status: 'active',
    roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
    getActiveRoles: () => [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
    isCurrentlyActive: () => true,
  } as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PatientController],
      providers: [
        {
          provide: PatientService,
          useValue: {
            create: jest.fn(),
            findAllPaginated: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            exportToCsv: jest.fn(),
            getStatistics: jest.fn(),
            getPatientHistory: jest.fn(),
            advancedSearch: jest.fn(),
            transferPatient: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest
              .fn()
              .mockResolvedValue({ id: 1, publicId: 'test-structure-id' }),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(StaffIdentityMapping),
          useValue: {
            findOne: jest.fn().mockResolvedValue({
              legacyStaffId: 1,
              membershipId: 'test-membership-id',
              fullyMigrated: true,
            }),
          },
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
          },
        },
        { provide: Reflector, useValue: {} },
        { provide: JwtService, useValue: { verify: jest.fn() } },
        { provide: ConfigService, useValue: {} },
        {
          provide: 'CACHE_MANAGER',
          useValue: { get: jest.fn(), set: jest.fn() },
        },
        {
          provide: QuotaGuard,
          useValue: {
            canActivate: jest.fn().mockResolvedValue(true),
          },
        },
        {
          provide: QuotaService,
          useValue: {
            checkQuota: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: LegacyCompatibilityService,
          useValue: {
            getUserIdFromStructureId: jest.fn().mockResolvedValue(1),
            getLegacyStaffIdFromMembership: jest.fn().mockResolvedValue(1),
            convertMembershipToLegacyStaff: jest
              .fn()
              .mockResolvedValue({ user: { id: 1 } }),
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

    controller = module.get<PatientController>(PatientController);
    service = module.get<PatientService>(PatientService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create and return the result', async () => {
      const dto = {
        firstName: 'Jean',
        lastName: 'Mutombo',
        dateOfBirth: '1990-01-31',
        gender: 'M',
        phone: '+243900000000',
        address: 'Kinshasa',
        allergies: 'Pollen',
      };
      const result = {
        message: 'Patient successfully created',
        data: { id: 1, ...dto },
      };
      jest.spyOn(service, 'create').mockResolvedValue(result as any);
      expect(await controller.create(mockStaff, dto as any)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(
        dto,
        expect.objectContaining({
          user: { id: 1 },
        }),
      );
    });
  });

  describe('findAll', () => {
    it('should call service.findAllPaginated and return the result', async () => {
      const result = {
        message: 'Paginated list of patients',
        data: [],
        total: 0,
        page: 1,
        limit: 10,
      };
      jest.spyOn(service, 'findAllPaginated').mockResolvedValue(result as any);
      expect(
        await controller.findAll(mockStaff, { page: 1, limit: 10 }),
      ).toEqual(result);
      expect(service.findAllPaginated).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should call service.findOne and return the result', async () => {
      const result = { message: 'Patient details', data: { id: 1 } };
      jest.spyOn(service, 'findOne').mockResolvedValue(result as any);
      expect(await controller.findOne(1, mockStaff)).toEqual(result);
      expect(service.findOne).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ user: { id: 1 } }),
        mockStaff,
      );
    });
  });

  describe('getPatientHistory', () => {
    it('should pass membership context to the service', async () => {
      const result = { message: 'Patient medical history', data: {} };
      jest.spyOn(service, 'getPatientHistory').mockResolvedValue(result as any);

      expect(await controller.getPatientHistory(1, mockStaff)).toEqual(result);
      expect(service.getPatientHistory).toHaveBeenCalledWith(1, 1, mockStaff);
    });
  });

  describe('update', () => {
    it('should call service.update and return the result', async () => {
      const dto = { address: 'Nouvelle adresse' };
      const result = {
        message: 'Patient successfully updated',
        data: { id: 1, ...dto },
      };
      jest.spyOn(service, 'update').mockResolvedValue(result as any);
      expect(await controller.update(1, dto as any, mockStaff)).toEqual(result);
      expect(service.update).toHaveBeenCalledWith(
        1,
        dto,
        expect.objectContaining({ user: { id: 1 } }),
      );
    });
  });

  describe('remove', () => {
    it('should call service.remove and return the result', async () => {
      const result = { message: 'Patient successfully archived' };
      jest.spyOn(service, 'remove').mockResolvedValue(result as any);
      expect(await controller.remove(1, mockStaff)).toEqual(result);
      expect(service.remove).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ user: { id: 1 } }),
      );
    });
  });

  describe('advancedSearch', () => {
    it('should pass membership to advanced search service calls', async () => {
      const result = { message: 'Advanced search results', count: 0, data: [] };
      jest.spyOn(service, 'advancedSearch').mockResolvedValue(result as any);

      expect(
        await controller.advancedSearch({ diagnosis: 'hta' }, mockStaff),
      ).toEqual(result);
      expect(service.advancedSearch).toHaveBeenCalledWith(
        { diagnosis: 'hta' },
        1,
        mockStaff,
      );
    });
  });
});
