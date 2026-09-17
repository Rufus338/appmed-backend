// src/deployment/entities/ai-service-contract.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum AiServiceContractStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  EXPIRED = 'EXPIRED',
  UNKNOWN = 'UNKNOWN',
}

export enum AiProviderMode {
  CLOUD = 'CLOUD',
  LOCAL = 'LOCAL',
}

export enum AiServiceContractSource {
  LICENSE = 'LICENSE',
  HEARTBEAT = 'HEARTBEAT',
  MANUAL = 'MANUAL',
}

@Entity('ai_service_contract')
@Index('IDX_AI_SERVICE_CONTRACT_STATUS', ['status'])
export class AiServiceContract {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({
    name: 'installation_id',
    type: 'uuid',
    unique: true,
  })
  installationId!: string;

  @Column({
    name: 'status',
    type: 'varchar',
    length: 20,
    default: AiServiceContractStatus.UNKNOWN,
  })
  status!: AiServiceContractStatus;

  @Column({
    name: 'provider_mode',
    type: 'varchar',
    length: 20,
    default: AiProviderMode.CLOUD,
  })
  providerMode!: AiProviderMode;

  @Column({
    name: 'monthly_budget_usd',
    type: 'numeric',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  monthlyBudgetUsd?: number | null;

  @Column({
    name: 'included_requests',
    type: 'int',
    nullable: true,
  })
  includedRequests?: number | null;

  @Column({
    name: 'overage_allowed',
    type: 'boolean',
    default: false,
  })
  overageAllowed!: boolean;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @Column({ name: 'last_synced_at', type: 'timestamptz', nullable: true })
  lastSyncedAt?: Date | null;

  @Column({
    name: 'source',
    type: 'varchar',
    length: 20,
    default: AiServiceContractSource.LICENSE,
  })
  source!: AiServiceContractSource;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
