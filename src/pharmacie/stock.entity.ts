import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
  JoinColumn,
  Check,
} from 'typeorm';
import { Medicament } from './medicament.entity';
import { Depot } from './depot.entity';
import { User } from '../user/user.entity';

@Entity('stock')
@Unique('UQ_stock_medicament_user', ['medicament', 'user'])
@Index('IDX_stock_user_quantite', ['user', 'quantiteDisponible'])
@Index('IDX_stock_depot', ['depot'])
export class Stock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  // Phase 1 — Dépôt (multi-site). NULL = comportement legacy (stock global).
  @ManyToOne(() => Depot, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'depot_id' })
  depot?: Depot;

  @Column({ name: 'depot_id', nullable: true })
  depotId?: number;

  // Quantités
  @Column({ type: 'int', default: 0 })
  quantiteDisponible!: number;

  @Column({ type: 'int', default: 0 })
  quantiteReservee!: number;

  @Column({ type: 'int', default: 0 })
  quantiteEnCommande!: number;

  // Seuils d'alerte
  @Column({ type: 'int', nullable: true })
  seuilMinimum?: number;

  @Column({ type: 'int', nullable: true })
  seuilMaximum?: number;

  // Localisation
  @Column({ length: 100, nullable: true })
  emplacement?: string;

  // ⚠️ Legacy — conservé pour compatibilité arrière (Phase 1+)
  @Column({ length: 50, nullable: true })
  lot?: string;

  @Column({ type: 'date', nullable: true })
  datePeremption?: Date;

  // Prix
  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixUnitaire?: number;

  // ✅ Devise du prix
  @Column({ type: 'varchar', length: 10, default: 'FC' })
  currency!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Méthodes métier
  getQuantiteTotale(): number {
    return this.quantiteDisponible + this.quantiteReservee;
  }

  isStockFaible(): boolean {
    if (this.seuilMinimum == null) {
      return false;
    }
    return this.quantiteDisponible <= this.seuilMinimum;
  }

  peutReserver(quantite: number): boolean {
    return this.quantiteDisponible >= quantite;
  }
}

