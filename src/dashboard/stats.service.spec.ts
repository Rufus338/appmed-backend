import { Test, TestingModule } from '@nestjs/testing';
import { StatsService } from './stats.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';

describe('StatsService', () => {
  let service: StatsService;
  let consultationRepo: any;
  let patientRepo: any;
  let examenRepo: any;
  let ordonnanceRepo: any;

  beforeEach(async () => {
    // Créer des mocks plus simples avec les méthodes nécessaires
    consultationRepo = {
      createQueryBuilder: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '0' }),
    };

    patientRepo = {
      createQueryBuilder: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '0' }),
    };

    examenRepo = {
      createQueryBuilder: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '0' }),
    };

    ordonnanceRepo = {
      createQueryBuilder: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '0' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatsService,
        {
          provide: getRepositoryToken(Consultation),
          useValue: consultationRepo,
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: patientRepo,
        },
        {
          provide: getRepositoryToken(Examen),
          useValue: examenRepo,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: ordonnanceRepo,
        },
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn().mockResolvedValue(null),
            set: jest.fn().mockResolvedValue(undefined),
            del: jest.fn().mockResolvedValue(undefined),
            reset: jest.fn().mockResolvedValue(undefined),
          },
        },
      ],
    }).compile();

    service = module.get(StatsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('getConsultationStats retourne le bon count', async () => {
    const mockResult = { count: 5 };
    const mockQueryBuilder = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '5' }),
    };
    jest
      .spyOn(consultationRepo, 'createQueryBuilder')
      .mockReturnValue(mockQueryBuilder as any);

    const result = await service.getConsultationStats(1);
    expect(result).toEqual(mockResult);
    expect(consultationRepo.createQueryBuilder).toHaveBeenCalled();
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('c.userId = :userId', {
      userId: 1,
    });
  });

  it('getPatientStats retourne le bon count', async () => {
    const mockResult = { count: 3 };
    const mockQueryBuilder = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '3' }),
    };
    jest
      .spyOn(patientRepo, 'createQueryBuilder')
      .mockReturnValue(mockQueryBuilder as any);

    const result = await service.getPatientStats(1);
    expect(result).toEqual(mockResult);
    expect(patientRepo.createQueryBuilder).toHaveBeenCalled();
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('p.userId = :userId', {
      userId: 1,
    });
  });

  it('getExamStats retourne le bon count', async () => {
    const mockResult = { count: 7 };
    const mockQueryBuilder = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '7' }),
    };
    jest
      .spyOn(examenRepo, 'createQueryBuilder')
      .mockReturnValue(mockQueryBuilder as any);

    const result = await service.getExamStats(1);
    expect(result).toEqual(mockResult);
    expect(examenRepo.createQueryBuilder).toHaveBeenCalled();
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('e.userId = :userId', {
      userId: 1,
    });
  });

  it('getOrdonnanceStats retourne le bon count', async () => {
    const mockResult = { count: 4 };
    const mockQueryBuilder = {
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue({ count: '4' }),
    };
    jest
      .spyOn(ordonnanceRepo, 'createQueryBuilder')
      .mockReturnValue(mockQueryBuilder as any);

    const result = await service.getOrdonnanceStats(1);
    expect(result).toEqual(mockResult);
    expect(ordonnanceRepo.createQueryBuilder).toHaveBeenCalled();
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('o.userId = :userId', {
      userId: 1,
    });
  });
});
