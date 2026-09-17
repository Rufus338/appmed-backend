import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { StaffMembership } from './staff-membership.entity';
import { RoleScope } from './membership-role.entity';

/**
 * 🗂️ Domaines de catalogue tarifé (RBAC/ABAC refonte v2).
 * Chaque domaine possède ses capacités de contenu / prix / finance.
 */
export enum CatalogueDomain {
  PHARMACY = 'PHARMACY',
  LAB = 'LAB',
  IMAGING = 'IMAGING',
  SURGERY = 'SURGERY',
  CONSULTATION = 'CONSULTATION',
  HOSPITALIZATION = 'HOSPITALIZATION',
  NURSING = 'NURSING',
  ADMIN_FEES = 'ADMIN_FEES',
}

/**
 * 🎚️ Capacités granulaires (habilitations) — indépendantes du rôle métier.
 *
 * Un rôle principal (ex. PHARMACIEN) peut recevoir des capacités bornées
 * (ex. CATALOG_WRITE_PHARMACY, PRICE_WRITE_PHARMACY) sans accéder aux
 * agrégats financiers globaux.
 */
export enum Capability {
  // 💳 Caisse
  CASH_RECEIVE = 'CASH_RECEIVE',
  CASH_REFUND = 'CASH_REFUND',

  // 💊 Pharmacie
  CATALOG_WRITE_PHARMACY = 'CATALOG_WRITE_PHARMACY',
  PRICE_WRITE_PHARMACY = 'PRICE_WRITE_PHARMACY',
  PRICE_COST_WRITE_PHARMACY = 'PRICE_COST_WRITE_PHARMACY',
  PRICE_APPROVE_PHARMACY = 'PRICE_APPROVE_PHARMACY',
  FINANCE_VIEW_PHARMACY = 'FINANCE_VIEW_PHARMACY',

  // 🔬 Laboratoire
  CATALOG_WRITE_LAB = 'CATALOG_WRITE_LAB',
  PRICE_WRITE_LAB = 'PRICE_WRITE_LAB',
  PRICE_APPROVE_LAB = 'PRICE_APPROVE_LAB',
  FINANCE_VIEW_LAB_IMAGING = 'FINANCE_VIEW_LAB_IMAGING',

  // 🩻 Imagerie
  CATALOG_WRITE_IMAGING = 'CATALOG_WRITE_IMAGING',
  PRICE_WRITE_IMAGING = 'PRICE_WRITE_IMAGING',

  // 🔪 Actes chirurgicaux
  CATALOG_WRITE_SURGERY = 'CATALOG_WRITE_SURGERY',
  PRICE_WRITE_SURGERY = 'PRICE_WRITE_SURGERY',
  PRICE_APPROVE_SURGERY = 'PRICE_APPROVE_SURGERY',
  FINANCE_VIEW_SURGERY = 'FINANCE_VIEW_SURGERY',

  // 📅 Autres catalogues tarifaires
  PRICE_WRITE_CONSULTATION = 'PRICE_WRITE_CONSULTATION',
  PRICE_WRITE_HOSPITALIZATION = 'PRICE_WRITE_HOSPITALIZATION',
  PRICE_WRITE_NURSING = 'PRICE_WRITE_NURSING',
  PRICE_WRITE_ADMIN_FEES = 'PRICE_WRITE_ADMIN_FEES',

  // 🖥️ Informatique / support technique (jamais clinique/financier)
  OBSERVABILITY_READ = 'OBSERVABILITY_READ',
  AUDIT_READ_TECHNICAL = 'AUDIT_READ_TECHNICAL',
  SESSION_MANAGE = 'SESSION_MANAGE',
  ACCOUNT_UNLOCK = 'ACCOUNT_UNLOCK',
  MFA_RESET = 'MFA_RESET',
  STAFF_PROVISION = 'STAFF_PROVISION',
  INTEGRATION_MANAGE = 'INTEGRATION_MANAGE',
  FEATURE_FLAG_MANAGE = 'FEATURE_FLAG_MANAGE',
  SYSTEM_CONFIG = 'SYSTEM_CONFIG',

  // 📊 Analytique (borné au tenant ; jamais de vue globale multi-hôpitaux)
  ANALYTICS_VIEW_AGGREGATE = 'ANALYTICS_VIEW_AGGREGATE',
  ANALYTICS_VIEW_FINANCIAL = 'ANALYTICS_VIEW_FINANCIAL',
  ANALYTICS_EXPLORE_DETAIL = 'ANALYTICS_EXPLORE_DETAIL',
  ANALYTICS_EXPORT_AGGREGATED = 'ANALYTICS_EXPORT_AGGREGATED',
  DIAGNOSIS_REVIEW = 'DIAGNOSIS_REVIEW',
  ATC_MAPPING_APPROVE = 'ATC_MAPPING_APPROVE',

  // 🔬 Recherche (études déclarées, pseudonymisées, auditées)
  RESEARCH_CREATE_STUDY = 'RESEARCH_CREATE_STUDY',
  RESEARCH_APPROVE_STUDY = 'RESEARCH_APPROVE_STUDY',
  RESEARCH_RUN_STUDY = 'RESEARCH_RUN_STUDY',
  RESEARCH_EXPORT_PSEUDONYMIZED = 'RESEARCH_EXPORT_PSEUDONYMIZED',
}

/**
 * 🔑 MembershipCapability - Habilitation bornée accordée à un membership.
 *
 * Règles :
 * - Scope (département) + dates + plafond de montant.
 * - Jamais de capacité donnant les agrégats financiers globaux.
 * - Toute attribution est traçable (grantedBy + reason) et auditable.
 */
@Entity('membership_capability')
@Index('IDX_CAPABILITY_MEMBERSHIP', ['membershipId'])
@Index('IDX_CAPABILITY_TYPE', ['capability'])
@Index('IDX_CAPABILITY_VALIDITY', ['validFrom', 'validTo'])
export class MembershipCapability {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'uuid', name: 'membership_id' })
  membershipId!: string;

  @ManyToOne(() => StaffMembership, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'membership_id' })
  membership!: StaffMembership;

  @Column({ type: 'varchar', length: 64 })
  capability!: Capability;

  @Column({ type: 'varchar', length: 20, default: RoleScope.DEPARTMENT })
  scope!: RoleScope;

  @Column({ type: 'integer', nullable: true, name: 'department_id' })
  departmentId?: number;

  /** Plafond par transaction (ex. caisse) */
  @Column({
    type: 'decimal',
    precision: 14,
    scale: 2,
    nullable: true,
    name: 'max_amount',
  })
  maxAmount?: number;

  @Column({ type: 'varchar', length: 3, nullable: true })
  currency?: string;

  @Column({ type: 'timestamp', name: 'valid_from' })
  validFrom!: Date;

  @Column({ type: 'timestamp', nullable: true, name: 'valid_to' })
  validTo?: Date;

  @Column({ type: 'uuid', name: 'granted_by' })
  grantedBy!: string;

  @Column({ type: 'text', nullable: true })
  reason?: string;

  @Column({ type: 'boolean', default: false, name: 'is_revoked' })
  isRevoked!: boolean;

  @Column({ type: 'uuid', nullable: true, name: 'revoked_by' })
  revokedBy?: string;

  @Column({ type: 'timestamp', nullable: true, name: 'revoked_at' })
  revokedAt?: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  isCurrentlyActive(): boolean {
    if (this.isRevoked) return false;
    const now = new Date();
    return this.validFrom <= now && (!this.validTo || this.validTo > now);
  }
}

