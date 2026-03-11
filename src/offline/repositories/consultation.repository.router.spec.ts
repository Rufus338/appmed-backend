// 📁 src/offline/repositories/consultation.repository.router.spec.ts
// Tests de base pour ConsultationRepositoryRouter

import { Test, TestingModule } from '@nestjs/testing';
import { ConsultationRepositoryRouter } from './consultation.repository.router';
import { DatabaseRoutingService } from '../services/database-routing.service';
import { Consultation } from '../../consultation/consultation.entity';
import { ConsultationOffline } from '../entities/consultation.sqlite';

describe('ConsultationRepositoryRouter', () => {
  let service: ConsultationRepositoryRouter;
  let databaseRouting: DatabaseRoutingService;
  let mockLocalRepo: any;

  beforeEach(async () => {
    mockLocalRepo = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([]),
      })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsultationRepositoryRouter,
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

    service = module.get<ConsultationRepositoryRouter>(ConsultationRepositoryRouter);
    databaseRouting = module.get<DatabaseRoutingService>(DatabaseRoutingService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findById', () => {
    it('should find consultation by id in offline mode', async () => {
      const mockConsultation = { id: '1', userId: 1, patientId: 'patient-1' };
      mockLocalRepo.findOne.mockResolvedValue(mockConsultation);

      const result = await service.findById('1', 1);
      expect(result).toEqual(mockConsultation);
      expect(mockLocalRepo.findOne).toHaveBeenCalledWith({
        where: { id: '1', userId: 1 },
      });
    });
  });

  describe('save', () => {
    it('should save consultation in offline mode', async () => {
      const mockConsultationData = { 
        userId: 1, 
        patientId: 'patient-1', 
        createdByStaffId: 1,
        dateConsultation: new Date(),
      };
      const mockSaved = { id: 'uuid-123', ...mockConsultationData, syncStatus: 'pending' };
      mockLocalRepo.create.mockReturnValue(mockSaved);
      mockLocalRepo.save.mockResolvedValue(mockSaved);

      const result = await service.save(mockConsultationData, 1);
      expect(result).toBeDefined();
      expect((result as ConsultationOffline).syncStatus).toBe('pending');
      expect(mockLocalRepo.create).toHaveBeenCalled();
      expect(mockLocalRepo.save).toHaveBeenCalled();
    });
  });
});

