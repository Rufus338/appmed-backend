import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { ApiLog } from '../entities/api-log.entity';
import { DeveloperEnvironment } from '../entities/api-key.entity';

@Injectable()
export class ApiLogsService {
  constructor(
    @InjectRepository(ApiLog)
    private readonly apiLogRepo: Repository<ApiLog>,
  ) {}

  private readonly sensitiveKeys = [
    'password',
    'token',
    'authorization',
    'email',
    'phone',
    'firstName',
    'lastName',
    'name',
    'address',
    'medicalHistory',
    'clinicalNotes',
    'diagnosis',
    'prescription',
    'ssn',
    'nationalId',
    'birthDate',
  ];

  maskMedicalData<T = any>(value: T): T {
    if (!value || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      return value.map((v) => this.maskMedicalData(v)) as T;
    }

    const clone: Record<string, any> = { ...(value as Record<string, any>) };
    for (const key of Object.keys(clone)) {
      const isSensitive = this.sensitiveKeys.some((s) =>
        key.toLowerCase().includes(s.toLowerCase()),
      );
      if (isSensitive) {
        clone[key] = '***MASKED***';
      } else if (clone[key] && typeof clone[key] === 'object') {
        clone[key] = this.maskMedicalData(clone[key]);
      }
    }

    return clone as T;
  }

  async logRequest(input: {
    endpoint: string;
    method: string;
    statusCode: number;
    latencyMs: number;
    traceId: string;
    apiKeyId?: string;
    ipAddress?: string;
    userAgent?: string;
    requestBody?: Record<string, any>;
    responseBody?: Record<string, any>;
    environment?: DeveloperEnvironment;
    metadata?: Record<string, any>;
  }): Promise<ApiLog> {
    const row = this.apiLogRepo.create({
      ...input,
      requestBody: this.maskMedicalData(input.requestBody),
      responseBody: this.maskMedicalData(input.responseBody),
      environment: input.environment || DeveloperEnvironment.SANDBOX,
    });

    return this.apiLogRepo.save(row);
  }

  async listLogs(query: {
    from?: string;
    to?: string;
    endpoint?: string;
    statusCode?: number;
    method?: string;
    limit?: number;
  }) {
    const limit = Math.min(query.limit || 100, 500);
    const where: any = {};

    if (query.from && query.to) {
      where.createdAt = Between(new Date(query.from), new Date(query.to));
    }
    if (query.endpoint) where.endpoint = query.endpoint;
    if (query.statusCode) where.statusCode = query.statusCode;
    if (query.method) where.method = query.method;

    return this.apiLogRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }
}
