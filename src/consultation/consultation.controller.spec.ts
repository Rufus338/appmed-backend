import { Test, TestingModule } from '@nestjs/testing';
import { ConsultationController } from './consultation.controller';
import { ConsultationService } from './consultation.service';
import { IAService } from '../ia/ia.service';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../user/user.entity';
import { Identity } from '../auth/entities/identity.entity';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { MedicalSearchService } from '../search/services/medical-search.service';
import { QuotaService } from '../quota/services/quota.service';

describe('ConsultationController', () => {
  let controller: ConsultationController;
  let service: ConsultationService;
  let iaService: IAService;
  const mockStaff: StaffMembership = {
    id: 'test-membership-id',
    identityId: 'test-identity-id',
    structureId: 'test-structure-id',
    status: 'active',
    roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
    getActiveRoles: () => [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
    isCurrentlyActive: () => true,
  } as any;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ConsultationController],
      providers: [
        {
          provide: ConsultationService,
          useValue: {
            create: jest.fn(),
            findAllPaginated: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            validerConsultation: jest.fn(),
            getExamensByConsultationId: jest.fn(),
            getOrdonnancesByConsultationId: jest.fn(),
          },
        },
        {
          provide: IAService,
          useValue: {
            analyseConsultationComplete: jest.fn(),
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
        { provide: LegacyCompatibilityService, useValue: { getUserIdFromStructureId: jest.fn().mockResolvedValue(1) } },
        {
          provide: MedicalSearchService,
          useValue: {
            search: jest.fn(),
            listPatients: jest.fn(),
            facets: jest.fn(),
          },
        },
        { provide: QuotaService, useValue: { checkQuota: jest.fn().mockResolvedValue({ allowed: true }) } },
      ],
    }).compile();

    controller = module.get<ConsultationController>(ConsultationController);
    service = module.get<ConsultationService>(ConsultationService);
    iaService = module.get<IAService>(IAService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create and return the result', async () => {
      const dto = {
        patientId: 1,
        departementId: 1,
        medecinId: 1,
        plaintesPrincipales: 'Fièvre',
      };
      const mockStaffObj = {
        id: 'test-membership-id',
        identityId: 'test-identity-id',
        structureId: 'test-structure-id',
        status: 'active',
        roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
        getActiveRoles: () => [
          { role: StaffRole.MEDECIN_SIMPLE, active: true },
        ],
        isCurrentlyActive: () => true,
        user: { id: 1 },
      } as any;
      const mockIdentity = {
        id: 'test-identity-id',
      } as any;
      const result = {
        message: 'Consultation successfully created',
        data: { id: 1, ...dto },
      };
      jest.spyOn(service, 'create').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.create(mockStaffObj, dto)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, mockStaffObj, 1);
    });
  });

  describe('getConsultations', () => {
    it('should call service.findAllPaginated and return the result', async () => {
      const mockStaffObj = {
        id: 'test-membership-id',
        identityId: 'test-identity-id',
        structureId: 'test-structure-id',
        status: 'active',
        roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
        getActiveRoles: () => [
          { role: StaffRole.MEDECIN_SIMPLE, active: true },
        ],
        isCurrentlyActive: () => true,
        user: { id: 1 },
      } as any;
      const result = {
        message: 'Consultations paginées',
        data: [],
        total: 0,
        page: 1,
        limit: 10,
      };
      jest.spyOn(service, 'findAllPaginated').mockResolvedValue(result as any);
      // @ts-ignore
      expect(
        await controller.getConsultations(mockStaffObj, { page: 1, limit: 10 }),
      ).toEqual(result);
      expect(service.findAllPaginated).toHaveBeenCalledWith(
        mockStaffObj.user.id,
        { page: 1, limit: 10 },
        mockStaffObj,
      );
    });
  });

  describe('validerConsultation', () => {
    it('should call service.validerConsultation and return the result', async () => {
      const mockStaffObj = {
        id: 'test-membership-id',
        identityId: 'test-identity-id',
        structureId: 'test-structure-id',
        status: 'active',
        roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
        getActiveRoles: () => [
          { role: StaffRole.MEDECIN_SIMPLE, active: true },
        ],
        isCurrentlyActive: () => true,
        user: { id: 1 },
      } as any;
      const mockIdentity = {
        id: 'test-identity-id',
      } as any;
      const dto = {};
      const result = {
        message: 'Consultation validée',
        consultation: { id: 1 },
      };
      jest
        .spyOn(service, 'validerConsultation')
        .mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.validerConsultation(1, mockStaffObj, dto)).toEqual(result);
      expect(service.validerConsultation).toHaveBeenCalledWith(
        1,
        mockStaffObj,
        1,
        dto,
      );
    });
  });

  describe('getExamensByConsultation', () => {
    it('should call service.getExamensByConsultationId and return the result', async () => {
      const mockStaffObj = {
        id: 'test-membership-id',
        identityId: 'test-identity-id',
        structureId: 'test-structure-id',
        status: 'active',
        roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
        getActiveRoles: () => [
          { role: StaffRole.MEDECIN_SIMPLE, active: true },
        ],
        isCurrentlyActive: () => true,
        user: { id: 1 },
      } as any;
      const result = { message: 'Examens liés à la consultation', data: [] };
      jest
        .spyOn(service, 'getExamensByConsultationId')
        .mockResolvedValue(result as any);
      // @ts-ignore
      expect(
        await controller.getExamensByConsultation(1, mockStaffObj),
      ).toEqual(result);
      expect(service.getExamensByConsultationId).toHaveBeenCalledWith(
        1,
        mockStaffObj.user.id,
        mockStaffObj,
      );
    });
  });

  describe('getOrdonnancesByConsultation', () => {
    it('should call service.getOrdonnancesByConsultationId and return the result', async () => {
      const mockStaffObj = {
        id: 'test-membership-id',
        identityId: 'test-identity-id',
        structureId: 'test-structure-id',
        status: 'active',
        roles: [{ role: StaffRole.MEDECIN_SIMPLE, active: true }],
        getActiveRoles: () => [
          { role: StaffRole.MEDECIN_SIMPLE, active: true },
        ],
        isCurrentlyActive: () => true,
        user: { id: 1 },
      } as any;
      const result = {
        message: 'Ordonnances liées à la consultation',
        data: [],
      };
      jest
        .spyOn(service, 'getOrdonnancesByConsultationId')
        .mockResolvedValue(result as any);
      // @ts-ignore
      expect(
        await controller.getOrdonnancesByConsultation(1, mockStaffObj),
      ).toEqual({ message: result.message, data: result.data });
      expect(service.getOrdonnancesByConsultationId).toHaveBeenCalledWith(
        1,
        mockStaffObj.user.id,
        mockStaffObj,
      );
    });
  });
});
