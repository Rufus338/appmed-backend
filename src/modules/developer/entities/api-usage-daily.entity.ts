import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { DeveloperEnvironment } from './api-key.entity';

@Entity('developer_api_usage_daily')
@Index(['date', 'apiKeyId', 'environment'], { unique: true })
export class ApiUsageDaily {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'date' })
  date!: string;

  @Column({ name: 'api_key_id', type: 'uuid', nullable: true })
  apiKeyId?: string;

  @Column({
    type: 'enum',
    enum: DeveloperEnvironment,
    default: DeveloperEnvironment.SANDBOX,
  })
  environment!: DeveloperEnvironment;

  @Column({ name: 'total_requests', type: 'bigint', default: 0 })
  totalRequests!: number;

  @Column({ name: 'error_count', type: 'bigint', default: 0 })
  errorCount!: number;

  @Column({ name: 'total_latency_ms', type: 'bigint', default: 0 })
  totalLatencyMs!: number;

  @Column({ name: 'average_latency_ms', type: 'float', default: 0 })
  averageLatencyMs!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
