import { Test, TestingModule } from '@nestjs/testing';
import { PatientService } from './patient.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Patient } from './patient.entity';
import { Repository } from 'typeorm';
import { NotFoundException } from '@nestjs/common';
import { Gender } from './patient.entity';

describe('PatientService', () => {
  let service: PatientService;
  let repo: Repository<Patient>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientService,
        {
          provide: getRepositoryToken(Patient),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<PatientService>(PatientService);
    repo = module.get<Repository<Patient>>(getRepositoryToken(Patient));
  });

  it('doit créer un patient', async () => {
    const createDto = {
      firstName: 'Jean',
      lastName: 'Mutombo',
      dateOfBirth: '1990-01-31',
      gender: Gender.MALE,
      phone: '+243900000000',
      address: 'Kinshasa',
      allergies: 'Pollen',
    };
    const staff = { id: 1, role: 'SECRETAIRE', user: { id: 1 } } as any;
    repo.create = jest.fn().mockReturnValue({ ...createDto, staff });
    repo.save = jest.fn().mockResolvedValue({ id: 1, ...createDto, staff });

    const result = await service.create(createDto, staff);

    expect(repo.create).toHaveBeenCalledWith({ ...createDto, staff });
    expect(repo.save).toHaveBeenCalled();
    expect(result).toHaveProperty('id', 1);
    expect(result).toHaveProperty('firstName', 'Jean');
    expect(result).toHaveProperty('gender', Gender.MALE);
  });

  it('doit lever NotFoundException si patient non trouvé', async () => {
    repo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.getPatientById(1)).rejects.toThrow(NotFoundException);
  });
});
