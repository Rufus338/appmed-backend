import { Test, TestingModule } from '@nestjs/testing';
import { UserController } from './user.controller';
import { UserService } from './user.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from './user.entity';
import { UserRole } from './user.entity';

// Mock services
const mockUserService = () => ({
  getById: jest.fn(),
  create: jest.fn(),
});

describe('UserController', () => {
  let controller: UserController;
  let service: UserService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UserController],
      providers: [
        {
          provide: UserService,
          useFactory: mockUserService,
        },
        {
          provide: getRepositoryToken(User),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<UserController>(UserController);
    service = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should get user profile', async () => {
    const user = {
      id: 1,
      username: 'testuser',
      email: 'test@example.com',
      country: 'Testland',
      city: 'Testville',
      role: UserRole.USER,
      emailVerified: true,
    };
    jest.spyOn(service, 'getById').mockResolvedValue(user);

    const result = await controller.profile({ userId: 1 });
    expect(result).toEqual(user);
  });

  it('should throw an error if user profile not found', async () => {
    jest.spyOn(service, 'getById').mockRejectedValue(new Error('User not found'));

    await expect(controller.profile({ userId: 1 })).rejects.toThrow('User not found');
  });
}); 