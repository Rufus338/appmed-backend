import { Test, TestingModule } from '@nestjs/testing';
import { DossierMedicalService } from './dossier-medical.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DossierMedical } from './dossier-medical.entity';
import { Repository } from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { ForbiddenException } from '@nestjs/common';

describe('DossierMedicalService', () => {
  let service: DossierMedicalService;
  let dossierRepo: Repository<DossierMedical>;
  let patientRepo: Repository<Patient>;
  let userRepo: Repository<User>;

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
        {
          provide: getRepositoryToken(Patient),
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
      ],
    }).compile();

    service = module.get<DossierMedicalService>(DossierMedicalService);
    dossierRepo = module.get<Repository<DossierMedical>>(
      getRepositoryToken(DossierMedical),
    );
    patientRepo = module.get<Repository<Patient>>(getRepositoryToken(Patient));
    userRepo = module.get<Repository<User>>(getRepositoryToken(User));
  });

  it('doit créer un dossier médical', async () => {
    const createDto = {
      patientId: 1,
      typeSource: 'consultation',
      source: 'consultation',
      resume: 'Résumé',
    };
    const userId = 42;
    const mockPatient = { id: 1 } as Patient;
    const mockUser = { id: userId } as User;
    const mockDossier = { ...createDto, user: mockUser, patient: mockPatient };

    jest.spyOn(patientRepo, 'findOne').mockResolvedValue(mockPatient);
    jest.spyOn(userRepo, 'findOne').mockResolvedValue(mockUser);
    jest.spyOn(dossierRepo, 'create').mockReturnValue(mockDossier as any);
    jest
      .spyOn(dossierRepo, 'save')
      .mockResolvedValue({ id: 1, ...mockDossier } as any);

    const result = await service.create(createDto, userId);
    expect(patientRepo.findOne).toHaveBeenCalledWith({
      where: { id: createDto.patientId, user: { id: userId } },
    });
    expect(userRepo.findOne).toHaveBeenCalledWith({ where: { id: userId } });
    expect(dossierRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ resume: 'Résumé' }),
    );
    expect(dossierRepo.save).toHaveBeenCalled();
    expect((result.data as any)?.id).toEqual(1);
  });

  it("doit lever une erreur si le patient n'appartient pas à l'utilisateur", async () => {
    const createDto = { patientId: 1 } as any;
    const userId = 42;
    jest.spyOn(patientRepo, 'findOne').mockResolvedValue(null);
    await expect(service.create(createDto, userId)).rejects.toThrow(
      ForbiddenException,
    );
  });
});
