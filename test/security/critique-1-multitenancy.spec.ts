import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PatientService } from '../../src/patient/patient.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Patient } from '../../src/patient/patient.entity';
import { Staff } from '../../src/staff/staff.entity';
import { Repository } from 'typeorm';

describe('CRITIQUE #1: Multi-Tenancy', () => {
  let service: PatientService;
  let patientRepo: Repository<Patient>;

  const staffA = {
    id: 1,
    user: { id: 1 },
    role: 'MEDECIN',
  } as Staff;

  const staffB = {
    id: 2,
    user: { id: 2 },
    role: 'MEDECIN',
  } as Staff;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientService,
        {
          provide: getRepositoryToken(Patient),
          useValue: {
            findOne: jest.fn(),
            create: jest.fn(),
            save: jest.fn(),
            find: jest.fn(),
            count: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken('User'),
          useValue: {},
        },
        {
          provide: getRepositoryToken('Staff'),
          useValue: {},
        },
        {
          provide: getRepositoryToken('Consultation'),
          useValue: {},
        },
        {
          provide: getRepositoryToken('Examen'),
          useValue: {},
        },
        {
          provide: getRepositoryToken('Ordonnance'),
          useValue: {},
        },
        {
          provide: getRepositoryToken('ActeChirurgical'),
          useValue: {},
        },
        {
          provide: getRepositoryToken('DossierMedical'),
          useValue: {},
        },
        {
          provide: 'AuditService',
          useValue: {
            logAsync: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<PatientService>(PatientService);
    patientRepo = module.get<Repository<Patient>>(getRepositoryToken(Patient));
  });

  it('should prevent cross-tenant patient access', async () => {
    // Patient appartient à structure A
    const patientA = {
      id: 1,
      user: { id: 1 },
      firstName: 'John',
      lastName: 'Doe',
      isArchived: false,
    };

    (patientRepo.findOne as jest.Mock).mockResolvedValue(patientA);

    // Staff B tente d'accéder au patient de structure A
    await expect(service.findOne(1, staffB)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('should allow access to own tenant patient', async () => {
    const patientA = {
      id: 1,
      user: { id: 1 },
      firstName: 'John',
      lastName: 'Doe',
      isArchived: false,
    };

    (patientRepo.findOne as jest.Mock).mockResolvedValue(patientA);

    const result = await service.findOne(1, staffA);
    expect(result).toBeDefined();
    expect(result.data.firstName).toBe('John');
  });

  it('should throw NotFoundException when patient does not exist', async () => {
    (patientRepo.findOne as jest.Mock).mockResolvedValue(null);

    await expect(service.findOne(999, staffA)).rejects.toThrow(
      NotFoundException,
    );
  });
});

