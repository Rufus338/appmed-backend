import { Test, TestingModule } from '@nestjs/testing';
import { DossierMedicalController } from './dossier-medical.controller';
import { DossierMedicalService } from './dossier-medical.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DossierMedical } from './dossier-medical.entity';
import { Staff, StaffRole } from '../staff/staff.entity';
import { User } from '../user/user.entity';
import { CreateDossierMedicalDto } from './dto/create-dossier-medical.dto';
import { GetDossiersDto } from './dto/get-dossiers.dto';

// Mock services
const mockDossierMedicalService = () => ({
  create: jest.fn(),
  findByPatient: jest.fn(),
  findAllByUser: jest.fn(),
  exportDossiers: jest.fn(),
  remove: jest.fn(),
});

// Mock Staff object
const mockUserForStaff: Partial<User> = { id: 1, username: 'testuser' }; 
const mockStaff: Staff = {
  id: 10,
  nom: 'Test Staff',
  email: 'staff@test.com',
  password: 'hashedpassword',
  role: StaffRole.MEDECIN,
  user: mockUserForStaff as User,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe('DossierMedicalController', () => {
  let controller: DossierMedicalController;
  let service: DossierMedicalService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [DossierMedicalController],
      providers: [
        {
          provide: DossierMedicalService,
          useFactory: mockDossierMedicalService,
        },
        {
          provide: getRepositoryToken(DossierMedical),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<DossierMedicalController>(DossierMedicalController);
    service = module.get<DossierMedicalService>(DossierMedicalService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should find dossiers medicaux by patient id', async () => {
    const dossierMock = {
      id: 1,
      patientId: 1,
      userId: mockStaff.user.id,
      resume: 'Clinical summary',
    };
    (service.findByPatient as jest.Mock).mockResolvedValue({
      items: [dossierMock],
      meta: { total: 1, page: 1, limit: 10, totalPages: 1 },
    });

    const query: GetDossiersDto = { 
      page: 1, 
      limit: 10, 
      sort: 'ASC',
      search: 'test',
      startDate: '2024-01-01',
      endDate: '2024-12-31'
    };

    const result = await controller.findByPatient(1, query, mockStaff);
    
    expect(service.findByPatient).toHaveBeenCalledWith(
      1,
      mockStaff.user.id,
      query
    );
    expect(result.data[0]).toEqual(expect.objectContaining({ resume: dossierMock.resume })); 
  });

  it('should create a new dossier medical', async () => {
    const createDto: CreateDossierMedicalDto = { 
      patientId: 1, 
      typeSource: 'Consultation', 
      source: 'Dr. Test', 
      resume: 'Test resume' 
    };
    const createdDossierMock = { id: 2, ...createDto, userId: mockStaff.user.id };

    (service.create as jest.Mock).mockResolvedValue(createdDossierMock);

    const result = await controller.create(createDto, mockStaff);

    expect(service.create).toHaveBeenCalledWith(createDto, mockStaff.user.id);
    expect(result).toEqual(expect.objectContaining({ resume: createdDossierMock.resume })); 
  });

  // Ajoutez des tests pour les autres méthodes: findAllByUser, exportDossiers, remove
}); 