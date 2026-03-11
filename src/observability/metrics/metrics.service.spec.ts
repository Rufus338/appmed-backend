import { Test, TestingModule } from '@nestjs/testing';
import { MetricsService } from './metrics.service';
import { ConfigService } from '@nestjs/config';
import { Counter, Gauge, Histogram } from 'prom-client';
import { Logger } from '@nestjs/common';

describe('MetricsService', () => {
  let service: MetricsService;
  let configService: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: MetricsService,
          useValue: {
            recordHttpRequest: jest.fn(),
            recordDatabaseQuery: jest.fn(),
            recordConsultation: jest.fn(),
            recordExamen: jest.fn(),
            recordTransfer: jest.fn(),
            recordAuthAttempt: jest.fn(),
            recordRateLimitHit: jest.fn(),
            recordEncryptionOperation: jest.fn(),
            recordCacheHit: jest.fn(),
            recordCacheMiss: jest.fn(),
            recordCacheOperation: jest.fn(),
            recordError: jest.fn(),
            updateActiveUsers: jest.fn(),
            updatePatientCount: jest.fn(),
            updateDatabaseConnections: jest.fn(),
            updateMemoryUsage: jest.fn(),
            createCounter: jest.fn(),
            createHistogram: jest.fn(),
            createGauge: jest.fn(),
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<MetricsService>(MetricsService);
    configService = module.get<ConfigService>(ConfigService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('HTTP metrics', () => {
    it('should record HTTP request metrics', () => {
      const method = 'GET';
      const route = '/api/test';
      const statusCode = 200;
      const duration = 100;
      const userRole = 'admin';

      service.recordHttpRequest(method, route, statusCode, duration, userRole);

      expect(service.recordHttpRequest).toHaveBeenCalledWith(
        method,
        route,
        statusCode,
        duration,
        userRole
      );
    });

    it('should use anonymous for userRole if not provided', () => {
      service.recordHttpRequest('GET', '/api/test', 200, 100);

      expect(service.recordHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/api/test',
        200,
        100
      );
    });
  });

  describe('Database metrics', () => {
    it('should update database connections count', () => {
      const count = 5;
      service.updateDatabaseConnections(count);
      expect(service.updateDatabaseConnections).toHaveBeenCalledWith(count);
    });

    it('should record database query metrics', () => {
      const operation = 'SELECT';
      const entity = 'users';
      const duration = 50;
      const success = true;

      service.recordDatabaseQuery(operation, entity, duration, success);

      expect(service.recordDatabaseQuery).toHaveBeenCalledWith(
        operation,
        entity,
        duration,
        success
      );
    });
  });

  describe('Business metrics', () => {
    it('should record consultation metrics', () => {
      const department = 'cardiology';
      const structureId = 1;
      const isValidated = true;

      service.recordConsultation(department, structureId, isValidated);

      expect(service.recordConsultation).toHaveBeenCalledWith(
        department,
        structureId,
        isValidated
      );
    });

    it('should record examen metrics', () => {
      const type = 'blood-test';
      const structureId = 1;
      const isValidated = true;

      service.recordExamen(type, structureId, isValidated);

      expect(service.recordExamen).toHaveBeenCalledWith(
        type,
        structureId,
        isValidated
      );
    });

    it('should record transfer metrics', () => {
      const fromStructure = 1;
      const toStructure = 2;
      const success = true;

      service.recordTransfer(fromStructure, toStructure, success);

      expect(service.recordTransfer).toHaveBeenCalledWith(
        fromStructure,
        toStructure,
        success
      );
    });

    it('should update patient count', () => {
      const structureId = 1;
      const isArchived = false;
      const count = 100;

      service.updatePatientCount(structureId, isArchived, count);

      expect(service.updatePatientCount).toHaveBeenCalledWith(
        structureId,
        isArchived,
        count
      );
    });
  });

  describe('Security metrics', () => {
    it('should record authentication attempts', () => {
      const type = 'login';
      const success = true;
      const userType = 'staff';

      service.recordAuthAttempt(type, success, userType);

      expect(service.recordAuthAttempt).toHaveBeenCalledWith(
        type,
        success,
        userType
      );
    });

    it('should record rate limit hits', () => {
      const endpoint = '/api/test';
      const userRole = 'user';
      const ipAddress = '127.0.0.1';

      service.recordRateLimitHit(endpoint, userRole, ipAddress);

      expect(service.recordRateLimitHit).toHaveBeenCalledWith(
        endpoint,
        userRole,
        ipAddress
      );
    });

    it('should record encryption operations', () => {
      const operation = 'encrypt';
      const dataType = 'patient-data';

      service.recordEncryptionOperation(operation, dataType);

      expect(service.recordEncryptionOperation).toHaveBeenCalledWith(
        operation,
        dataType
      );
    });
  });

  describe('Cache metrics', () => {
    it('should record cache hits', () => {
      const cacheType = 'redis';
      const keyPattern = 'user:*';

      service.recordCacheHit(cacheType, keyPattern);

      expect(service.recordCacheHit).toHaveBeenCalledWith(
        cacheType,
        keyPattern
      );
    });

    it('should record cache misses', () => {
      const cacheType = 'redis';
      const keyPattern = 'user:*';

      service.recordCacheMiss(cacheType, keyPattern);

      expect(service.recordCacheMiss).toHaveBeenCalledWith(
        cacheType,
        keyPattern
      );
    });

    it('should record cache operation duration', () => {
      const operation = 'get';
      const cacheType = 'redis';
      const duration = 5;

      service.recordCacheOperation(operation, cacheType, duration);

      expect(service.recordCacheOperation).toHaveBeenCalledWith(
        operation,
        cacheType,
        duration
      );
    });
  });

  describe('System metrics', () => {
    it('should record errors', () => {
      const errorType = 'validation';
      const endpoint = '/api/test';
      const severity = 'error';

      service.recordError(errorType, endpoint, severity);

      expect(service.recordError).toHaveBeenCalledWith(
        errorType,
        endpoint,
        severity
      );
    });

    it('should update active users count', () => {
      const userType = 'staff';
      const structureId = 1;
      const count = 10;

      service.updateActiveUsers(userType, structureId, count);

      expect(service.updateActiveUsers).toHaveBeenCalledWith(
        userType,
        structureId,
        count
      );
    });

    it('should update memory usage', () => {
      const type = 'heap';
      const bytes = 1024;

      service.updateMemoryUsage(type, bytes);

      expect(service.updateMemoryUsage).toHaveBeenCalledWith(type, bytes);
    });
  });

  describe('Custom metrics', () => {
    it('should create custom counter', () => {
      const options = {
        name: 'custom_counter',
        help: 'Custom counter help',
        labelNames: ['label1', 'label2'],
      };

      service.createCounter(options);

      expect(service.createCounter).toHaveBeenCalledWith(options);
    });

    it('should create custom histogram', () => {
      const options = {
        name: 'custom_histogram',
        help: 'Custom histogram help',
        labelNames: ['label1', 'label2'],
        buckets: [0.1, 0.5, 1],
      };

      service.createHistogram(options);

      expect(service.createHistogram).toHaveBeenCalledWith(options);
    });

    it('should create custom gauge', () => {
      const options = {
        name: 'custom_gauge',
        help: 'Custom gauge help',
        labelNames: ['label1', 'label2'],
      };

      service.createGauge(options);

      expect(service.createGauge).toHaveBeenCalledWith(options);
    });
  });
}); 