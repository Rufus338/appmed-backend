import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeveloperAuditLog } from '../entities/developer-audit-log.entity';

@Injectable()
export class DeveloperAuditService {
  constructor(
    @InjectRepository(DeveloperAuditLog)
    private readonly auditRepo: Repository<DeveloperAuditLog>,
  ) {}

  async log(input: {
    actorId?: string;
    action: string;
    targetType: string;
    targetId?: string;
    ipAddress?: string;
    traceId?: string;
    metadata?: Record<string, any>;
  }): Promise<DeveloperAuditLog> {
    const row = this.auditRepo.create(input);
    return this.auditRepo.save(row);
  }
}
