// src/subscription/quota-usage.entity.ts
// Entity pour tracker l'utilisation mensuelle des quotas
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
import { SubscriptionPlan } from './subscription-plan.entity';

@Entity('subscription_quota_usage')
@Index('IDX_QUOTA_USAGE_USER', ['userId'])
@Index('IDX_QUOTA_USAGE_PERIOD', ['month', 'year'])
@Unique('UQ_QUOTA_USAGE_USER_PERIOD', ['userId', 'month', 'year'])
export class QuotaUsage {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => SubscriptionPlan, { nullable: true })
  @JoinColumn({ name: 'plan_id' })
  plan!: SubscriptionPlan | null;

  @Column({ name: 'plan_id', nullable: true })
  planId!: number | null;

  @Column({
    name: 'month',
    type: 'int',
  })
  month!: number; // 1-12

  @Column({
    name: 'year',
    type: 'int',
  })
  year!: number; // YYYY

  // Consommation mensuelle
  @Column({
    name: 'used_staff',
    type: 'int',
    default: 0,
  })
  usedStaff!: number;

  @Column({
    name: 'used_patients',
    type: 'int',
    default: 0,
  })
  usedPatients!: number;

  @Column({
    name: 'used_consultations',
    type: 'int',
    default: 0,
  })
  usedConsultations!: number;

  @Column({
    name: 'used_ia_consultation',
    type: 'int',
    default: 0,
  })
  usedIaConsultation!: number;

  @Column({
    name: 'used_hospitalizations',
    type: 'int',
    default: 0,
  })
  usedHospitalizations!: number;

  @Column({
    name: 'used_ia_hospitalisation',
    type: 'int',
    default: 0,
  })
  usedIaHospitalisation!: number;

  @CreateDateColumn({
    name: 'created_at',
  })
  createdAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
  })
  updatedAt!: Date;

  /**
   * Incrémenter un compteur d'utilisation
   */
  incrementUsage(type: keyof Omit<this, 'id' | 'user' | 'userId' | 'plan' | 'planId' | 'month' | 'year' | 'createdAt' | 'updatedAt'>): void {
    if (type === 'usedStaff') this.usedStaff++;
    else if (type === 'usedPatients') this.usedPatients++;
    else if (type === 'usedConsultations') this.usedConsultations++;
    else if (type === 'usedIaConsultation') this.usedIaConsultation++;
    else if (type === 'usedHospitalizations') this.usedHospitalizations++;
    else if (type === 'usedIaHospitalisation') this.usedIaHospitalisation++;
  }

  /**
   * Obtenir l'utilisation d'une catégorie
   */
  getUsage(type: 'staff' | 'patients' | 'consultations' | 'ia_consultation' | 'hospitalizations' | 'ia_hospitalisation'): number {
    switch (type) {
      case 'staff':
        return this.usedStaff;
      case 'patients':
        return this.usedPatients;
      case 'consultations':
        return this.usedConsultations;
      case 'ia_consultation':
        return this.usedIaConsultation;
      case 'hospitalizations':
        return this.usedHospitalizations;
      case 'ia_hospitalisation':
        return this.usedIaHospitalisation;
      default:
        return 0;
    }
  }
}
