import { Test, TestingModule } from '@nestjs/testing';
import { ConsultationController } from './consultation.controller';
import { ConsultationService } from './consultation.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Consultation } from './consultation.entity';
import { Gender } from '../patient/patient.entity';
import { UserRole } from '../user/user.entity';
import { ExamenType } from '../examens/examens.entity';

// Mock services
const mockConsultationService = () => ({
  findOne: jest.fn(),
  create: jest.fn(),
  getExamensByConsultationId: jest.fn(),
});

describe('ConsultationController', () => {
  let controller: ConsultationController;
  let service: ConsultationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ConsultationController],
      providers: [
        {
          provide: ConsultationService,
          useFactory: mockConsultationService,
        },
        {
          provide: getRepositoryToken(Consultation),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<ConsultationController>(ConsultationController);
    service = module.get<ConsultationService>(ConsultationService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should get examens by consultation id', async () => {
    const result = {
      message: 'Success',
      data: [{
        id: 1,
        type: ExamenType.LABO,
        consultation: {
          id: 1,
          patient: {
            id: 1,
            firstName: 'John',
            lastName: 'Doe',
            dateOfBirth: new Date('1990-01-01'),
            gender: Gender.MALE,
            phone: '1234567890',
            address: '123 Main St',
            profession: 'Engineer',
            antecedentsMedicaux: '',
            antecedentsChirurgicaux: '',
            antecedentsFamiliaux: '',
            allergies: '',
            isArchived: false,
            user: {
              id: 1,
              username: 'johndoe',
              email: 'johndoe@example.com',
              country: 'Country',
              city: 'City',
              hashedPassword: 'hashedpassword',
              role: UserRole.USER,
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
            consultations: [],
            dossiers: [],
            actesChirurgicaux: [],
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          user: {
            id: 2,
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
          departement: 'Cardiology',
          nomMedecin: 'Dr. Smith',
          isValidated: false,
          ordonnances: [],
          examens: [],
          actesChirurgicaux: [],
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        nature: 'Routine',
        elementRecherche: 'Blood Sugar',
        isValidated: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }],
    };
    jest.spyOn(service, 'getExamensByConsultationId').mockResolvedValue(result);

    expect(await controller.getExamensByConsultation(1, 1)).toEqual(result);
  });

  it('should throw an error if examens not found', async () => {
    jest.spyOn(service, 'getExamensByConsultationId').mockRejectedValue(new Error('Examens not found'));

    await expect(controller.getExamensByConsultation(1, 1)).rejects.toThrow('Examens not found');
  });
}); 