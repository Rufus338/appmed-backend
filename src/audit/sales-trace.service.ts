import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomInt } from 'crypto';
import {
  PaymentMethod,
  SalesStatus,
  SalesTransaction,
} from './entities/sales-transaction.entity';
import {
  SalesItemType,
  SalesTransactionLine,
} from './entities/sales-transaction-line.entity';
import { CatalogueDomain } from '../staff/entities/membership-capability.entity';
import { AuditService } from './audit.service';
import { AuditAction, AuditResourceType } from './audit.entity';

export interface RecordSaleLineDto {
  itemType: SalesItemType;
  itemId?: number;
  itemCode?: string;
  itemLabel: string;
  quantity: number;
  unitPrice: number;
  unitCost?: number;
  tvaRate?: number;
}

export interface RecordSaleDto {
  structureId: string;
  departmentId?: number;
  module: CatalogueDomain;
  patientId?: number;
  soldByIdentityId: string;
  soldByMembershipId?: string;
  cashierIdentityId?: string;
  factureId?: number;
  reference?: string;
  currency?: string;
  discountAmount?: number;
  paymentMethod?: PaymentMethod;
  occurredAt?: Date;
  correlationId?: string;
  lines: RecordSaleLineDto[];
}

/** Vue de vente masquée selon la visibilité financière. */
export interface SalesTraceView {
  id: string;
  reference: string;
  module: CatalogueDomain;
  patientId?: number;
  soldByIdentityId: string;
  cashierIdentityId?: string;
  currency: string;
  grossAmount: number;
  discountAmount: number;
  netAmount: number;
  paymentMethod?: PaymentMethod;
  status: SalesStatus;
  selfCashout: boolean;
  occurredAt: Date;
  costAmount?: number | null;
  marginAmount?: number | null;
  lines: Array<{
    itemType: SalesItemType;
    itemId?: number;
    itemCode?: string;
    itemLabel: string;
    quantity: number;
    unitPrice: number;
    unitCost?: number | null;
    totalAmount: number;
  }>;
}

/**
 * 🧾 SalesTraceService — traçabilité des ventes/encaissements.
 */
@Injectable()
export class SalesTraceService {
  private readonly logger = new Logger(SalesTraceService.name);

