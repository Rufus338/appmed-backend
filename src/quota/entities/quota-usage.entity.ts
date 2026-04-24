import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { QuotaModuleType } from "../quota.types";

@Entity('quota_usage')
@Index(
  'IDX_QUOTA_USAGE_USER_MODULE_PERIOD',
  ['userId', 'module', 'periodMonth'],
  {
    unique: true,
  },
)
export class QuotaUsage {
  @PrimaryGeneratedColumn()
  declare id: number;

  @Index('IDX_QUOTA_USAGE_USER')
  @Column({ name: 'user_id', type: 'int' })
  declare userId: number;

  @Column({
    type: 'enum',
    enum: QuotaModuleType,
    name: 'module',
  })
  declare module: QuotaModuleType;

  @Column({ name: 'period_month', type: 'varchar', length: 7 })
  declare periodMonth: string;

  @Column({ name: 'used_count', type: 'int', default: 0 })
  declare usedCount: number;

  @Column({ name: 'quota_limit', type: 'int', nullable: true })
  declare quotaLimit: number | null;

  @Column({ name: 'daily_usage', type: 'simple-json', nullable: true })
  declare dailyUsage: Record<string, number> | null;

  @Column({ name: 'last_increment_at', type: 'timestamp', nullable: true })
  declare lastIncrementAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  declare createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  declare updatedAt: Date;
}
