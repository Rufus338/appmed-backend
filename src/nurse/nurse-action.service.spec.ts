import { Test, TestingModule } from '@nestjs/testing';
import { NurseActionService } from './nurse-action.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NurseAction } from './nurse-action.entity';
import { Patient } from '../patient/patient.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';

const nurseActionRepoMock = { create: jest.fn(), save: jest.fn(), findOne: jest.fn(), findBy: jest.fn(), createQueryBuilder: jest.fn() };
const patientRepoMock = { findOne: jest.fn(), findBy: jest.fn() };

describe('NurseActionService', () => {
  let service: NurseActionService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NurseActionService,
        { provide: getRepositoryToken(NurseAction), useValue: nurseActionRepoMock },
        { provide: getRepositoryToken(Patient), useValue: patientRepoMock },
      ],
    }).compile();
    service = module.get<NurseActionService>(NurseActionService);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('devrait créer une action infirmière', async () => {
    patientRepoMock.findOne.mockResolvedValue({ id: 1 });
    nurseActionRepoMock.create.mockReturnValue({ id: 10 });
    nurseActionRepoMock.save.mockResolvedValue({ id: 10 });
    const dto = { patientId: 1, dateTime: new Date().toISOString(), typeAction: 'PRISE_TENSION' };
    const membership = { id: '550e8400-e29b-41d4-a716-446655440000', roles: [{ role: StaffRole.INFIRMIER_SIMPLE }] };
    const result = await service.createAction(dto as any, membership as any);
    expect(result).toHaveProperty('id', 10);
  });

  it('devrait lever une erreur si le patient est introuvable', async () => {
    patientRepoMock.findOne.mockResolvedValue(undefined);
    const membership = { id: '550e8400-e29b-41d4-a716-446655440000', roles: [{ role: StaffRole.INFIRMIER_SIMPLE }] };
    await expect(service.createAction({ patientId: 99, dateTime: new Date().toISOString(), typeAction: 'PRISE_TENSION' } as any, membership as any)).rejects.toThrow();
  });

  it('devrait lever une erreur si le rôle est insuffisant', async () => {
    patientRepoMock.findOne.mockResolvedValue({ id: 1 });
    const membership = { id: '550e8400-e29b-41d4-a716-446655440000', roles: [{ role: StaffRole.PHARMACIEN }] };
    await expect(service.createAction({ patientId: 1, dateTime: new Date().toISOString(), typeAction: 'PRISE_TENSION' } as any, membership as any)).rejects.toThrow();
  });

  it('devrait trouver une action par id', async () => {
    nurseActionRepoMock.findOne.mockResolvedValue({ id: 5 });
    const membership = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      roles: [{ role: StaffRole.INFIRMIER_SIMPLE }],
    };
    const result = await service.findOne(5, membership as any);
    expect(result).toHaveProperty('id', 5);
  });

  it('devrait lever une erreur si action non trouvée', async () => {
    nurseActionRepoMock.findOne.mockResolvedValue(undefined);
    const membership = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      roles: [{ role: StaffRole.INFIRMIER_SIMPLE }],
    };
    await expect(service.findOne(999, membership as any)).rejects.toThrow();
  });
}); 