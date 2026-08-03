import { Test, TestingModule } from '@nestjs/testing';
import { DepartmentService } from './department.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Department, DepartmentType, DepartmentName } from './department.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User, UserRole } from '../user/user.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { Consultation } from '../consultation/consultation.entity';
import { WaitingQueue } from '../waiting-queue/waiting-queue.entity';
import { Repository } from 'typeorm';
import { NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';

describe('DepartmentService', () => {
  let service: DepartmentService;
  let departmentRepo: jest.Mocked<Repository<Department>>;
  let staffRepo: jest.Mocked<Repository<StaffMembership>>;

  const mockUser = {
    id: 1,
    username: 'testuser',
    email: 'test@test.com',
    country: 'FR',
    city: 'Paris',
    legalName: 'Test Hospital',
    registrationNumber: 'REG-12345',
    structureType: 'HOSPITAL' as any,
    legalForm: 'SARL' as any,
    address: '123 Test Street',
    phone: '+1234567890',
    hashedPassword: 'hashedPassword',
    role: UserRole.USER,
    emailVerified: true,
    revokedRefreshTokenJtis: [],
    isTwoFactorEnabled: false,
    isActive: true,
    isDeleted: false,
    passwordHistory: [],
    patients: [],
    actesChirurgicaux: [],
    staff: [],
    emailTokens: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    publicId: 'pub-user-001',
    defaultCurrency: 'USD',
    generatePublicId: jest.fn(),
  } as any;

  const mockStaff = {
    id: '00000000-0000-4000-8000-000000000001',
    structureId: 1,
    identityId: '00000000-0000-4000-8000-000000000010',
    identity: {
      id: '00000000-0000-4000-8000-000000000010',
      fullName: 'Dr House',
      email: 'house@hospital.com',
    } as any,
    roles: [],
    getActiveRoles: () => [],
  } as any as StaffMembership;

  const mockDepartment = {
    id: 1,
    name: DepartmentName.MEDECINE_INTERNE,
    code: 'MED-INT',
    type: DepartmentType.BOTH,
    description: 'Service de médecine interne',
    capacity: 30,
    isActive: true,
    staff: [mockStaff],
    createdAt: new Date(),
    updatedAt: new Date()
  } as Department;

  beforeEach(async () => {
    const repoMockFactory = jest.fn(() => ({
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
      remove: jest.fn(),
      createQueryBuilder: jest.fn(),
    }));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DepartmentService,
        {
          provide: getRepositoryToken(Department),
          useFactory: repoMockFactory
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useFactory: repoMockFactory
        },
        {
          provide: getRepositoryToken(Hospitalization),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(Consultation),
          useFactory: repoMockFactory,
        },
        {
          provide: getRepositoryToken(WaitingQueue),
          useFactory: repoMockFactory,
        },
        { provide: CACHE_MANAGER, useValue: { get: jest.fn(), set: jest.fn(), del: jest.fn() } },
      ],
    }).compile();

    service = module.get<DepartmentService>(DepartmentService);
    departmentRepo = module.get(getRepositoryToken(Department));
    staffRepo = module.get(getRepositoryToken(StaffMembership));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('should create a department', async () => {
      const createDto = {
        name: DepartmentName.MEDECINE_INTERNE,
        code: 'MED-INT',
        type: DepartmentType.BOTH,
        description: 'Service de médecine interne',
        capacity: 30,
        staffMembershipIds: [mockStaff.id]
      };

      departmentRepo.findOne.mockResolvedValue(null);
      staffRepo.find.mockResolvedValue([mockStaff]);
      departmentRepo.create.mockReturnValue(mockDepartment);
      departmentRepo.save.mockResolvedValue(mockDepartment);

      const result = await service.create(createDto, mockUser);

      expect(result).toEqual(mockDepartment);
      expect(departmentRepo.create).toHaveBeenCalledWith({
        name: createDto.name,
        code: createDto.code,
        type: createDto.type,
        description: createDto.description,
        capacity: createDto.capacity,
        isActive: true
      });
    });

    it('should throw ConflictException if department code already exists', async () => {
      const createDto = {
        name: DepartmentName.MEDECINE_INTERNE,
        code: 'MED-INT',
        type: DepartmentType.BOTH
      };

      departmentRepo.findOne.mockResolvedValue(mockDepartment);

      await expect(service.create(createDto, mockUser)).rejects.toThrow(ConflictException);
    });
  });

  describe('findAll', () => {
    it('should return an array of departments', async () => {
      const mockDepartments = [mockDepartment];
      departmentRepo.find.mockResolvedValue(mockDepartments);

      const result = await service.findAll();

      expect(result).toEqual(mockDepartments);
      expect(departmentRepo.find).toHaveBeenCalledWith({
        where: { isActive: true },
        order: { name: 'ASC' }
      });
    });
  });

  describe('findByType', () => {
    it('should return departments of specified type', async () => {
      const mockDepartments = [mockDepartment];
      departmentRepo.find.mockResolvedValue(mockDepartments);

      const result = await service.findByType(DepartmentType.BOTH);

      expect(result).toEqual(mockDepartments);
      expect(departmentRepo.find).toHaveBeenCalledWith({
        where: [{ type: DepartmentType.BOTH }, { type: DepartmentType.BOTH }],
        relations: ['staff'],
        order: { name: 'ASC' }
      });
    });
  });

  describe('findOne', () => {
    it('should return a department by id', async () => {
      departmentRepo.findOne.mockResolvedValue(mockDepartment);

      const result = await service.findOne(1);

      expect(result).toEqual(mockDepartment);
      expect(departmentRepo.findOne).toHaveBeenCalledWith({
        where: { id: 1 },
        relations: ['staff']
      });
    });

    it('should throw NotFoundException if department not found', async () => {
      departmentRepo.findOne.mockResolvedValue(null);

      await expect(service.findOne(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByCode', () => {
    it('should return a department by code', async () => {
      departmentRepo.findOne.mockResolvedValue(mockDepartment);

      const result = await service.findByCode('MED-INT');

      expect(result).toEqual(mockDepartment);
      expect(departmentRepo.findOne).toHaveBeenCalledWith({
        where: { code: 'MED-INT' },
        relations: ['staff']
      });
    });

    it('should throw NotFoundException if department not found', async () => {
      departmentRepo.findOne.mockResolvedValue(null);

      await expect(service.findByCode('INVALID')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update', () => {
    it('should update a department', async () => {
      const updateDto = {
        name: DepartmentName.CHIRURGIE,
        staffMembershipIds: [mockStaff.id]
      };

      departmentRepo.findOne.mockResolvedValue(mockDepartment);
      staffRepo.find.mockResolvedValue([mockStaff]);
      departmentRepo.save.mockResolvedValue({
        ...mockDepartment,
        name: DepartmentName.CHIRURGIE,
        staff: [mockStaff]
      });

      const result = await service.update(1, updateDto);

      expect(result.id).toBe(1);
      expect(result.name).toBe(DepartmentName.CHIRURGIE);
      expect(result.code).toBe('MED-INT');
      expect(result.type).toBe(DepartmentType.BOTH);
      expect(result.description).toBe('Service de médecine interne');
      expect(result.capacity).toBe(30);
      expect(result.isActive).toBe(true);
      expect(result.staff).toEqual([mockStaff]);
      expect(result.createdAt).toBeInstanceOf(Date);
      expect(result.updatedAt).toBeInstanceOf(Date);
      expect(departmentRepo.save).toHaveBeenCalled();
    });

    it('should throw ConflictException if new code already exists', async () => {
      const updateDto = {
        code: 'EXISTING'
      };

      departmentRepo.findOne
        .mockResolvedValueOnce(mockDepartment)
        .mockResolvedValueOnce({ ...mockDepartment, id: 2 });

      await expect(service.update(1, updateDto)).rejects.toThrow(ConflictException);
    });
  });

  describe('remove', () => {
    it('should remove a department', async () => {
      departmentRepo.findOne.mockResolvedValue(mockDepartment);
      departmentRepo.remove.mockResolvedValue(mockDepartment);

      await service.remove(1);

      expect(departmentRepo.remove).toHaveBeenCalledWith(mockDepartment);
    });

    it('should throw NotFoundException if department not found', async () => {
      departmentRepo.findOne.mockResolvedValue(null);

      await expect(service.remove(999)).rejects.toThrow(NotFoundException);
    });
  });

  describe('assignStaffToDepartment', () => {
    it('should assign staff to department', async () => {
      const departmentWithoutStaff = {
        ...mockDepartment,
        staff: []
      };

      departmentRepo.findOne.mockResolvedValue(departmentWithoutStaff);
      staffRepo.findOne.mockResolvedValue(mockStaff);
      departmentRepo.save.mockResolvedValue(mockDepartment);

      const result = await service.assignStaffToDepartment(1, mockStaff.id);

      expect(result).toEqual(mockDepartment);
      expect(departmentRepo.save).toHaveBeenCalled();
    });

    it('should not assign staff if already assigned', async () => {
      departmentRepo.findOne.mockResolvedValue(mockDepartment);
      staffRepo.findOne.mockResolvedValue(mockStaff);

      const result = await service.assignStaffToDepartment(1, mockStaff.id);

      expect(result).toEqual(mockDepartment);
      expect(departmentRepo.save).not.toHaveBeenCalled();
    });
  });

  describe('removeStaffFromDepartment', () => {
    it('should remove staff from department', async () => {
      departmentRepo.findOne.mockResolvedValue(mockDepartment);
      
      const departmentWithoutStaff = {
        ...mockDepartment,
        staff: []
      };
      departmentRepo.save.mockResolvedValue(departmentWithoutStaff);

      const result = await service.removeStaffFromDepartment(1, mockStaff.id);

      expect(result).toEqual(departmentWithoutStaff);
      expect(departmentRepo.save).toHaveBeenCalled();
    });
  });
}); 