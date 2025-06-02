import { Test, TestingModule } from '@nestjs/testing';
import { OrdonnanceController } from './ordonnance.controller';
import { OrdonnanceService } from './ordonnance.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Ordonnance } from './ordonnance.entity';

// Mock services
const mockOrdonnanceService = () => ({
  getOrdonnancesByConsultationId: jest.fn(),
  create: jest.fn(),
});

describe('OrdonnanceController', () => {
  let controller: OrdonnanceController;
  let service: OrdonnanceService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [OrdonnanceController],
      providers: [
        {
          provide: OrdonnanceService,
          useFactory: mockOrdonnanceService,
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<OrdonnanceController>(OrdonnanceController);
    service = module.get<OrdonnanceService>(OrdonnanceService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should find ordonnances by consultation id', async () => {
    const ordonnance = {
      id: 1,
      consultationId: 1,
      medicaments: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    jest.spyOn(service, 'getOrdonnancesByConsultationId').mockResolvedValue({
      message: 'Ordonnances liées à la consultation',
      data: [ordonnance],
    });

    const result = await controller.getByConsultation(1, 1);
    expect(result.data).toContainEqual(ordonnance);
  });

  it('should throw an error if ordonnances not found', async () => {
    jest.spyOn(service, 'getOrdonnancesByConsultationId').mockRejectedValue(new Error('Ordonnances not found'));

    await expect(controller.getByConsultation(1, 1)).rejects.toThrow('Ordonnances not found');
  });
}); 