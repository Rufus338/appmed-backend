import { Test, TestingModule } from '@nestjs/testing';
import { UserService } from './user.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { User, UserRole, ApprovalStatus } from './user.entity';
import { Repository } from 'typeorm';
import { PasswordHistory } from './password-history.entity';
import { HashService } from '../security/hash.service';
import { ConfigService } from '@nestjs/config';
import { AppLogger } from '../common/logger/logger.service';
import { CreateUserDto } from './dto/create-user.dto';
import { ConflictException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { Identity } from '../auth/entities/identity.entity';
import { Subscription } from '../subscription/subscription.entity';
import * as bcrypt from 'bcrypt';

// Mock bcrypt
jest.mock('bcrypt', () => ({
  compare: jest.fn(),
  hash: jest.fn(),
}));

// Mock repository
const mockUserRepository = () => ({
  findOne: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
});

describe('UserService', () => {
  let service: UserService;
  let repository: Repository<User>;
  let historyRepository: Repository<PasswordHistory>;
  let hashService: HashService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UserService,
        {
          provide: getRepositoryToken(User),
          useFactory: mockUserRepository,
        },
        {
          provide: getRepositoryToken(PasswordHistory),
          useValue: {
            find: jest.fn(),
            save: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Identity),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: HashService,
          useValue: {
            hash: jest.fn(),
            compare: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
        {
          provide: AppLogger,
          useValue: {
            log: jest.fn(),
            error: jest.fn(),
            warn: jest.fn(),
            debug: jest.fn(),
          },
        },
        {
          provide: AuditService,
          useValue: {
            logAsync: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Subscription),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<UserService>(UserService);
    repository = module.get<Repository<User>>(getRepositoryToken(User));
    historyRepository = module.get<Repository<PasswordHistory>>(
      getRepositoryToken(PasswordHistory),
    );
    hashService = module.get<HashService>(HashService);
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
      legalName: 'Test Hospital',
      registrationNumber: 'REG-12345',
      structureType: 'HOSPITAL' as any,
      legalForm: 'SARL' as any,
      address: '123 Test Street',
      phone: '+1234567890',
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
      publicId: 'pub-user-001',
      defaultCurrency: 'USD',
      generatePublicId: jest.fn(),
    } as any;
    jest.spyOn(repository, 'findOne').mockResolvedValue(user);
    expect(await service.findUserById(1)).toEqual(user);
  });

  it('should throw an error if user not found', async () => {
    jest.spyOn(repository, 'findOne').mockResolvedValue(null);
    await expect(service.findUserById(1)).rejects.toThrow(
      'Utilisateur introuvable',
    );
  });

  it('should find a user by email even if the account is not active yet', async () => {
    const structure = {
      id: 2,
      email: 'structure@mediqora.org',
      isActive: false,
      isDeleted: false,
    } as any;

    jest
      .spyOn(repository, 'findOne')
      .mockResolvedValueOnce(structure);

    const result = await service.findByEmail('Structure@mediqora.org');

    expect(repository.findOne).toHaveBeenCalledWith({
      where: { email: 'structure@mediqora.org', isDeleted: false },
    });
    expect(result).toBe(structure);
  });

  describe('create', () => {
    it('should create a new user successfully with PENDING_APPROVAL status', async () => {
      const createUserDto: CreateUserDto = {
        email: 'test@example.com',
        username: 'testuser',
        password: 'password123',
        country: 'Testland',
        city: 'Testville',
        legalName: 'Test Hospital',
        registrationNumber: 'REG-12345',
        structureType: 'HOSPITAL' as any,
        legalForm: 'SARL' as any,
        address: '123 Test Street',
        phone: '+1234567890',
      };
      const hashedPassword = 'hashed_password';
      const savedUser = {
        id: 1,
        ...createUserDto,
        hashedPassword,
        approvalStatus: ApprovalStatus.PENDING_APPROVAL, // ✅ NOUVEAU: Vérifier PENDING_APPROVAL
        isActive: false, // ✅ NOUVEAU: Vérifier isActive = false
        emailVerified: false,
      };

      jest.spyOn(repository, 'findOne').mockResolvedValue(null);
      jest.spyOn(hashService, 'hash').mockResolvedValue(hashedPassword);
      jest.spyOn(repository, 'create').mockReturnValue(savedUser as any);
      jest.spyOn(repository, 'save').mockResolvedValue(savedUser as any);

      const result = await service.create(createUserDto);

      expect(result).toBeDefined();
      expect(result.email).toEqual(createUserDto.email);
      // ✅ NOUVEAU: Vérifier approvalStatus
      expect(result.approvalStatus).toBe(ApprovalStatus.PENDING_APPROVAL);
      // ✅ NOUVEAU: Vérifier isActive
      expect(result.isActive).toBe(false);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: [{ email: 'test@example.com' }, { username: 'testuser' }],
      });
      expect(hashService.hash).toHaveBeenCalledWith('password123');
      expect(repository.save).toHaveBeenCalled();
    });

    it('should throw ConflictException if email or username already exists', async () => {
      const createUserDto: CreateUserDto = {
        email: 'test@example.com',
        username: 'testuser',
        password: 'password123',
        country: 'Testland',
        city: 'Testville',
        legalName: 'Test Hospital',
        registrationNumber: 'REG-12345',
        structureType: 'HOSPITAL' as any,
        legalForm: 'SARL' as any,
        address: '123 Test Street',
        phone: '+1234567890',
      };

      jest.spyOn(repository, 'findOne').mockResolvedValue({ id: 1 } as User);

      await expect(service.create(createUserDto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('changePassword', () => {
    it('should change the password successfully', async () => {
      const userId = 1;
      const newPassword = 'newPassword123';
      const hashedPassword = 'hashed_new_password';
      const existingUser = {
        id: userId,
        hashedPassword: 'current_hashed_password',
        role: UserRole.USER,
        isActive: true,
        isDeleted: false,
      } as unknown as User;

      jest.spyOn(repository, 'findOne').mockResolvedValue(existingUser);
      jest.spyOn(historyRepository, 'find').mockResolvedValue([]);
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);
      jest.spyOn(hashService, 'hash').mockResolvedValue(hashedPassword);
      jest.spyOn(historyRepository, 'save').mockResolvedValue({} as any);
      jest.spyOn(repository, 'update').mockResolvedValue({} as any);

      await service.changePassword(userId, 'oldPassword', newPassword);

      expect(historyRepository.find).toHaveBeenCalledWith({
        where: { user: { id: userId } },
      });
      expect(hashService.hash).toHaveBeenCalledWith(newPassword);
      expect(historyRepository.save).toHaveBeenCalledWith({
        user: { id: userId },
        hashedPassword,
      });
      expect(repository.update).toHaveBeenCalledWith(userId, {
        hashedPassword,
      });
    });

    it('should throw ConflictException if new password was used recently', async () => {
      const userId = 1;
      const oldPassword = 'currentPassword';
      const newPassword = 'oldPassword123';
      const hashedOldPassword = 'hashed_old_password';
      const recentPassword = {
        hashedPassword: hashedOldPassword,
      } as PasswordHistory;
      const existingUser = {
        id: userId,
        hashedPassword: 'current_password_hash',
        role: UserRole.USER,
        isActive: true,
        isDeleted: false,
      } as unknown as User;

      // ✅ Fix: Mocker hashService.hash pour retourner le même hash que l'ancien mot de passe
      // ✅ Fix: bcrypt.compare est appelé directement dans changePassword
      jest.spyOn(hashService, 'compare').mockResolvedValue(true);
      jest.spyOn(hashService, 'hash').mockResolvedValue(hashedOldPassword);
      (bcrypt.compare as jest.Mock).mockResolvedValue(true);
      jest.spyOn(historyRepository, 'find').mockResolvedValue([recentPassword]);
      jest.spyOn(repository, 'findOne').mockResolvedValue(existingUser);

      await expect(
        service.changePassword(userId, oldPassword, newPassword),
      ).rejects.toThrow(ConflictException);
    });
  });
});
