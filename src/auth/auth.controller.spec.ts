import { Test, TestingModule } from '@nestjs/testing';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User } from '../user/user.entity';

// Mock services
const mockAuthService = () => ({
  login: jest.fn(),
  register: jest.fn(),
});

const mockJwtService = () => ({
  sign: jest.fn(),
});

describe('AuthController', () => {
  let controller: AuthController;
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useFactory: mockAuthService,
        },
        {
          provide: JwtService,
          useFactory: mockJwtService,
        },
        {
          provide: getRepositoryToken(User),
          useValue: {},
        },
      ],
    }).compile();

    controller = module.get<AuthController>(AuthController);
    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should login a user', async () => {
    const loginDto = { email: 'test@example.com', password: 'password' };
    const result = { accessToken: 'token', refreshToken: 'refreshToken' }; // Correction ici
    jest.spyOn(service, 'login').mockResolvedValue(result);

    expect(await controller.login(loginDto)).toEqual(result);
  });

  it('should throw an error if login fails', async () => {
    const loginDto = { email: 'test@example.com', password: 'wrongpassword' };
    jest.spyOn(service, 'login').mockRejectedValue(new Error('Invalid credentials'));

    await expect(controller.login(loginDto)).rejects.toThrow('Invalid credentials');
  });
});