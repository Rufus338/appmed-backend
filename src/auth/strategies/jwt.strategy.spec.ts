import { Test, TestingModule } from '@nestjs/testing';
import { JwtStrategy } from './jwt.strategy';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../../user/user.service';
import { UnauthorizedException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HashService } from '../../security/hash.service';
import { AppLogger } from '../../common/logger/logger.service';
import { User } from '../../user/user.entity';
import { PasswordHistory } from '../../user/password-history.entity';
import { JwtModule } from '@nestjs/jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import { JwtService } from '@nestjs/jwt';

jest.mock('../../security/hash.service');
jest.mock('@nestjs/config');
jest.mock('../../common/logger/logger.service');
jest.mock('@nestjs/jwt');
jest.mock('@nestjs/passport');

const mockUserRepository = () => ({
  findOne: jest.fn(),
});

const mockPasswordHistoryRepository = () => ({
  find: jest.fn(),
});

describe('JwtStrategy', () => {
  let strategy: JwtStrategy;
  let userService: UserService;
  let userRepo: jest.Mocked<Repository<User>>;
  let historyRepo: jest.Mocked<Repository<PasswordHistory>>;
  let hashService: jest.Mocked<HashService>;
  let configService: jest.Mocked<ConfigService>;
  let logger: jest.Mocked<AppLogger>;

  beforeEach(async () => {
    userRepo = mockUserRepository() as any;
    historyRepo = mockPasswordHistoryRepository() as any;
    configService = { get: jest.fn().mockReturnValue('test-secret') } as any;
    hashService = new HashService(configService) as jest.Mocked<HashService>;
    logger = new AppLogger() as jest.Mocked<AppLogger>;

    const mockUserService = {
      findUserById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        {
          provide: ConfigService,
          useValue: configService,
        },
        {
          provide: UserService,
          useValue: mockUserService,
        },
      ],
    }).compile();

    strategy = module.get<JwtStrategy>(JwtStrategy);
    userService = module.get<UserService>(UserService);
  });

  it('should be defined', () => {
    expect(strategy).toBeDefined();
  });

  it('should validate a user successfully', async () => {
    const mockUser = {
      id: 1,
      role: 'USER',
      isActive: true,
      isDeleted: false,
    };

    userService.findUserById = jest.fn().mockResolvedValue(mockUser);

    const result = await strategy.validate({ sub: 1, jti: 'test-jti' });

    expect(result).toEqual({
      userId: 1,
      role: 'USER',
      jti: 'test-jti',
    });
  });

  it('should throw UnauthorizedException for inactive user', async () => {
    const mockUser = {
      id: 1,
      role: 'USER',
      isActive: false,
      isDeleted: false,
    };

    userService.findUserById = jest.fn().mockResolvedValue(mockUser);

    await expect(strategy.validate({ sub: 1 })).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException for deleted user', async () => {
    const mockUser = {
      id: 1,
      role: 'USER',
      isActive: true,
      isDeleted: true,
    };

    userService.findUserById = jest.fn().mockResolvedValue(mockUser);

    await expect(strategy.validate({ sub: 1 })).rejects.toThrow(UnauthorizedException);
  });

  it('should throw UnauthorizedException for non-existent user', async () => {
    userService.findUserById = jest.fn().mockResolvedValue(null);

    await expect(strategy.validate({ sub: 1 })).rejects.toThrow(UnauthorizedException);
  });
}); 