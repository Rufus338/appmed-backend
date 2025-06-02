import { Test, TestingModule } from '@nestjs/testing';
import { PatientController } from './patient.controller';
import { PatientService } from './patient.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Patient } from './patient.entity';
import { StaffRole } from '../staff/staff.entity';
import { UserRole } from '../user/user.entity';

// Mock services
const mockPatientService = () => ({
  findOne: jest.fn(),
  create: jest.fn(),
});

describe('PatientController', () => {
  let controller: PatientController;
  let service: PatientService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PatientController],
      providers: [
        {
          provide: PatientService,
          useFactory: mockPatientService,
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<PatientController>(PatientController);
    service = module.get<PatientService>(PatientService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should find a patient by id', async () => {
    const patient = {
      message: 'Patient details',
      data: {
        id: 1,
        firstName: 'John',
        lastName: 'Doe',
        dateOfBirth: '1990-01-01',
        isArchived: false,
        userId: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    };
    const mockStaff = {
      id: 1,
      nom: 'Dr. Smith',
      email: 'drsmith@example.com',
      password: 'hashedpassword',
      role: StaffRole.MEDECIN,
      createdAt: new Date(),
      updatedAt: new Date(),
      user: {
        id: 1,
        username: 'drsmith',
        email: 'drsmith@example.com',
        country: 'Country',
        city: 'City',
        hashedPassword: 'hashedpassword',
        role: UserRole.ADMIN,
        emailVerified: true,
        phoneVerified: false,
        revokedRefreshTokenJtis: [],
        isTwoFactorEnabled: false,
        passwordHistory: [],
        patients: [],
        consultations: [],
        dossiers: [],
        actesChirurgicaux: [],
        staff: [],
        emailTokens: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isActive: true,
        isDeleted: false,
      },
    };
    jest.spyOn(service, 'findOne').mockResolvedValue(patient);

    expect(await controller.findOne(1, mockStaff)).toEqual(patient);
  });

  it('should throw an error if patient not found', async () => {
    const mockStaff = {
      id: 1,
      nom: 'Dr. Smith',
      email: 'drsmith@example.com',
      password: 'hashedpassword',
      role: StaffRole.MEDECIN,
      createdAt: new Date(),
      updatedAt: new Date(),
      user: {
        id: 1,
        username: 'drsmith',
        email: 'drsmith@example.com',
        country: 'Country',
        city: 'City',
        hashedPassword: 'hashedpassword',
        role: UserRole.ADMIN,
        emailVerified: true,
        phoneVerified: false,
        revokedRefreshTokenJtis: [],
        isTwoFactorEnabled: false,
        passwordHistory: [],
        patients: [],
        consultations: [],
        dossiers: [],
        actesChirurgicaux: [],
        staff: [],
        emailTokens: [],
        createdAt: new Date(),
        updatedAt: new Date(),
        isActive: true,
        isDeleted: false,
      },
    };
    jest.spyOn(service, 'findOne').mockRejectedValue(new Error('Patient not found'));

    await expect(controller.findOne(1, mockStaff)).rejects.toThrow('Patient not found');
  });
}); 