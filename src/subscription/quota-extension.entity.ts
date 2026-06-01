// src/subscription/quota-extension.entity.ts
// Entity pour les add-ons IA (extensions de quota)
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { User } from '../user/user.entity';

@Entity('subscription_quota_extension')
@Index('IDX_QUOTA_EXTENSION_USER', ['userId'])
@Index('IDX_QUOTA_EXTENSION_EXPIRES', ['expiresAt'])
export class QuotaExtension {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({
    name: 'requests_total',
    type: 'int',
    default: 100, // 100 requêtes pour 5$
  })
  requestsTotal!: number;

  @Column({
    name: 'requests_used',
    type: 'int',
    default: 0,
  })
  requestsUsed!: number;

  @Column({
    name: 'price_paid',
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 5.0, // Prix standard = 5$
  })
  pricePaid!: number;

  @Column({
    name: 'expires_at',
    type: 'date', // Fin du mois courant
  })
  expiresAt!: Date;

  @Column({
    name: 'is_active',
    type: 'boolean',
    default: true,
  })
  isActive!: boolean; // false si expiré ou annulé

  @CreateDateColumn({
    name: 'purchased_at',
  })
  purchasedAt!: Date;

  @UpdateDateColumn({
    name: 'updated_at',
  })
  updatedAt!: Date;

  /**
   * Obtenir le nombre de requêtes restantes
   */
  getRequestsRemaining(): number {
    return Math.max(0, this.requestsTotal - this.requestsUsed);
  }

  /**
   * Vérifier si l'extension est expirée
   */
  isExpired(): boolean {
    return new Date() > this.expiresAt;
  }

  /**
   * Obtenir le pourcentage d'utilisation
   */
  getUsagePercent(): number {
    if (this.requestsTotal === 0) return 100;
    return Math.round((this.requestsUsed / this.requestsTotal) * 100);
  }

  /**
   * Vérifier si on approche la limite (90%)
   */
  isApproachingLimit(): boolean {
    return this.getUsagePercent() >= 90;
  }

  /**
   * Utiliser une requête
   */
  useRequest(): boolean {
    if (this.requestsUsed < this.requestsTotal && this.isActive && !this.isExpired()) {
      this.requestsUsed++;
      return true;
    }
    return false;
  }
}
