// src/deployment/entities/ai-usage-log.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum AiUsageModule {
  IA_CONSULTATIONS = 'IA_CONSULTATIONS',
  IA_FOLLOWUPS = 'IA_FOLLOWUPS',
}

export enum AiUsageStatus {
  SUCCESS = 'SUCCESS',
  DENIED = 'DENIED',
  ERROR = 'ERROR',
}

@Entity('ai_usage_log')
@Index('IDX_AI_USAGE_LOG_INSTALLATION', ['installationId'])
@Index('IDX_AI_USAGE_LOG_USER', ['userId'])
@Index('IDX_AI_USAGE_LOG_MODULE', ['module'])
@Index('IDX_AI_USAGE_LOG_CREATED', ['createdAt'])
export class AiUsageLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({
    name: 'installation_id',
    type: 'uuid',
    nullable: true,
  })
  installationId?: string | null;

  @Column({ name: 'user_id', type: 'int', nullable: true })
  userId?: number | null;

  @Column({ name: 'module', type: 'varchar', length: 30 })
  module!: AiUsageModule;

  @Column({
    name: 'request_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  requestId?: string | null;

  @Column({ name: 'status', type: 'varchar', length: 20 })
  status!: AiUsageStatus;

  @Column({ name: 'tokens_used', type: 'int', nullable: true })
  tokensUsed?: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
