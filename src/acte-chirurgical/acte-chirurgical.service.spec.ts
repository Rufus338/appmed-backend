import { Test, TestingModule } from '@nestjs/testing';
import { ActeChirurgicalService } from './acte-chirurgical.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ActeChirurgical } from './acte-chirurgical.entity';
import { Repository } from 'typeorm';
// Ajoute l'import du type User si besoin
import { User } from '../user/user.entity';

describe('ActeChirurgicalService', () => {
  let service: ActeChirurgicalService;
  let repo: Repository<ActeChirurgical>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActeChirurgicalService,
        {
          provide: getRepositoryToken(ActeChirurgical),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<ActeChirurgicalService>(ActeChirurgicalService);
    repo = module.get<Repository<ActeChirurgical>>(
      getRepositoryToken(ActeChirurgical),
    );
  });

  it('doit créer un acte chirurgical', async () => {
    const createDto = {
      dateOperation: new Date().toISOString(),
      indication: 'Appendicite aiguë',
      diagnosticPreOp: 'Appendicite',
      typeIntervention: 'Chirurgie générale',
      deroulement: 'Déroulement normal',
      constats: 'Constats per-opératoires',
      actesPoses: 'Appendicectomie réalisée',
      surveillancePostOp: 'Surveillance standard',
      chirurgienPrincipal: 'Dr X',
      assistants: ['Dr Y', 'Dr Z'],
      anesthesiste: 'Dr A',
      patientId: 1,
      consultationId: 2,
    };
    repo.create = jest.fn().mockReturnValue(createDto);
    repo.save = jest.fn().mockResolvedValue({ id: 1, ...createDto });
    const fakeUser: User = { id: 2 } as User;
    const result = await service.create(createDto, fakeUser);
    expect(repo.create).toHaveBeenCalledWith(createDto);
    expect(repo.save).toHaveBeenCalled();
    expect(result).toHaveProperty('id', 1);
  });
});
