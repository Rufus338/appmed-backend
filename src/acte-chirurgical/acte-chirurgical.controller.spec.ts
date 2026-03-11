import { Test, TestingModule } from '@nestjs/testing';
import { ActeChirurgicalController } from './acte-chirurgical.controller';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { StaffGuard } from '../staff/staff.guard';
import { Reflector } from '@nestjs/core';
import { StaffService } from '../staff/staff.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../user/user.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { AccessDecisionService } from '../security/access-decision.service';
import { BreakGlassService } from '../security/break-glass.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

describe('ActeChirurgicalController', () => {
  let controller: ActeChirurgicalController;
  let service: ActeChirurgicalService;
  let userRepository: any;

  const mockStaff = {
    id: 'test-membership-id',
    structureId: 'structure-1',
    role: 'MEDECIN',
    getActiveRoles: () => [],
    isCurrentlyActive: () => true,
  };

  beforeEach(async () => {
    userRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 1 }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ActeChirurgicalController],
      providers: [
        {
          provide: ActeChirurgicalService,
          useValue: {
            create: jest.fn(),
            findAll: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            remove: jest.fn(),
            validerActe: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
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
        { provide: StaffGuard, useValue: { canActivate: jest.fn().mockReturnValue(true) } },
        { provide: Reflector, useValue: {} },
        { provide: StaffService, useValue: {} },
        { provide: JwtService, useValue: { verify: jest.fn() } },
        { provide: ConfigService, useValue: {} },
        { provide: LegacyCompatibilityService, useValue: { getUserIdFromStructureId: jest.fn().mockResolvedValue(1) } },
      ],
    }).compile();

    controller = module.get<ActeChirurgicalController>(ActeChirurgicalController);
    service = module.get<ActeChirurgicalService>(ActeChirurgicalService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should call service.create and return the result', async () => {
      const dto = {
        dateOperation: new Date().toISOString(),
        indication: 'Appendicite aiguë',
        diagnosticPreOp: 'Appendicite',
        typeIntervention: 'Chirurgie générale',
        deroulement: 'Déroulement normal',
        constats: 'Constats per-opératoires',
        actesPoses: 'Appendicectomie réalisée',
        surveillancePostOp: 'Surveillance standard',
        chirurgienPrincipal: 'Dr X',
        assistants: ['Dr Y', 'Dr Z'],
        anesthesiste: 'Dr A',
        patientId: 1,
        consultationId: 1,
      };
      const result = { id: 1, ...dto };
      jest.spyOn(service, 'create').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.create(dto, mockStaff)).toEqual(result);
      expect(service.create).toHaveBeenCalledWith(dto, mockStaff, 1);
    });
  });

  describe('findAll', () => {
    it('should call service.findAll and return the result', async () => {
      const result = { data: [], total: 0 };
      jest.spyOn(service, 'findAll').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.findAll(mockStaff, undefined, undefined, undefined)).toEqual(result);
      expect(service.findAll).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should call service.findOne and return the result', async () => {
      const result = { id: 1 };
      jest.spyOn(service, 'findOne').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.findOne(1, mockStaff)).toEqual(result);
      expect(service.findOne).toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('should call service.update and return the result', async () => {
      const dto = { indication: 'Appendicite modifiée' };
      const result = { id: 1, ...dto };
      jest.spyOn(service, 'update').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.update(1, dto, mockStaff)).toEqual(result);
      expect(service.update).toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('should call service.remove and return the result', async () => {
      const result = { success: true };
      jest.spyOn(service, 'remove').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.remove(1, mockStaff)).toEqual(result);
      expect(service.remove).toHaveBeenCalled();
    });
  });

  describe('valider', () => {
    it('should call service.validerActe and return the result', async () => {
      const result = { message: 'Acte validé' };
      jest.spyOn(service, 'validerActe').mockResolvedValue(result as any);
      // @ts-ignore
      expect(await controller.valider(1, mockStaff)).toEqual(result);
      expect(service.validerActe).toHaveBeenCalled();
    });
  });
}); 