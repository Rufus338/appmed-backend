// src/license-authority/entities/installation-registry.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum InstallationStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  REVOKED = 'REVOKED',
}

export enum InstallationAiStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  EXPIRED = 'EXPIRED',
}

/** ✅ Intégrité du binaire installé (détection de build modifiée). */
export enum InstallationBuildStatus {
  TRUSTED = 'TRUSTED',
  MODIFIED = 'MODIFIED',
  UNKNOWN = 'UNKNOWN',
}

@Entity('installation_registry')
@Index('IDX_INSTALLATION_REGISTRY_STATUS', ['status'])
@Index('IDX_INSTALLATION_REGISTRY_STRUCTURE', ['structurePublicId'])
@Index('IDX_INSTALLATION_REGISTRY_AI_STATUS', ['aiStatus'])
export class InstallationRegistry {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'installation_id', type: 'uuid', unique: true })
  installationId!: string;

  @Column({ name: 'structure_public_id', type: 'uuid', nullable: true })
  structurePublicId?: string | null;

  @Column({
    name: 'install_fingerprint',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  installFingerprint?: string | null;

  @Column({ name: 'instance_name', type: 'varchar', length: 200, nullable: true })
  instanceName?: string | null;

  @Column({ name: 'contact_email', type: 'varchar', length: 200, nullable: true })
  contactEmail?: string | null;

  @Column({ name: 'credential_hash', type: 'varchar', length: 128 })
  credentialHash!: string;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: InstallationStatus.ACTIVE,
  })
  status!: InstallationStatus;

  @Column({ name: 'license_generation', type: 'int', default: 0 })
  licenseGeneration!: number;

  @Column({
    name: 'last_license_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  lastLicenseId?: string | null;

  @Column({
    name: 'pending_license_file',
    type: 'text',
    nullable: true,
  })
  pendingLicenseFile?: string | null;

  @Column({
    name: 'ai_status',
    type: 'varchar',
    length: 20,
    default: InstallationAiStatus.SUSPENDED,
  })
  aiStatus!: InstallationAiStatus;

  @Column({
    name: 'ai_provider_mode',
    type: 'varchar',
    length: 20,
    default: 'CLOUD',
  })
  aiProviderMode!: string;

  @Column({ name: 'ai_included_requests', type: 'int', nullable: true })
  aiIncludedRequests?: number | null;

  @Column({
    name: 'ai_monthly_budget_usd',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  aiMonthlyBudgetUsd?: number | null;

  @Column({ name: 'ai_overage_allowed', type: 'boolean', default: false })
  aiOverageAllowed!: boolean;

  @Column({ name: 'ai_expires_at', type: 'timestamptz', nullable: true })
  aiExpiresAt?: Date | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt?: Date | null;

  @Column({ name: 'app_version', type: 'varchar', length: 40, nullable: true })
  appVersion?: string | null;

  @Column({
    name: 'build_fingerprint',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  buildFingerprint?: string | null;

  @Column({
    name: 'build_status',
    type: 'varchar',
    length: 20,
    default: InstallationBuildStatus.UNKNOWN,
  })
  buildStatus!: InstallationBuildStatus;

  @Column({ name: 'build_reported_at', type: 'timestamptz', nullable: true })
  buildReportedAt?: Date | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
