import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { DeveloperEnvironment } from './api-key.entity';

@Entity('developer_api_logs')
@Index(['createdAt'])
@Index(['statusCode', 'createdAt'])
@Index(['endpoint', 'method'])
export class ApiLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 512 })
  endpoint!: string;

  @Column({ length: 12 })
  method!: string;

  @Column({ name: 'status_code', type: 'integer' })
  statusCode!: number;

  @Column({ name: 'latency_ms', type: 'integer' })
  latencyMs!: number;

  @Column({ name: 'trace_id', length: 64 })
  traceId!: string;

  @Column({ name: 'api_key_id', type: 'uuid', nullable: true })
  apiKeyId?: string;

  @Column({ name: 'ip_address', type: 'inet', nullable: true })
  ipAddress?: string;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent?: string;

  @Column({ name: 'request_body', type: 'jsonb', nullable: true })
  requestBody?: Record<string, any>;

  @Column({ name: 'response_body', type: 'jsonb', nullable: true })
  responseBody?: Record<string, any>;

  @Column({
    type: 'enum',
    enum: DeveloperEnvironment,
    default: DeveloperEnvironment.SANDBOX,
  })
  environment!: DeveloperEnvironment;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
