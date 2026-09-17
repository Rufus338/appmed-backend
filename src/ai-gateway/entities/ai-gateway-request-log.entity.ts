// src/ai-gateway/entities/ai-gateway-request-log.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export enum AiGatewayRequestStatus {
  SUCCESS = 'SUCCESS',
  DENIED = 'DENIED',
  ERROR = 'ERROR',
}

@Entity('ai_gateway_request_log')
@Index('IDX_AI_GATEWAY_LOG_INSTALLATION', ['installationId'])
@Index('IDX_AI_GATEWAY_LOG_STATUS', ['status'])
@Index('IDX_AI_GATEWAY_LOG_CREATED', ['createdAt'])
export class AiGatewayRequestLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'installation_id', type: 'uuid' })
  installationId!: string;

  @Column({ name: 'user_id', type: 'int', nullable: true })
  userId?: number | null;

  @Column({ name: 'module', type: 'varchar', length: 30, nullable: true })
  module?: string | null;

  @Column({ name: 'model', type: 'varchar', length: 60, nullable: true })
  model?: string | null;

  @Column({ name: 'status', type: 'varchar', length: 20 })
  status!: AiGatewayRequestStatus;

  @Column({ name: 'tokens_used', type: 'int', nullable: true })
  tokensUsed?: number | null;

  @Column({ name: 'latency_ms', type: 'int', nullable: true })
  latencyMs?: number | null;

  @Column({ name: 'request_id', type: 'varchar', length: 100, nullable: true })
  requestId?: string | null;

  @Column({ name: 'error', type: 'varchar', length: 300, nullable: true })
  error?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
