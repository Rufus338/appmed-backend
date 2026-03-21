import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('developer_audit_logs')
@Index(['action', 'createdAt'])
@Index(['targetType', 'targetId'])
export class DeveloperAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId?: string;

  @Column({ length: 120 })
  action!: string;

  @Column({ name: 'target_type', length: 80 })
  targetType!: string;

  @Column({ name: 'target_id', length: 100, nullable: true })
  targetId?: string;

  @Column({ name: 'ip_address', type: 'text', nullable: true })
  ipAddress?: string;

  @Column({ name: 'trace_id', length: 64, nullable: true })
  traceId?: string;

  @Column({ type: 'jsonb', nullable: true })
  metadata?: Record<string, any>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
