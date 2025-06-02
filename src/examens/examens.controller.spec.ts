import { Test, TestingModule } from '@nestjs/testing';
import { ExamensController } from './examens.controller';
import { ExamenService } from './examens.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Examen, ExamenType } from './examens.entity';
import { NotFoundException, BadRequestException } from '@nestjs/common';

// Mock services
const mockExamenService = () => ({
  create: jest.fn(),
  validerExamen: jest.fn(),
});

describe('ExamensController', () => {
  let controller: ExamensController;
  let service: ExamenService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ExamensController],
      providers: [
        {
          provide: ExamenService,
          useFactory: mockExamenService,
        },
        {
          provide: getRepositoryToken(Examen),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<ExamensController>(ExamensController);
    service = module.get<ExamenService>(ExamenService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should create an examen', async () => {
    const createDto = { consultationId: 1, type: ExamenType.LABO, nature: 'Blood Test', elementRecherche: 'CRP' };
    const result = {
      id: 1,
      consultationId: 1,
      type: ExamenType.LABO,
      nature: 'Blood Test',
      elementRecherche: 'CRP',
      isValidated: false,
      createdAt: new Date(),
      updatedAt: new Date(),
      userId: 1,
    };
    jest.spyOn(service, 'create').mockResolvedValue(result);

    expect(await controller.createExamen(createDto, 1)).toEqual(result);
  });

  it('should throw BadRequestException if create fails', async () => {
    const createDto = { consultationId: 1, type: ExamenType.LABO, nature: 'Blood Test', elementRecherche: 'CRP' };
    jest.spyOn(service, 'create').mockRejectedValue(new BadRequestException());

    await expect(controller.createExamen(createDto, 1)).rejects.toThrow(BadRequestException);
  });

  it('should validate an examen', async () => {
    const validateDto = { diagnosticsConfirmes: ['Diag'], priseEnChargeManuelle: 'Repos' };
    const result = { message: 'Examen validé avec succès' };
    jest.spyOn(service, 'validerExamen').mockResolvedValue(result);

    expect(await controller.validerExamen(1, validateDto, 1)).toEqual(result);
  });

  it('should throw NotFoundException if examen not found for validation', async () => {
    const validateDto = { diagnosticsConfirmes: ['Diag'], priseEnChargeManuelle: 'Repos' };
    jest.spyOn(service, 'validerExamen').mockRejectedValue(new NotFoundException());

    await expect(controller.validerExamen(1, validateDto, 1)).rejects.toThrow(NotFoundException);
  });
}); 