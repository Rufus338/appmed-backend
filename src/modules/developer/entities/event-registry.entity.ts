import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('developer_event_registry')
@Index(['eventName'], { unique: true })
export class EventRegistry {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'event_name', length: 160 })
  eventName!: string;

  @Column({ length: 80 })
  domain!: string;

  @Column({ default: 1 })
  version!: number;

  @Column({ type: 'text' })
  description!: string;

  @Column({ name: 'payload_schema', type: 'jsonb' })
  payloadSchema!: Record<string, any>;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
