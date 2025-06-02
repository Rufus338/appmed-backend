import { Test, TestingModule } from '@nestjs/testing';
import { IAService } from './ia.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { Repository } from 'typeorm';

describe('IAService', () => {
  let service: IAService;
  let consultationRepo: Repository<Consultation>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        IAService,
        {
          provide: getRepositoryToken(Consultation),
          useValue: {
            findOne: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<IAService>(IAService);
    consultationRepo = module.get<Repository<Consultation>>(
      getRepositoryToken(Consultation),
    );
  });

  it('doit lever NotFoundException si consultation non trouvée pour analyse IA', async () => {
    consultationRepo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.analyseConsultationComplete(1, 2)).rejects.toThrow();
  });
});
