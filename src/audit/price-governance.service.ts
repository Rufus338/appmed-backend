import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  PriceChangeLog,
  PriceField,
} from './entities/price-change-log.entity';
import { CatalogueDomain } from '../staff/entities/membership-capability.entity';
import { AuditService } from './audit.service';
import { AuditAction, AuditResourceType } from './audit.entity';

export interface RecordPriceChangeDto {
  structureId: string;
  domain: CatalogueDomain;
  itemType: string;
  itemId: number;
  itemCode?: string;
  field: PriceField;
  oldValue?: number;
  newValue?: number;
  currency?: string;
  changedByIdentityId: string;
  changedByMembershipId?: string;
  capabilityUsed?: string;
  reason?: string;
  effectiveFrom?: Date;
  approvedBy?: string;
  ipAddress?: string;
  correlationId?: string;
}

/**
 * 💰 PriceGovernanceService — journal append-only des changements de prix/tarifs.
 */
@Injectable()
export class PriceGovernanceService {
  private readonly logger = new Logger(PriceGovernanceService.name);

  constructor(
    @InjectRepository(PriceChangeLog)
    private readonly priceLogRepo: Repository<PriceChangeLog>,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async record(dto: RecordPriceChangeDto): Promise<PriceChangeLog> {
    const entry = this.priceLogRepo.create({
      ...dto,
      effectiveFrom: dto.effectiveFrom ?? new Date(),
    });
    const saved = await this.priceLogRepo.save(entry);

    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.TARIF,
          resourceId: String(dto.itemId),
          identityId: dto.changedByIdentityId,
          endpoint: '/catalogue/price-change',
          httpMethod: 'POST',
          oldValues: { [dto.field]: dto.oldValue },
          newValues: { [dto.field]: dto.newValue },
          containsSensitiveData: true,
          metadata: {
            domain: dto.domain,
            itemType: dto.itemType,
            itemCode: dto.itemCode,
            capabilityUsed: dto.capabilityUsed,
            reason: dto.reason,
            approvedBy: dto.approvedBy,
          },
        });
      } catch (error) {
        this.logger.warn(
          `Audit changement de prix échoué: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    this.logger.log(
      `Prix ${dto.field} ${dto.itemType}#${dto.itemId}: ${dto.oldValue} → ${dto.newValue} (${dto.domain})`,
    );
    return saved;
  }

  async historyForItem(params: {
    structureId: string;
    domain: CatalogueDomain;
    itemType: string;
    itemId: number;
  }): Promise<PriceChangeLog[]> {
    return this.priceLogRepo.find({
      where: params,
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }
}
