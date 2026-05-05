import { Test, TestingModule } from '@nestjs/testing';
import { WaitingQueueService } from './waiting-queue.service';
import { getRepositoryToken } from '@nestjs/typeorm';
import {
  WaitingQueue,
  QueuePriority,
  QueueStatus,
} from './waiting-queue.entity';
import { Repository } from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { Staff } from '../staff/staff.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Department } from '../department/department.entity';
import { WaitingQueueGateway } from './waiting-queue.gateway';
import { Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { User } from '../user/user.entity';

describe('WaitingQueueService', () => {
  let service: WaitingQueueService;
  let repository: jest.Mocked<Repository<WaitingQueue>>;
  let patientRepository: jest.Mocked<Repository<Patient>>;
  let staffRepository: jest.Mocked<Repository<Staff>>;
  let departmentRepository: jest.Mocked<Repository<Department>>;
  let userRepository: jest.Mocked<Repository<User>>;
  let gateway: jest.Mocked<WaitingQueueGateway>;

  const mockQueryBuilder = {
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({}),
  };

  const mockRepository = {
    create: jest.fn(),
    save: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    count: jest.fn(),
    createQueryBuilder: jest.fn().mockReturnValue(mockQueryBuilder),
  };

  const mockGateway = {
    notifyQueueUpdate: jest.fn((departmentId, data) => {}),
    notifyPatientCalled: jest.fn(),
  };

  const mockCacheManager = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WaitingQueueService,
        {
          provide: getRepositoryToken(WaitingQueue),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Patient),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Staff),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(StaffMembership),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(Department),
          useValue: mockRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: mockRepository,
        },
        {
          provide: WaitingQueueGateway,
          useValue: mockGateway,
        },
        {
          provide: Logger,
          useValue: {
            log: jest.fn(),
            error: jest.fn(),
            warn: jest.fn(),
          },
        },
        {
          provide: CACHE_MANAGER,
          useValue: mockCacheManager,
        },
      ],
    }).compile();

    service = module.get<WaitingQueueService>(WaitingQueueService);
    repository = module.get(getRepositoryToken(WaitingQueue));
    patientRepository = module.get(getRepositoryToken(Patient));
    staffRepository = module.get(getRepositoryToken(Staff));
    departmentRepository = module.get(getRepositoryToken(Department));
    userRepository = module.get(getRepositoryToken(User));
    gateway = module.get(WaitingQueueGateway);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('addPatientToQueue', () => {
    it('should add a patient to the queue', async () => {
      const mockQueue = {
        id: 1,
        patient: { id: 1 } as Patient,
        department: { id: 1 } as Department,
        user: { id: 1 } as User,
        registrationDate: new Date(),
        priority: QueuePriority.NORMAL,
        status: QueueStatus.WAITING,
        position: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as WaitingQueue;

      // Mock the repository methods
      patientRepository.findOne.mockResolvedValue({ id: 1 } as Patient);
      departmentRepository.findOne.mockResolvedValue({ id: 1 } as Department);
      userRepository.findOne.mockResolvedValue({ id: 1 } as User);
      repository.count.mockResolvedValue(0);
      repository.save.mockResolvedValue(mockQueue);

      // Mock the gateway method
      gateway.notifyQueueUpdate.mockClear();

      const result = await service.addPatientToQueue({
        patientId: 1,
        departmentId: 1,
        userId: 1,
      });

      expect(result).toEqual(mockQueue);
      expect(repository.save).toHaveBeenCalled();

      // Check that notifyQueueUpdate was called with the correct parameters
      expect(gateway.notifyQueueUpdate).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ action: 'add', entry: mockQueue }),
      );
    });
  });

  describe('removePatientFromQueue', () => {
    it('should remove a patient from the queue', async () => {
      const mockQueue = {
        id: 1,
        patient: { id: 1 } as Patient,
        department: { id: 1 } as Department,
        user: { id: 1 } as User,
        registrationDate: new Date(),
        priority: QueuePriority.NORMAL,
        status: QueueStatus.WAITING,
        position: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as WaitingQueue;

      repository.findOne.mockResolvedValue(mockQueue);
      repository.delete.mockResolvedValue({ raw: [], affected: 1 });

      await service.removePatientFromQueue(1);

      expect(repository.delete).toHaveBeenCalledWith(1);
      expect(gateway.notifyQueueUpdate).toHaveBeenCalled();
    });
  });

  describe('getDepartmentQueue', () => {
    it('should return the queue for a department', async () => {
      const mockQueue = [
        {
          id: 1,
          patient: { id: 1 } as Patient,
          department: { id: 1 } as Department,
          user: { id: 1 } as User,
          registrationDate: new Date(),
          priority: QueuePriority.NORMAL,
          status: QueueStatus.WAITING,
          position: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as unknown as WaitingQueue,
        {
          id: 2,
          patient: { id: 2 } as Patient,
          department: { id: 1 } as Department,
          user: { id: 1 } as User,
          registrationDate: new Date(),
          priority: QueuePriority.NORMAL,
          status: QueueStatus.WAITING,
          position: 2,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as unknown as WaitingQueue,
      ];

      mockQueryBuilder.getMany.mockResolvedValue(mockQueue);

      const result = await service.getDepartmentQueue(1);

      expect(result).toEqual(mockQueue);
      expect(mockRepository.createQueryBuilder).toHaveBeenCalled();
      expect(mockQueryBuilder.where).toHaveBeenCalledWith(
        expect.stringContaining('queue.registrationDate >= :startOfDay'),
        expect.any(Object),
      );
      expect(mockQueryBuilder.orderBy).toHaveBeenCalledWith(
        'queue.position',
        'ASC',
      );
      expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith(
        'queue.department.id = :departmentId',
        { departmentId: 1 },
      );
      expect(mockQueryBuilder.getMany).toHaveBeenCalled();
    });
  });

  describe('getDepartmentQueueLength', () => {
    it('should return the length of the queue', async () => {
      repository.count.mockResolvedValue(5);

      const result = await service.getDepartmentQueueLength(1);

      expect(result).toBe(5);
      expect(repository.count).toHaveBeenCalledWith({
        where: { department: { id: 1 } },
      });
    });
  });

  describe('getPatientPosition', () => {
    it('should return the position of a patient in the queue', async () => {
      const mockQueue = {
        id: 1,
        patient: { id: 1 } as Patient,
        department: { id: 1 } as Department,
        user: { id: 1 } as User,
        registrationDate: new Date(),
        priority: QueuePriority.NORMAL,
        status: QueueStatus.WAITING,
        position: 3,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as WaitingQueue;

      repository.findOne.mockResolvedValue(mockQueue);

      const result = await service.getPatientPosition(1);

      expect(result).toBe(3);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { patient: { id: 1 } },
        select: ['position'],
      });
    });
  });

  describe('isPatientInQueue', () => {
    it('should return true if patient is in queue', async () => {
      const mockQueue = {
        id: 1,
        patient: { id: 1 } as Patient,
        department: { id: 1 } as Department,
        user: { id: 1 } as User,
        registrationDate: new Date(),
        priority: QueuePriority.NORMAL,
        status: QueueStatus.WAITING,
        position: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
      } as unknown as WaitingQueue;

      repository.findOne.mockResolvedValue(mockQueue);

      const result = await service.isPatientInQueue(1);

      expect(result).toBe(true);
      expect(repository.findOne).toHaveBeenCalledWith({
        where: { patient: { id: 1 } },
      });
    });

    it('should return false if patient is not in queue', async () => {
      repository.findOne.mockResolvedValue(null);

      const result = await service.isPatientInQueue(1);

      expect(result).toBe(false);
    });
  });
});
