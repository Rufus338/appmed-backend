import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export enum DeveloperEnvironment {
  SANDBOX = 'sandbox',
  PRODUCTION = 'production',
}

@Entity('developer_api_keys')
@Index(['keyPrefix'], { unique: true })
@Index(['environment', 'isRevoked'])
export class ApiKey {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 120 })
  name!: string;

  @Column({ name: 'key_prefix', length: 30 })
  keyPrefix!: string;

  @Column({ name: 'key_hash', length: 128, unique: true })
  keyHash!: string;

  @Column({ name: 'last_four', length: 8 })
  lastFour!: string;

  @Column({ type: 'text', array: true, default: '{}' })
  scopes!: string[];

  @Column({
    type: 'enum',
    enum: DeveloperEnvironment,
    default: DeveloperEnvironment.SANDBOX,
  })
  environment!: DeveloperEnvironment;

  @Column({ name: 'allowed_ips', type: 'text', array: true, nullable: true })
  allowedIps?: string[];

  @Column({ name: 'is_revoked', default: false })
  isRevoked!: boolean;

  @Column({ name: 'revoked_at', type: 'timestamp', nullable: true })
  revokedAt?: Date;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  expiresAt?: Date;

  @Column({ name: 'last_used_at', type: 'timestamp', nullable: true })
  lastUsedAt?: Date;

  @Column({ name: 'usage_count', type: 'bigint', default: 0 })
  usageCount!: number;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