  constructor(
    @InjectRepository(SalesTransaction)
    private readonly saleRepo: Repository<SalesTransaction>,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async recordSale(dto: RecordSaleDto): Promise<SalesTransaction> {
    const lines = dto.lines.map((line) => {
      const totalAmount = round2(line.unitPrice * line.quantity);
      return {
        itemType: line.itemType,
        itemId: line.itemId,
        itemCode: line.itemCode,
        itemLabel: line.itemLabel,
        quantity: line.quantity,
        unitPrice: line.unitPrice,
        unitCost: line.unitCost,
        tvaRate: line.tvaRate,
        totalAmount,
      };
    });

    const grossAmount = round2(
      lines.reduce((sum, l) => sum + Number(l.totalAmount), 0),
    );
    const discountAmount = round2(dto.discountAmount ?? 0);
    const netAmount = round2(grossAmount - discountAmount);

    const allCostsKnown = lines.length > 0 && lines.every((l) => l.unitCost != null);
    const costAmount = allCostsKnown
      ? round2(
          lines.reduce(
            (sum, l) => sum + Number(l.unitCost ?? 0) * Number(l.quantity),
            0,
          ),
        )
      : undefined;
    const marginAmount =
      costAmount != null ? round2(netAmount - costAmount) : undefined;

    const entity = this.saleRepo.create({
      structureId: dto.structureId,
      departmentId: dto.departmentId,
      module: dto.module,
      patientId: dto.patientId,
      soldByIdentityId: dto.soldByIdentityId,
      soldByMembershipId: dto.soldByMembershipId,
      cashierIdentityId: dto.cashierIdentityId,
      factureId: dto.factureId,
      reference: dto.reference ?? this.generateReference(),
      currency: dto.currency ?? 'CDF',
      grossAmount,
      discountAmount,
      netAmount,
      costAmount,
      marginAmount,
      paymentMethod: dto.paymentMethod,
      status: SalesStatus.CONFIRMED,
      selfCashout:
        Boolean(dto.cashierIdentityId) &&
        dto.cashierIdentityId === dto.soldByIdentityId,
      occurredAt: dto.occurredAt ?? new Date(),
      correlationId: dto.correlationId,
      lines: lines as SalesTransactionLine[],
    });

    const saved = await this.saleRepo.save(entity);

    if (saved.selfCashout) {
      this.logger.warn(
        `[AUDIT] self_cashout détecté sur la vente ${saved.reference} (identity ${saved.soldByIdentityId})`,
      );
    }

    if (this.auditService) {
      try {
        await this.auditService.logAsync({
          action: AuditAction.CREATE,
          resourceType: AuditResourceType.FACTURE,
          resourceId: saved.id,
          identityId: dto.soldByIdentityId,
          endpoint: '/sales/record',
          httpMethod: 'POST',
          containsSensitiveData: true,
          metadata: {
            reference: saved.reference,
            module: saved.module,
            patientId: saved.patientId,
            netAmount: saved.netAmount,
            currency: saved.currency,
            selfCashout: saved.selfCashout,
          },
        });
      } catch (error) {
        this.logger.warn(
          `Audit vente échoué: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return saved;
  }

  /**
   * Projette une vente en masquant les données financières si l'acteur
   * n'a pas la visibilité financière.
   */
  toView(
    transaction: SalesTransaction,
    canViewFinance: boolean,
  ): SalesTraceView {
    return {
      id: transaction.id,
      reference: transaction.reference,
      module: transaction.module,
      patientId: transaction.patientId,
      soldByIdentityId: transaction.soldByIdentityId,
      cashierIdentityId: transaction.cashierIdentityId,
      currency: transaction.currency,
      grossAmount: Number(transaction.grossAmount),
      discountAmount: Number(transaction.discountAmount),
      netAmount: Number(transaction.netAmount),
      paymentMethod: transaction.paymentMethod,
      status: transaction.status,
      selfCashout: transaction.selfCashout,
      occurredAt: transaction.occurredAt,
      costAmount: canViewFinance ? optionalNumber(transaction.costAmount) : null,
      marginAmount: canViewFinance ? optionalNumber(transaction.marginAmount) : null,
      lines: (transaction.lines ?? []).map((l) => ({
        itemType: l.itemType,
        itemId: l.itemId,
        itemCode: l.itemCode,
        itemLabel: l.itemLabel,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        unitCost: canViewFinance ? optionalNumber(l.unitCost) : null,
        totalAmount: Number(l.totalAmount),
      })),
    };
  }

  async findByReference(
    structureId: string,
    reference: string,
  ): Promise<SalesTransaction | null> {
    return this.saleRepo.findOne({
      where: { structureId, reference },
      relations: ['lines'],
    });
  }

  async listByPatient(
    structureId: string,
    patientId: number,
  ): Promise<SalesTransaction[]> {
    return this.saleRepo.find({
      where: { structureId, patientId },
      relations: ['lines'],
      order: { occurredAt: 'DESC' },
      take: 200,
    });
  }

  async listBySeller(
    structureId: string,
    soldByIdentityId: string,
  ): Promise<SalesTransaction[]> {
    return this.saleRepo.find({
      where: { structureId, soldByIdentityId },
      relations: ['lines'],
      order: { occurredAt: 'DESC' },
      take: 200,
    });
  }

  private generateReference(): string {
    const stamp = Date.now().toString(36).toUpperCase();
    const rand = randomInt(1000, 9999);
    return `ST-${stamp}-${rand}`;
  }
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function optionalNumber(value?: number | null): number | undefined {
  return value == null ? undefined : Number(value);
}
