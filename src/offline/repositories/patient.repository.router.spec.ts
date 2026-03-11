// 📁 src/offline/repositories/patient.repository.router.spec.ts
// Tests de base pour PatientRepositoryRouter

import { Test, TestingModule } from '@nestjs/testing';
import { PatientRepositoryRouter } from './patient.repository.router';
import { DatabaseRoutingService } from '../services/database-routing.service';
import { Patient } from '../../patient/patient.entity';
import { PatientOffline } from '../entities/patient.sqlite';

describe('PatientRepositoryRouter', () => {
  let service: PatientRepositoryRouter;
  let databaseRouting: DatabaseRoutingService;
  let mockLocalRepo: any;

  beforeEach(async () => {
    mockLocalRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PatientRepositoryRouter,
        {
          provide: DatabaseRoutingService,
          useValue: {
            isOnline: jest.fn(() => false),
            getCloudRepository: jest.fn(),
            getLocalRepository: jest.fn(() => mockLocalRepo),
          },
        },
      ],
    }).compile();

    service = module.get<PatientRepositoryRouter>(PatientRepositoryRouter);
    databaseRouting = module.get<DatabaseRoutingService>(DatabaseRoutingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findById', () => {
    it('should find patient by id in offline mode', async () => {
      const mockPatient = { id: '1', userId: 1, firstName: 'John', lastName: 'Doe' };
      mockLocalRepo.findOne.mockResolvedValue(mockPatient);

      const result = await service.findById('1', 1);
      expect(result).toEqual(mockPatient);
      expect(mockLocalRepo.findOne).toHaveBeenCalledWith({
        where: { id: '1', userId: 1 },
      });
    });
  });

  describe('save', () => {
    it('should save patient in offline mode', async () => {
      const mockPatientData = { firstName: 'John', lastName: 'Doe', userId: 1 };
      const mockSaved = { id: 'uuid-123', ...mockPatientData, syncStatus: 'pending' };
      mockLocalRepo.create.mockReturnValue(mockSaved);
      mockLocalRepo.save.mockResolvedValue(mockSaved);

      const result = await service.save(mockPatientData, 1);
      expect(result).toBeDefined();
      expect((result as PatientOffline).syncStatus).toBe('pending');
      expect(mockLocalRepo.create).toHaveBeenCalled();
      expect(mockLocalRepo.save).toHaveBeenCalled();
    });
  });
});

