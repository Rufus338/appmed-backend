import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditService } from './audit.service';
import { AuditLog, AuditAction, AuditResourceType } from './audit.entity';
import { AppLogger } from '../common/logger/logger.service';
import { ConfigService } from '@nestjs/config';
import { getQueueToken } from '@nestjs/bull';

describe('AuditService', () => {
  let service: AuditService;
  let repository: jest.Mocked<Repository<AuditLog>>;
  let logger: jest.Mocked<AppLogger>;
  let module: TestingModule;

  const mockAuditLog = {
    id: 1,
    userId: 1,
    staffId: undefined,
    action: AuditAction.LOGIN,
    resourceType: AuditResourceType.USER,
    resourceId: 1,
    endpoint: '/auth/login',
    httpMethod: 'POST',
    ipAddress: '192.168.1.1',
    userAgent: 'Mozilla/5.0',
    success: true,
    metadata: { loginMethod: 'password' },
    createdAt: new Date(),
    containsSensitiveData: false,
  };

  beforeEach(async () => {
    const mockRepository = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findAndCount: jest.fn(),
      count: jest.fn().mockResolvedValue(0),
      createQueryBuilder: jest.fn(() => ({
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        offset: jest.fn().mockReturnThis(),
        getMany: jest.fn(),
        getCount: jest.fn(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        delete: jest.fn().mockReturnThis(),
        execute: jest.fn(),
      })),
    };

    const mockLogger = {
      log: jest.fn(),
      error: jest.fn(),
      warn: jest.fn(),
      debug: jest.fn(),
      verbose: jest.fn(),
      sanitizeLogData: jest.fn((data) => data),
      logMedicalAction: jest.fn(),
      logSecurityEvent: jest.fn(),
      logAIInteraction: jest.fn(),
    };

    const mockConfigService = {
      get: jest.fn((key: string, defaultValue?: any) => {
        const config: { [key: string]: any } = {
          AUDIT_RETENTION_DAYS: 365,
          AUDIT_BATCH_SIZE: 1000,
        };

        const getConfigValue = (key: string, defaultValue: any) => {
          return config[key] || defaultValue;
        };
      }),
    };

    const mockQueue = {
      add: jest.fn().mockResolvedValue({}),
      process: jest.fn(),
      close: jest.fn(),
      getJob: jest.fn(),
      getJobs: jest.fn(),
      getWaiting: jest.fn(),
      getActive: jest.fn(),
      getCompleted: jest.fn(),
      getFailed: jest.fn(),
      getDelayed: jest.fn(),
      clean: jest.fn(),
    };

    module = await Test.createTestingModule({
      providers: [
        AuditService,
        {
          provide: getRepositoryToken(AuditLog),
          useValue: mockRepository,
        },
        {
          provide: AppLogger,
          useValue: mockLogger,
        },
        {
          provide: ConfigService,
          useValue: mockConfigService,
        },
        {
          provide: getQueueToken('audit'),
          useValue: mockQueue,
        },
      ],
    }).compile();

    service = module.get<AuditService>(AuditService);
    repository = module.get(getRepositoryToken(AuditLog));
    logger = module.get(AppLogger);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('logAsync should log audit data asynchronously', async () => {
    const auditData = {
      userId: 1,
      action: AuditAction.LOGIN,
      resourceType: AuditResourceType.USER,
      endpoint: '/auth/login',
      httpMethod: 'POST',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0',
      metadata: { loginMethod: 'password' },
    };

    const mockAuditLog = {
      id: 1,
      userId: 1,
      action: AuditAction.LOGIN,
      resourceType: AuditResourceType.USER,
      endpoint: '/auth/login',
      httpMethod: 'POST',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0',
      metadata: { loginMethod: 'password' },
      success: true,
      createdAt: new Date(),
      containsSensitiveData: false,
    };

    repository.save.mockResolvedValue(mockAuditLog);

    await service.logAsync(auditData);

    expect(repository.save).toHaveBeenCalled();
  });

  it('logAsync should handle errors gracefully', async () => {
    const auditData = {
      userId: 1,
      action: AuditAction.LOGIN,
      resourceType: AuditResourceType.USER,
      endpoint: '/auth/login',
      httpMethod: 'POST',
      ipAddress: '192.168.1.1',
      userAgent: 'Mozilla/5.0',
      metadata: { loginMethod: 'password' },
    };

    repository.save.mockRejectedValue(new Error('Database error'));

    await expect(service.logAsync(auditData)).rejects.toThrow('Database error');
  });

  describe('getAuditLogs', () => {
    it('should retrieve audit logs with filters', async () => {
      const filters = {
        userId: 1,
        startDate: new Date('2023-01-01'),
        endDate: new Date('2023-12-31'),
      };

      const mockLogs = [mockAuditLog];
      const mockQueryBuilder = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([mockLogs, 1]),
        getMany: jest.fn().mockResolvedValue(mockLogs),
      };
      repository.createQueryBuilder.mockReturnValue(mockQueryBuilder as any);

      const result = await service.getAuditLogs(filters, 1, 10);

      expect(result).toEqual({
        data: mockLogs,
        total: 1,
      });
    });
  });
});
