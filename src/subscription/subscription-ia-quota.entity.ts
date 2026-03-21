// src/subscription/subscription-ia-quota.entity.ts
// Entité pour tracker l'usage mensuel des quotas IA par structure
// Dépendances: TypeORM, User entity
// Comment tester: Tests d'intégration avec repository + logique de période

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  Unique,
} from 'typeorm';
import { User } from '../user/user.entity';

export type IaQuotaType = 'consultation' | 'followup';

@Entity('subscription_ia_quota')
@Index('IDX_SUBSCRIPTION_IA_QUOTA_USER', ['userId'])
@Index('IDX_SUBSCRIPTION_IA_QUOTA_PERIOD', ['periodMonth'])
@Unique('UQ_SUBSCRIPTION_IA_QUOTA_USER_PERIOD_TYPE', [
  'userId',
  'periodMonth',
  'quotaType',
])
export class SubscriptionIaQuota {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'period_month', type: 'varchar', length: 7 })
  periodMonth!: string; // Format YYYY-MM

  @Column({
    name: 'quota_type',
    type: 'varchar',
    length: 20,
    default: 'consultation',
  })
  quotaType!: IaQuotaType; // 'consultation' | 'followup'

  @Column({ name: 'used_calls', type: 'int', default: 0 })
  usedCalls!: number;

  @Column({ name: 'quota_limit', type: 'int' })
  quotaLimit!: number; // -1 pour illimité

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  /**
   * Vérifier si le quota est dépassé
   */
  isQuotaExceeded(): boolean {
    if (this.quotaLimit === -1) return false;
    return this.usedCalls >= this.quotaLimit;
  }

  /**
   * Calculer le pourcentage d'utilisation
   */
  getUsagePercent(): number {
    if (this.quotaLimit === -1) return 0;
    return Math.min(100, Math.round((this.usedCalls / this.quotaLimit) * 100));
  }

  /**
   * Vérifier si on approche de la limite (80%)
   */
  isApproachingLimit(): boolean {
    return this.getUsagePercent() >= 80;
  }
}
