import { Test, TestingModule } from '@nestjs/testing';
import { ConsultationService } from './consultation.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Consultation } from './consultation.entity';
import { Repository } from 'typeorm';
import { ConsultationPolicy } from '../common/policies/consultation.policy';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { Departement } from './dto/create-consultation.dto';
import { DossierMedicalService } from '../dossier-medical/dossier-medical.service';
import { Patient } from '../patient/patient.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

describe('ConsultationService', () => {
  let service: ConsultationService;
  let consultationRepo: Repository<Consultation>;
  let patientRepo: Repository<Patient>;
  let examenRepo: Repository<Examen>;
  let ordonnanceRepo: Repository<Ordonnance>;
  let policy: ConsultationPolicy;
  let dossierMedicalService: DossierMedicalService;

  beforeEach(async () => {
    const mockDossierMedicalService = { create: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ConsultationService,
        {
          provide: getRepositoryToken(Consultation),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            remove: jest.fn(),
            create: jest.fn(),
            createQueryBuilder: jest.fn(() => ({
              leftJoinAndSelect: jest.fn().mockReturnThis(),
              where: jest.fn().mockReturnThis(),
              andWhere: jest.fn().mockReturnThis(),
              orderBy: jest.fn().mockReturnThis(),
              skip: jest.fn().mockReturnThis(),
              take: jest.fn().mockReturnThis(),
              getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
            })),
          },
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: {
            findOne: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Examen),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Ordonnance),
          useValue: {
            find: jest.fn(),
          },
        },
        {
          provide: ConsultationPolicy,
          useValue: { ensureUserCanAccess: jest.fn() },
        },
        {
          provide: DossierMedicalService,
          useValue: mockDossierMedicalService,
        },
      ],
    }).compile();

    service = module.get<ConsultationService>(ConsultationService);
    consultationRepo = module.get<Repository<Consultation>>(getRepositoryToken(Consultation));
    patientRepo = module.get<Repository<Patient>>(getRepositoryToken(Patient));
    examenRepo = module.get<Repository<Examen>>(getRepositoryToken(Examen));
    ordonnanceRepo = module.get<Repository<Ordonnance>>(getRepositoryToken(Ordonnance));
    policy = module.get<ConsultationPolicy>(ConsultationPolicy);
    dossierMedicalService = module.get<DossierMedicalService>(DossierMedicalService);
  });

  it('doit lever ForbiddenException si accès interdit', async () => {
    policy.ensureUserCanAccess = jest.fn().mockImplementation(() => {
      throw new ForbiddenException();
    });
    await expect(service.delete(1, 2)).rejects.toThrow(ForbiddenException);
  });

  it('doit lever NotFoundException si consultation non trouvée', async () => {
    policy.ensureUserCanAccess = jest.fn();
    consultationRepo.findOne = jest.fn().mockResolvedValue(null);
    await expect(service.delete(1, 2)).rejects.toThrow(NotFoundException);
  });

  it('doit supprimer une consultation et logger', async () => {
    policy.ensureUserCanAccess = jest.fn();
    consultationRepo.findOne = jest.fn().mockResolvedValue({ id: 1 });
    consultationRepo.remove = jest.fn();
    const result = await service.delete(1, 2);
    expect(result).toEqual({ message: 'Consultation supprimée avec succès' });
  });

  it('doit mapper les consultations vers le DTO dans findAll', async () => {
    const consultations = [
      {
        id: 1,
        patient: {},
        user: {},
        departement: Departement.MEDECINE_INTERNE,
        nomMedecin: 'Dr X',
        isValidated: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    consultationRepo.find = jest.fn().mockResolvedValue(consultations);
    const result = await service.findAll();
    expect(result[0]).toHaveProperty('id', 1);
    expect(result[0]).toHaveProperty('departement', Departement.MEDECINE_INTERNE);
  });

  it('doit créer une consultation et retourner le DTO', async () => {
    const createDto = {
      patientId: 1,
      departement: Departement.MEDECINE_INTERNE,
      nomMedecin: 'Dr X',
    };
    const mockPatient = { 
      id: 1,
      user: { id: 2 }
    };
    
    patientRepo.findOne = jest.fn().mockResolvedValue(mockPatient);
    consultationRepo.create = jest.fn().mockReturnValue({ 
      ...createDto, 
      patient: mockPatient,
      user: { id: 2 } 
    });
    consultationRepo.save = jest.fn().mockResolvedValue({ 
      id: 1,
      ...createDto,
      patient: mockPatient,
      user: { id: 2 }
    });
    consultationRepo.find = jest.fn().mockResolvedValue([]);

    const result = await service.createWithHistory(createDto, 2);
    expect(result.consultation).toHaveProperty('id', 1);
  });

  it('doit valider une consultation', async () => {
    const mockConsultation = {
      id: 1,
      user: { id: 2 },
      patient: { id: 1, user: { id: 2 } },
      isValidated: false,
      ordonnances: [],
      examens: [],
    };

    consultationRepo.findOne = jest.fn().mockResolvedValue(mockConsultation);
    consultationRepo.save = jest.fn().mockResolvedValue({ ...mockConsultation, isValidated: true });

    const dto = { 
      diagnosticsConfirmes: ['Diag'],
      priseEnCharge: 'Repos',
      resume: 'Résumé de la consultation',
      signesPositifs: ['Signe 1', 'Signe 2']
    };

    const result = await service.validerConsultation(1, 2, dto);
    expect(result.message).toMatch(/Consultation validée/);
    expect(dossierMedicalService.create).toHaveBeenCalled();
  });

  it('doit retourner un message si la consultation est déjà validée', async () => {
    const mockConsultation = {
      id: 1,
      user: { id: 2 },
      patient: { id: 1, user: { id: 2 } },
      isValidated: true,
      ordonnances: [],
      examens: [],
    };

    consultationRepo.findOne = jest.fn().mockResolvedValue(mockConsultation);
    
    const dto = { 
      diagnosticsConfirmes: ['Diag'],
      priseEnCharge: 'Repos',
      resume: 'Résumé de la consultation',
      signesPositifs: ['Signe 1', 'Signe 2']
    };

    const result = await service.validerConsultation(1, 2, dto);
    expect(result.message).toMatch(/Déjà validée/);
  });

  it('doit récupérer les examens d\'une consultation', async () => {
    const mockExamens = [
      { id: 1, type: 'LABO', nature: 'Hématologie' },
      { id: 2, type: 'RADIO', nature: 'Radiographie thorax' }
    ];

    policy.ensureUserCanAccess = jest.fn();
    examenRepo.find = jest.fn().mockResolvedValue(mockExamens);

    const result = await service.getExamensByConsultationId(1, 2);
    expect(result.data).toEqual(mockExamens);
    expect(result.message).toMatch(/Examens liés/);
  });

  it('doit récupérer les ordonnances d\'une consultation', async () => {
    const mockOrdonnances = [
      { id: 1, medicaments: [{ nom: 'Med1', dosage: '500mg' }] },
      { id: 2, medicaments: [{ nom: 'Med2', dosage: '1g' }] }
    ];

    policy.ensureUserCanAccess = jest.fn();
    ordonnanceRepo.find = jest.fn().mockResolvedValue(mockOrdonnances);

    const result = await service.getOrdonnancesByConsultationId(1, 2);
    expect(result.data).toEqual(mockOrdonnances);
    expect(result.message).toMatch(/Ordonnances liées/);
  });
});
