import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from './user.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from './user.entity';
import { Repository } from 'typeorm';
import { UserRole } from './user.entity';

// Mock repository
const mockUserRepository = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
});

describe('UserService', () => {
  let service: UserService;
  let repository: Repository<User>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useFactory: mockUserRepository,
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    repository = module.get<Repository<User>>(getRepositoryToken(User));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should find a user by id', async () => {
    const user = {
      id: 1,
      username: 'testuser',
      email: 'test@example.com',
      country: 'Testland',
      city: 'Testville',
      hashedPassword: 'hashedpassword',
      role: UserRole.USER,
      emailVerified: true,
      revokedRefreshTokenJtis: [],
      passwordHistory: [],
      patients: [],
      actesChirurgicaux: [],
      staff: [],
      emailTokens: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      isTwoFactorEnabled: false,
      isActive: true,
      isDeleted: false,
    };
    jest.spyOn(repository, 'findOne').mockResolvedValue(user);
    expect(await service.findUserById(1)).toEqual(user);
  });

  it('should throw an error if user not found', async () => {
    jest.spyOn(repository, 'findOne').mockResolvedValue(null);
    await expect(service.findUserById(1)).rejects.toThrow('Utilisateur introuvable');
  });

  // MODIF: Added basic test cases for UserService
}); 