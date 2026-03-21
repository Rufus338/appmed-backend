import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('developer_webhooks')
@Index(['isActive'])
export class Webhook {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ length: 120 })
  name!: string;

  @Column({ length: 2048 })
  url!: string;

  @Column({ name: 'secret_preview', length: 64, nullable: true })
  secretPreview?: string;

  @Column({ name: 'secret_hash', length: 128 })
  secretHash!: string;

  @Column({ name: 'signing_secret', type: 'text' })
  signingSecret!: string;

  @Column({
    name: 'subscribed_events',
    type: 'text',
    array: true,
    default: '{}',
  })
  subscribedEvents!: string[];

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @Column({ name: 'max_retries', default: 8 })
  maxRetries!: number;

  @Column({ name: 'timeout_ms', default: 10000 })
  timeoutMs!: number;

  @Column({ name: 'created_by', type: 'uuid', nullable: true })
  createdBy?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
