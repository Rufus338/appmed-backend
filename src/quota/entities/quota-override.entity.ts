import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { QuotaModuleType } from "../quota.types";

@Entity('quota_overrides')
@Index('IDX_QUOTA_OVERRIDE_USER_MODULE', ['userId', 'module'], { unique: true })
export class QuotaOverride {
  @PrimaryGeneratedColumn()
  declare id: number;

  @Index('IDX_QUOTA_OVERRIDE_USER')
  @Column({ name: 'user_id', type: 'int' })
  declare userId: number;

  @Column({
    type: 'enum',
    enum: QuotaModuleType,
    name: 'module',
  })
  declare module: QuotaModuleType;

  @Column({ name: 'override_limit', type: 'int' })
  declare overrideLimit: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  declare isActive: boolean;

  @Column({ name: 'reason', type: 'varchar', length: 255, nullable: true })
  declare reason: string | null;

  @Column({ name: 'expires_at', type: 'timestamp', nullable: true })
  declare expiresAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  declare createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  declare updatedAt: Date;
}
