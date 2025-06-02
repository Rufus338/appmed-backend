import { Test, TestingModule } from '@nestjs/testing';
import { ExamenService } from './examens.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Examen } from './examens.entity';
import { Repository } from 'typeorm';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { ExamenType } from './examens.entity';
import { DossierMedicalService } from '../dossier-medical/dossier-medical.service';
import { Consultation } from '../consultation/consultation.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

describe('ExamenService', () => {
  let service: ExamenService;
  let examenRepo: Repository<Examen>;
  let consultationRepo: Repository<Consultation>;
  let ordonnanceRepo: Repository<Ordonnance>;
  let dossierMedicalService: DossierMedicalService;

  beforeEach(async () => {
    const mockDossierMedicalService = { create: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExamenService,
        {
          provide: getRepositoryToken(Examen),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: DossierMedicalService,
          useValue: mockDossierMedicalService,
        },
      ],
    }).compile();

    service = module.get<ExamenService>(ExamenService);
    examenRepo = module.get<Repository<Examen>>(getRepositoryToken(Examen));
    consultationRepo = module.get<Repository<Consultation>>(getRepositoryToken(Consultation));
    ordonnanceRepo = module.get<Repository<Ordonnance>>(getRepositoryToken(Ordonnance));
    dossierMedicalService = module.get<DossierMedicalService>(DossierMedicalService);
  });

  it('doit créer un examen', async () => {
    const mockConsultation = {
      id: 1,
      patient: {
        id: 1,
        user: {
          id: 2
        }
      }
    };
    const createDto = {
      consultationId: 1,
      type: ExamenType.LABO,
      nature: 'Hématologie',
      elementRecherche: 'CRP',
    };

    consultationRepo.findOne = jest.fn().mockResolvedValue(mockConsultation);
    examenRepo.create = jest.fn().mockReturnValue({ ...createDto, consultation: mockConsultation });
    examenRepo.save = jest.fn().mockResolvedValue({ id: 1, ...createDto, consultation: mockConsultation });

    const result = await service.create(createDto, 2);
    expect(examenRepo.create).toHaveBeenCalled();
    expect(examenRepo.save).toHaveBeenCalled();
    expect(result).toHaveProperty('id', 1);
  });

  it('doit lever une erreur si consultationId est manquant', async () => {
    const createDto = {
      type: ExamenType.LABO,
      nature: 'Hématologie',
      elementRecherche: 'CRP',
    };
    await expect(service.create(createDto as any, 2)).rejects.toThrow();
  });

  it('doit lever NotFoundException si examen non trouvé', async () => {
    examenRepo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.getExamenById(1, 2)).rejects.toThrow(NotFoundException);
  });

  it('doit lever ForbiddenException si accès interdit', async () => {
    const mockExamen = {
      id: 1,
      consultation: {
        patient: {
          user: {
            id: 999 // Different user ID
          }
        }
      }
    };
    examenRepo.findOne = jest.fn().mockResolvedValue(mockExamen);
    await expect(service.getExamenById(1, 2)).rejects.toThrow(ForbiddenException);
  });

  it('doit mapper les examens vers le DTO dans findAll', async () => {
    const examens = [
      {
        id: 1,
        type: ExamenType.LABO,
        nature: 'Hématologie',
        elementRecherche: 'CRP',
      },
    ];
    examenRepo.find = jest.fn().mockResolvedValue(examens);
    const result = await service.findAll();
    expect(result[0]).toHaveProperty('id', 1);
  });

  it('doit valider un examen', async () => {
    const mockExamen = {
      id: 1,
      consultation: {
        patient: {
          id: 1,
          user: {
            id: 2
          }
        }
      },
      isValidated: false,
      diagnosticsConfirmes: [],
      priseEnChargeManuelle: '',
      ordonnanceValidee: [],
      examensComplementairesValides: [],
    };

    examenRepo.findOne = jest.fn().mockResolvedValue(mockExamen);
    examenRepo.save = jest.fn().mockResolvedValue({ ...mockExamen, isValidated: true });

    const dto = {
      diagnosticsConfirmes: ['Diag'],
      priseEnChargeManuelle: 'Repos',
    };

    const result = await service.validerExamen(1, 2, dto);
    expect(result.message).toMatch(/Examen validé/);
    expect(dossierMedicalService.create).toHaveBeenCalled();
  });

  it("doit retourner un message si l'examen est déjà validé", async () => {
    const mockExamen = {
      id: 1,
      consultation: {
        patient: {
          id: 1,
          user: {
            id: 2
          }
        }
      },
      isValidated: true,
      diagnosticsConfirmes: [],
      priseEnChargeManuelle: '',
      ordonnanceValidee: [],
      examensComplementairesValides: [],
    };

    examenRepo.findOne = jest.fn().mockResolvedValue(mockExamen);
    
    const dto = {
      diagnosticsConfirmes: ['Diag'],
      priseEnChargeManuelle: 'Repos',
    };

    const result = await service.validerExamen(1, 2, dto);
    expect(result.message).toMatch(/déjà validé/i);
  });
});
