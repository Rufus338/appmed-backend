// src/deployment/entities/deployment-license.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeploymentLicenseType {
  ENTERPRISE_ON_PREMISE = 'ENTERPRISE_ON_PREMISE',
  SITE = 'SITE',
  TRIAL = 'TRIAL',
}

export enum DeploymentLicenseStatus {
  ACTIVE = 'ACTIVE',
  SUPERSEDED = 'SUPERSEDED',
  EXPIRED = 'EXPIRED',
  REVOKED = 'REVOKED',
  INVALID = 'INVALID',
  CLOCK_ANOMALY = 'CLOCK_ANOMALY',
}

export interface LicenseFeatures {
  patients?: boolean;
  consultations?: boolean;
  hospitalizations?: boolean;
  pharmacy?: boolean;
  messaging?: boolean;
  schedule?: boolean;
  reports?: boolean;
  [feature: string]: boolean | undefined;
}

export interface LicenseLimits {
  staff?: number;
  patients?: number;
  consultations?: number;
  hospitalizations?: number;
  surgeries?: number;
  followups?: number;
  [module: string]: number | undefined;
}

export interface LicenseAiEntitlement {
  enabled: boolean;
  includedRequests?: number | null;
  monthlyBudgetUsd?: number | null;
  overageAllowed?: boolean;
  modules?: string[];
  [key: string]: unknown;
}

@Entity('deployment_license')
@Index('IDX_DEPLOYMENT_LICENSE_INSTALLATION', ['installationId'])
@Index('IDX_DEPLOYMENT_LICENSE_STATUS', ['status'])
@Index('IDX_DEPLOYMENT_LICENSE_EXPIRES', ['expiresAt'])
@Index('IDX_DEPLOYMENT_LICENSE_GENERATION', [
  'installationId',
  'licenseGeneration',
])
export class DeploymentLicense {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({
    name: 'license_id',
    type: 'varchar',
    length: 100,
    unique: true,
  })
  licenseId!: string;

  @Column({ name: 'key_id', type: 'varchar', length: 100 })
  keyId!: string;

  @Column({ name: 'license_type', type: 'varchar', length: 40 })
  licenseType!: DeploymentLicenseType;

  @Column({ name: 'edition', type: 'varchar', length: 60, nullable: true })
  edition?: string | null;

  @Column({
    name: 'structure_public_id',
    type: 'uuid',
    nullable: true,
  })
  structurePublicId?: string | null;

  @Column({ name: 'installation_id', type: 'uuid' })
  installationId!: string;

  @Column({
    name: 'install_fingerprint',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  installFingerprint?: string | null;

  @Column({
    name: 'deployment_mode',
    type: 'varchar',
    length: 20,
    default: 'ON_PREMISE',
  })
  deploymentMode!: string;

  @Column({ name: 'issued_at', type: 'timestamptz' })
  issuedAt!: Date;

  @Column({ name: 'not_before', type: 'timestamptz' })
  notBefore!: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'grace_period_days', type: 'int', default: 30 })
  gracePeriodDays!: number;

  @Column({ name: 'license_generation', type: 'int', default: 1 })
  licenseGeneration!: number;

  @Column({ name: 'features', type: 'jsonb', nullable: true })
  features?: LicenseFeatures | null;

  @Column({ name: 'limits', type: 'jsonb', nullable: true })
  limits?: LicenseLimits | null;

  @Column({ name: 'ai_entitlement', type: 'jsonb', nullable: true })
  aiEntitlement?: LicenseAiEntitlement | null;

  @Column({ name: 'payload_raw', type: 'text' })
  payloadRaw!: string;

  @Column({ name: 'signature', type: 'text' })
  signature!: string;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: DeploymentLicenseStatus.ACTIVE,
  })
  status!: DeploymentLicenseStatus;

  @Column({ name: 'activated_at', type: 'timestamptz', nullable: true })
  activatedAt?: Date | null;

  @Column({ name: 'last_validated_at', type: 'timestamptz', nullable: true })
  lastValidatedAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
