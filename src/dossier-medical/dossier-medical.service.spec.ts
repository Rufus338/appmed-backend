import { Test, TestingModule } from '@nestjs/testing';
import { DossierMedicalService } from './dossier-medical.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DossierMedical } from './dossier-medical.entity';
import { Repository } from 'typeorm';

describe('DossierMedicalService', () => {
  let service: DossierMedicalService;
  let repo: Repository<DossierMedical>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DossierMedicalService,
        {
          provide: getRepositoryToken(DossierMedical),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<DossierMedicalService>(DossierMedicalService);
    repo = module.get<Repository<DossierMedical>>(
      getRepositoryToken(DossierMedical),
    );
  });

  it('doit créer un dossier médical', async () => {
    const createDto = {
      patientId: 1,
      typeSource: 'consultation',
      source: 'consultation',
      resume: 'Résumé',
    };
    const userId = 42;
    repo.create = jest.fn().mockReturnValue({ ...createDto, userId });
    repo.save = jest.fn().mockResolvedValue({ id: 1, ...createDto, userId });
    const result = await service.create(createDto, userId);
    expect(repo.create).toHaveBeenCalledWith({ ...createDto, userId });
    expect(repo.save).toHaveBeenCalled();
    expect(result).toHaveProperty('id', 1);
    expect(result).toHaveProperty('patientId', 1);
    expect(result).toHaveProperty('userId', 42);
  });

  it('doit lever une erreur si patientId est manquant', async () => {
    const createDto = {
      typeSource: 'consultation',
      source: 'consultation',
      resume: 'Résumé',
    };
    const userId = 42;
    await expect(service.create(createDto as any, userId)).rejects.toThrow();
  });

  it('doit lever une erreur si patientId est manquant', async () => {
    const createDto = {
      typeSource: 'consultation',
      source: 'consultation',
      resume: 'Résumé',
    };
    const userId = 42;
    await expect(service.create(createDto as any, userId)).rejects.toThrow();
  });
});
