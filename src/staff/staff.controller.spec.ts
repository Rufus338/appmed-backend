import { Test, TestingModule } from '@nestjs/testing';
import { StaffController } from './staff.controller';
import { StaffService } from './staff.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Staff } from './staff.entity';
import { UserRole } from '../user/user.entity';
import { StaffRole } from './staff.entity';

// Mock services
const mockStaffService = () => ({
  findAllByUser: jest.fn(),
  create: jest.fn(),
});

describe('StaffController', () => {
  let controller: StaffController;
  let service: StaffService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [StaffController],
      providers: [
        {
          provide: StaffService,
          useFactory: mockStaffService,
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<StaffController>(StaffController);
    service = module.get<StaffService>(StaffService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should find all staff members for a user', async () => {
    const staffList = [{
      id: 1,
      nom: 'John Doe',
      email: 'johndoe@example.com',
      role: StaffRole.MEDECIN,
      createdAt: new Date(),
      updatedAt: new Date(),
    }];
    jest.spyOn(service, 'findAllByUser').mockResolvedValue({
      message: 'Liste des membres du staff',
      data: staffList,
    });

    const user = {
      id: 1,
      username: 'admin',
      email: 'admin@example.com',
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
    };

    const result = await controller.findAll(user);
    expect(result.data).toEqual(staffList);
  });

  it('should throw an error if no staff members found', async () => {
    const user = {
      id: 1,
      username: 'admin',
      email: 'admin@example.com',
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
    };
    jest.spyOn(service, 'findAllByUser').mockRejectedValue(new Error('No staff members found'));

    await expect(controller.findAll(user)).rejects.toThrow('No staff members found');
  });
}); 