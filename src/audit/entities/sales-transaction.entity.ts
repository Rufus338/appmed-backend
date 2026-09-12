import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  OneToMany,
  Unique,
} from 'typeorm';
import { CatalogueDomain } from '../../staff/entities/membership-capability.entity';
import { SalesTransactionLine } from './sales-transaction-line.entity';

export enum PaymentMethod {
  CASH = 'CASH',
  CARD = 'CARD',
  MOBILE = 'MOBILE',
  INSURANCE = 'INSURANCE',
  TRANSFER = 'TRANSFER',
  OTHER = 'OTHER',
}

export enum SalesStatus {
  DRAFT = 'DRAFT',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  REFUNDED = 'REFUNDED',
}

/**
 * 🧾 SalesTransaction — trace d'une vente/encaissement.
 *
 * Répond à : qui a vendu/encaissé quoi, quand, à quel montant, pour quel patient.
 * Le coût et la marge ne sont jamais exposés aux rôles hors finance.
 */
@Entity('sales_transaction')
@Unique('UQ_sales_reference', ['structureId', 'reference'])
@Index('IDX_SALES_STRUCTURE_DATE', ['structureId', 'occurredAt'])
@Index('IDX_SALES_MODULE_DATE', ['module', 'occurredAt'])
@Index('IDX_SALES_PATIENT', ['patientId'])
@Index('IDX_SALES_SELLER', ['soldByIdentityId', 'occurredAt'])
export class SalesTransaction {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'structure_id' })
  structureId!: string;

  @Column({ type: 'integer', nullable: true, name: 'department_id' })
  departmentId?: number;

  @Column({ type: 'varchar', length: 30 })
  module!: CatalogueDomain;

  @Column({ type: 'integer', nullable: true, name: 'patient_id' })
  patientId?: number;

  @Column({ type: 'uuid', name: 'sold_by_identity_id' })
  soldByIdentityId!: string;

  @Column({ type: 'uuid', nullable: true, name: 'sold_by_membership_id' })
  soldByMembershipId?: string;

  @Column({ type: 'uuid', nullable: true, name: 'cashier_identity_id' })
  cashierIdentityId?: string;

  @Column({ type: 'integer', nullable: true, name: 'facture_id' })
  factureId?: number;

  @Column({ type: 'varchar', length: 100 })
  reference!: string;

  @Column({ type: 'varchar', length: 3, default: 'CDF' })
  currency!: string;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    name: 'gross_amount',
  })
  grossAmount!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    name: 'discount_amount',
  })
  discountAmount!: number;

  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    default: 0,
    name: 'net_amount',
  })
  netAmount!: number;

  /** Coût total — masqué hors finance. */
  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
    name: 'cost_amount',
  })
  costAmount?: number;

  /** Marge — masquée hors finance. */
  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
    name: 'margin_amount',
  })
  marginAmount?: number;

  @Column({ type: 'varchar', length: 20, nullable: true, name: 'payment_method' })
  paymentMethod?: PaymentMethod;

  @Column({ type: 'varchar', length: 20, default: SalesStatus.CONFIRMED })
  status!: SalesStatus;

  /** Un même agent a dispensé ET encaissé → contrôle a posteriori. */
  @Column({ type: 'boolean', default: false, name: 'self_cashout' })
  selfCashout!: boolean;

  @Column({ type: 'timestamp', name: 'occurred_at' })
  occurredAt!: Date;

  @Column({ type: 'varchar', length: 36, nullable: true, name: 'correlation_id' })
  correlationId?: string;

  @Column({ type: 'bigint', nullable: true, name: 'audit_log_id' })
  auditLogId?: number;

  @OneToMany(() => SalesTransactionLine, (line) => line.transaction, {
    cascade: true,
  })
  lines!: SalesTransactionLine[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}

