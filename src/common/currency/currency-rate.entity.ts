import { Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn, Index, ManyToOne, JoinColumn, CreateDateColumn } from 'typeorm';
import { User } from '../../user/user.entity';

@Entity('currency_rates')
@Index(['userId', 'baseCurrency', 'targetCurrency'], { unique: true }) // ✅ UNIQUE par structure + paire de devises
@Index(['userId', 'isActive']) // Index pour les requêtes fréquentes
export class CurrencyRate {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ Chaque structure (hôpital) a ses propres taux
  @Column({ name: 'user_id', type: 'int' })
  userId!: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'base_currency', type: 'varchar', length: 10, default: 'FC' })
  baseCurrency!: string;

  @Column({ name: 'target_currency', type: 'varchar', length: 10 })
  targetCurrency!: string;

  @Column({ type: 'decimal', precision: 18, scale: 6 })
  rate!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  // ✅ Qui a fait la dernière modification
  @Column({ name: 'updated_by_staff_id', type: 'int', nullable: true })
  updatedByStaffId?: number;
}

