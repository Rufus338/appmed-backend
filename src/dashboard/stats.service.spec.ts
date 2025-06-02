import { Test, TestingModule } from '@nestjs/testing';
import { StatsService } from './stats.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

// Création de mocks pour chaque repository avec createQueryBuilder
const mockQueryBuilder = {
  select: jest.fn().mockReturnThis(),
  addSelect: jest.fn().mockReturnThis(),
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getRawMany: jest.fn().mockResolvedValue([]),
  getRawOne: jest.fn().mockResolvedValue({}),
  getCount: jest.fn().mockResolvedValue(42),
};

const mockConsultationRepo = {
  createQueryBuilder: jest.fn().mockReturnValue({
    ...mockQueryBuilder,
    getCount: jest.fn().mockResolvedValue(42),
  }),
};
const mockPatientRepo = {
  createQueryBuilder: jest.fn().mockReturnValue({
    ...mockQueryBuilder,
    getCount: jest.fn().mockResolvedValue(42),
  }),
};
const mockExamenRepo = {
  createQueryBuilder: jest.fn().mockReturnValue({
    ...mockQueryBuilder,
    getCount: jest.fn().mockResolvedValue(42),
  }),
};
const mockOrdonnanceRepo = {
  createQueryBuilder: jest.fn().mockReturnValue({
    ...mockQueryBuilder,
    getCount: jest.fn().mockResolvedValue(42),
  }),
};

describe('StatsService', () => {
  let service: StatsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StatsService,
        {
          provide: getRepositoryToken(Consultation),
          useValue: mockConsultationRepo,
        },
        { provide: getRepositoryToken(Patient), useValue: mockPatientRepo },
        { provide: getRepositoryToken(Examen), useValue: mockExamenRepo },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: mockOrdonnanceRepo,
        },
      ],
    }).compile();

    service = module.get<StatsService>(StatsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('getConsultationStats retourne le bon count', async () => {
    const result = await service.getConsultationStats(
      1,
      '2024-01-01',
      '2024-12-31',
    );
    expect(result).toEqual({ count: 42 });
    expect(mockConsultationRepo.createQueryBuilder).toHaveBeenCalledWith('c');
  });

  it('getPatientStats retourne le bon count', async () => {
    const result = await service.getPatientStats(1, '2024-01-01', '2024-12-31');
    expect(result).toEqual({ count: 42 });
    expect(mockPatientRepo.createQueryBuilder).toHaveBeenCalledWith('p');
  });

  it('getExamStats retourne le bon count', async () => {
    const result = await service.getExamStats(1, '2024-01-01', '2024-12-31');
    expect(result).toEqual({ count: 42 });
    expect(mockExamenRepo.createQueryBuilder).toHaveBeenCalledWith('e');
  });

  it('getOrdonnanceStats retourne le bon count', async () => {
    const result = await service.getOrdonnanceStats(
      1,
      '2024-01-01',
      '2024-12-31',
    );
    expect(result).toEqual({ count: 42 });
    expect(mockOrdonnanceRepo.createQueryBuilder).toHaveBeenCalledWith('o');
  });
});
