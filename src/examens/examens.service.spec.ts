import { BadRequestException } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ExamenService } from './examens.service';
import { Examen, ExamenNature, ExamenType } from './examens.entity';
import { Consultation } from '../consultation/consultation.entity';
import { HospitalizationFollowUp } from '../hospitalization/hospitalization-followup.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { ExamensIntegrationService } from './examens-integration.service';
import { AuditService } from '../audit/audit.service';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { CloudflareR2Service } from '../cloudflare-r2/cloudflare-r2.service';
import { NotificationService } from '../notification/notification.service';
import { LigneFacture } from '../facturation/ligne-facture.entity';
import { Paiement } from '../facturation/paiement.entity';
import { CatalogueExamen } from './catalogue-examen.entity';
import { Patient } from '../patient/patient.entity';

describe('ExamenService - référentiel et validation métier', () => {
  let service: ExamenService;
  let examenRepo: any;
  let consultationRepo: any;
  let followUpRepo: any;
  let catalogueRepo: any;
  let eventEmitter: any;

  const membership = {
    id: 'membership-1',
    structureId: 'structure-1',
    departmentId: 10,
    roles: [],
  } as unknown as StaffMembership;

  beforeEach(async () => {
    examenRepo = {
      create: jest.fn((payload) => payload),
      save: jest.fn(async (payload) => ({ id: 99, ...payload })),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    consultationRepo = {
      findOne: jest.fn(),
    };

    followUpRepo = {
      findOne: jest.fn(),
    };

    catalogueRepo = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };

    eventEmitter = { emit: jest.fn() };

    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn(),
    };

    examenRepo.createQueryBuilder.mockReturnValue(queryBuilder);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExamenService,
        {
          provide: getRepositoryToken(Examen),
          useValue: examenRepo,
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: consultationRepo,
        },
        {
          provide: getRepositoryToken(HospitalizationFollowUp),
          useValue: followUpRepo,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: {},
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: {
            findOne: jest.fn(),
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(LigneFacture),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn(),
            createQueryBuilder: jest.fn(() => ({
              select: jest.fn().mockReturnThis(),
              addSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              groupBy: jest.fn().mockReturnThis(),
              getRawMany: jest.fn().mockResolvedValue([]),
            })),
          },
        },
        {
          provide: getRepositoryToken(Paiement),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(CatalogueExamen),
          useValue: catalogueRepo,
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: ExamensIntegrationService,
          useValue: {
            createDossierFromExamen: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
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
            invalidateDashboardCache: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: NotificationService,
          useValue: {
            createNotification: jest.fn(),
            notifyStaff: jest.fn(),
          },
        },
        {
          provide: CloudflareR2Service,
          useValue: {
            uploadFile: jest.fn(),
            deleteFile: jest.fn(),
          },
        },
        {
          provide: EventEmitter2,
          useValue: eventEmitter,
        },
      ],
    }).compile();

    service = module.get(ExamenService);
  });

  it('expose les nouveaux examens ajoutés dans le référentiel partagé', () => {
    const referential = service.getExamenReferential();

    const biologyCodes = referential.naturesByType[ExamenType.BIOLOGIE].map(
      (nature) => nature.code,
    );
    const microbiologyCodes = referential.naturesByType[
      ExamenType.MICROBIOLOGIE
    ].map((nature) => nature.code);

    expect(biologyCodes).toContain(ExamenNature.GOUTTE_EPAISSE);
    expect(biologyCodes).toContain(ExamenNature.WIDAL);
    expect(biologyCodes).toContain(ExamenNature.VS);
    expect(microbiologyCodes).toContain(ExamenNature.HEMOCULTURE);
    expect(microbiologyCodes).toContain(ExamenNature.ECBU);
  });

  it('rejette une création avec une nature incompatible avec le type', async () => {
    await expect(
      service.create(
        {
          consultationId: 1,
          type: ExamenType.CARDIO,
          nature: ExamenNature.NFS,
        } as any,
        membership,
        1,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(consultationRepo.findOne).not.toHaveBeenCalled();
  });

  it('rejette une mise à jour qui rend le couple type/nature incohérent', async () => {
    const queryBuilder = examenRepo.createQueryBuilder();
    queryBuilder.getOne.mockResolvedValue({
      id: 42,
      createdByMembershipId: membership.id,
    });

    jest.spyOn(service, 'getExamenById').mockResolvedValue({
      id: 42,
      type: ExamenType.BIOLOGIE,
      nature: ExamenNature.CRP,
      description: 'Test',
      resultats: '',
      status: 'DEMANDE',
      diagnosticsConfirmes: [],
      priseEnCharge: '',
    } as any);

    await expect(
      service.update(
        42,
        membership,
        1,
        {
          type: ExamenType.CARDIO,
          nature: ExamenNature.CRP,
        } as any,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(examenRepo.save).not.toHaveBeenCalled();
  });

  it('rejette une création si le patient ne correspond pas à la consultation choisie', async () => {
    consultationRepo.findOne.mockResolvedValue({
      id: 1,
      departmentId: 10,
      createdByMembershipId: membership.id,
      createdByMembership: { id: membership.id },
      patient: { id: 7 },
    });

    await expect(
      service.create(
        {
          consultationId: 1,
          patientId: 99,
          type: ExamenType.BIOLOGIE,
          nature: ExamenNature.NFS,
        } as any,
        membership,
        1,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(examenRepo.create).not.toHaveBeenCalled();
  });

  it("rejette une création si le patient ne correspond pas au suivi d'hospitalisation choisi", async () => {
    followUpRepo.findOne.mockResolvedValue({
      id: 12,
      staffMembershipId: membership.id,
      staffMembership: { id: membership.id, structureId: membership.structureId },
      hospitalization: {
        id: 5,
        department: { id: 10 },
        patient: { id: 7 },
      },
    });

    await expect(
      service.createForFollowUp(
        {
          patientId: 99,
          type: ExamenType.BIOLOGIE,
          nature: ExamenNature.NFS,
        } as any,
        12,
        membership,
        1,
      ),
    ).rejects.toThrow(BadRequestException);

    expect(examenRepo.create).not.toHaveBeenCalled();
  });

  describe('facturation conditionnée au catalogue', () => {
    const validConsultation = {
      id: 1,
      departmentId: 10,
      createdByMembershipId: membership.id,
      createdByMembership: { id: membership.id },
      patient: { id: 7 },
    };

    beforeEach(() => {
      consultationRepo.findOne.mockResolvedValue(validConsultation);
      eventEmitter.emit.mockClear();
    });

    it('ne génère aucune facturation pour un examen hors catalogue', async () => {
      catalogueRepo.findOne.mockResolvedValue(null);

      await service.create(
        {
          consultationId: 1,
          type: ExamenType.BIOLOGIE,
          nature: ExamenNature.NFS,
        } as any,
        membership,
        1,
      );

      expect(eventEmitter.emit).not.toHaveBeenCalledWith(
        'examen.facturable',
        expect.anything(),
      );
    });

    it('ne génère aucune facturation pour un examen indisponible', async () => {
      catalogueRepo.findOne.mockResolvedValue({
        id: 1,
        code: 'NFS',
        nom: 'NFS',
        prix: 100,
        disponible: false,
      });

      await service.create(
        {
          consultationId: 1,
          type: ExamenType.BIOLOGIE,
          nature: ExamenNature.NFS,
        } as any,
        membership,
        1,
      );

      expect(eventEmitter.emit).not.toHaveBeenCalledWith(
        'examen.facturable',
        expect.anything(),
      );
    });

    it('génère la facturation pour un examen disponible au catalogue', async () => {
      catalogueRepo.findOne.mockResolvedValue({
        id: 1,
        code: 'NFS',
        nom: 'NFS',
        prix: 100,
        disponible: true,
      });

      await service.create(
        {
          consultationId: 1,
          type: ExamenType.BIOLOGIE,
          nature: ExamenNature.NFS,
        } as any,
        membership,
        1,
      );

      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'examen.facturable',
        expect.objectContaining({ codeExamen: 'NFS' }),
      );
    });
  });
});
