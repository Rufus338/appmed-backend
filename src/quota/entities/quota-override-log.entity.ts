import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { QuotaModuleType } from '../quota.types';

@Entity('quota_override_logs')
export class QuotaOverrideLog {
  @PrimaryGeneratedColumn()
  declare id: number;

  @Index('IDX_QUOTA_OVERRIDE_LOG_USER')
  @Column({ name: 'user_id', type: 'int' })
  declare userId: number;

  @Column({
    type: 'enum',
    enum: QuotaModuleType,
    name: 'module',
  })
  declare module: QuotaModuleType;

  @Column({ name: 'old_limit', type: 'int', nullable: true })
  declare oldLimit: number | null;

  @Column({ name: 'new_limit', type: 'int' })
  declare newLimit: number;

  @Column({ name: 'reason', type: 'varchar', length: 255, nullable: true })
  declare reason: string | null;

  @Column({ name: 'changed_by', type: 'int', nullable: true })
  declare changedBy: number | null;

  @CreateDateColumn({ name: 'created_at' })
  declare createdAt: Date;
}
