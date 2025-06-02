// ordonnance.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { OrdonnanceService } from './ordonnance.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';

const mockOrdonnanceRepo = {
  find: jest.fn().mockResolvedValue([]),
  findOne: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
};

describe('OrdonnanceService', () => {
  let service: OrdonnanceService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdonnanceService,
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: mockOrdonnanceRepo,
        },
      ],
    }).compile();

    service = module.get<OrdonnanceService>(OrdonnanceService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
