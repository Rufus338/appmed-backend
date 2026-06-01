// src/subscription/plan-history.entity.ts
// Entity pour logger les modifications de plan d'abonnement
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';
import { SubscriptionPlan } from './subscription-plan.entity';

export enum PlanChangeReason {
  MANUAL_UPGRADE = 'manual_upgrade',
  MANUAL_DOWNGRADE = 'manual_downgrade',
  AUTO_RENEWAL = 'auto_renewal',
  TRIAL_ENDED = 'trial_ended',
  CANCEL = 'cancel',
  ADMIN_ACTION = 'admin_action',
  SYSTEM = 'system',
}

@Entity('subscription_plan_history')
@Index('IDX_PLAN_HISTORY_USER', ['userId'])
@Index('IDX_PLAN_HISTORY_DATE', ['createdAt'])
export class PlanHistory {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => SubscriptionPlan, { nullable: true })
  @JoinColumn({ name: 'previous_plan_id' })
  previousPlan!: SubscriptionPlan | null;

  @Column({ name: 'previous_plan_id', nullable: true })
  previousPlanId!: number | null;

  @ManyToOne(() => SubscriptionPlan, { nullable: true })
  @JoinColumn({ name: 'new_plan_id' })
  newPlan!: SubscriptionPlan | null;

  @Column({ name: 'new_plan_id', nullable: true })
  newPlanId!: number | null;

  @Column({
    name: 'reason',
    type: 'varchar',
    length: 50,
  })
  reason!: PlanChangeReason;

  @Column({
    name: 'notes',
    type: 'text',
    nullable: true,
  })
  notes!: string | null;

  @CreateDateColumn({
    name: 'created_at',
  })
  createdAt!: Date;
}
