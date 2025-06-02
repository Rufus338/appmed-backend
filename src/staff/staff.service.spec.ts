import { Test, TestingModule } from '@nestjs/testing';
import { StaffService } from './staff.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Staff } from './staff.entity';
import { Repository } from 'typeorm';
import { StaffRole } from './staff.entity';
import { JwtService } from '@nestjs/jwt';
import { HashService } from '../security/hash.service';
import { NotFoundException, UnauthorizedException } from '@nestjs/common';
import { UserRole } from '../user/user.entity';

describe('StaffService', () => {
  let service: StaffService;
  let staffRepo: Repository<Staff>;
  let jwtService: JwtService;
  let hashService: HashService;

  beforeEach(async () => {
    const mockJwtService = {
      sign: jest.fn().mockReturnValue('mock.jwt.token'),
    };

    const mockHashService = {
      hash: jest.fn().mockImplementation((pwd) => Promise.resolve(`hashed_${pwd}`)),
      compare: jest.fn().mockImplementation((pwd, hash) => Promise.resolve(hash === `hashed_${pwd}`)),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StaffService,
        {
          provide: getRepositoryToken(Staff),
          useValue: {
            find: jest.fn(),
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: mockJwtService,
        },
        {
          provide: HashService,
          useValue: mockHashService,
        },
      ],
    }).compile();

    service = module.get<StaffService>(StaffService);
    staffRepo = module.get<Repository<Staff>>(getRepositoryToken(Staff));
    jwtService = module.get<JwtService>(JwtService);
    hashService = module.get<HashService>(HashService);
  });

  it('doit créer un staff', async () => {
    const createDto = {
      nom: 'Admin',
      email: 'admin@mail.com',
      password: 'motdepasse',
      role: StaffRole.ADMIN_LOCAL
    };
    const user = { 
      id: 1, 
      email: 'admin@mail.com',
      username: 'admin',
      country: 'FR',
      city: 'Paris',
      hashedPassword: 'hashed_password',
      isActive: true,
      isDeleted: false,
      role: UserRole.USER,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    staffRepo.create = jest.fn().mockReturnValue({ ...createDto, user });
    staffRepo.save = jest.fn().mockResolvedValue({ id: 1, ...createDto, user });

    const result = await service.create(createDto, user);

    expect(hashService.hash).toHaveBeenCalledWith(createDto.password);
    expect(staffRepo.create).toHaveBeenCalledWith({ 
      ...createDto, 
      password: expect.stringContaining('hashed_'),
      user 
    });
    expect(staffRepo.save).toHaveBeenCalled();
    expect(result.data).toHaveProperty('id', 1);
    expect(result.data).toHaveProperty('nom', 'Admin');
    expect(result.data).toHaveProperty('role', StaffRole.ADMIN_LOCAL);
  });

  it('doit authentifier un staff et retourner un token', async () => {
    const loginDto = {
      email: 'admin@mail.com',
      password: 'motdepasse'
    };

    const mockStaff = {
      id: 1,
      email: 'admin@mail.com',
      password: 'hashed_motdepasse',
      role: StaffRole.ADMIN_LOCAL,
      user: { id: 1 }
    };

    staffRepo.findOne = jest.fn().mockResolvedValue(mockStaff);

    const result = await service.login(loginDto);

    expect(hashService.compare).toHaveBeenCalledWith(loginDto.password, mockStaff.password);
    expect(jwtService.sign).toHaveBeenCalledWith({
      sub: mockStaff.id,
      role: mockStaff.role,
      userId: mockStaff.user.id,
    });
    expect(result).toHaveProperty('access_token');
    expect(result).toHaveProperty('staff');
  });

  it('doit lever NotFoundException si le staff n\'existe pas', async () => {
    const loginDto = {
      email: 'unknown@mail.com',
      password: 'motdepasse'
    };

    staffRepo.findOne = jest.fn().mockResolvedValue(null);

    await expect(service.login(loginDto)).rejects.toThrow(NotFoundException);
  });

  it('doit lever UnauthorizedException si le mot de passe est incorrect', async () => {
    const loginDto = {
      email: 'admin@mail.com',
      password: 'mauvais_motdepasse'
    };

    const mockStaff = {
      id: 1,
      email: 'admin@mail.com',
      password: 'hashed_motdepasse',
      role: StaffRole.ADMIN_LOCAL,
      user: { id: 1 }
    };

    staffRepo.findOne = jest.fn().mockResolvedValue(mockStaff);
    hashService.compare = jest.fn().mockResolvedValue(false);

    await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
  });

  it('doit trouver un staff par son userId', async () => {
    const mockStaff = {
      id: 1,
      nom: 'Admin',
      email: 'admin@mail.com',
      role: StaffRole.ADMIN_LOCAL,
      user: { id: 1 }
    };

    staffRepo.findOne = jest.fn().mockResolvedValue(mockStaff);

    const result = await service.findByUserId(1);
    expect(result).toEqual(mockStaff);
  });
});
