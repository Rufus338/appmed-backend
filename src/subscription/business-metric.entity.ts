import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export enum BusinessMetricEvent {
  QUOTA_REACHED = 'QUOTA_REACHED',
  WHATSAPP_CLICK = 'WHATSAPP_CLICK',
  SUBSCRIPTION_EXPIRED = 'SUBSCRIPTION_EXPIRED',
  SUBSCRIPTION_RENEWED = 'SUBSCRIPTION_RENEWED',
  MODULE_USED = 'MODULE_USED',
  EXPIRY_WARNING_7 = 'EXPIRY_WARNING_7',
  EXPIRY_WARNING_3 = 'EXPIRY_WARNING_3',
  EXPIRY_WARNING_1 = 'EXPIRY_WARNING_1',
}

@Entity('business_metrics')
@Index('IDX_BUSINESS_METRICS_EVENT_CREATED_AT', ['event', 'createdAt'])
@Index('IDX_BUSINESS_METRICS_USER_CREATED_AT', ['userId', 'createdAt'])
export class BusinessMetric {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @Column({ type: 'varchar', length: 64 })
  event!: BusinessMetricEvent;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
