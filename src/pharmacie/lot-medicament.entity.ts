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
import { Medicament } from './medicament.entity';
import { Depot } from './depot.entity';
import { User } from '../user/user.entity';

export enum StatutLot {
  ACTIF = 'ACTIF',
  EPUISE = 'EPUISE',
  RAPPELE = 'RAPPELE',
  PERIME = 'PERIME',
}

/**
 * LotMedicament — Traçabilité réglementaire des lots de médicaments.
 *
 * Un lot = une réception physique de médicament avec :
 * - un numéro de lot unique
 * - une date de péremption
 * - une quantité disponible (décrémentée à chaque dispensation)
 *
 * Le FEFO (First Expired First Out) est implémenté dans LotService.
 */
@Entity('lot_medicament')
@Index('IDX_lot_numero', ['numeroLot'])
@Index('IDX_lot_peremption', ['datePeremption'])
@Index('IDX_lot_medicament', ['medicament'])
@Index('IDX_lot_depot', ['depot'])
export class LotMedicament {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ length: 100 })
  numeroLot!: string;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @ManyToOne(() => Depot, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'depot_id' })
  depot!: Depot;

  @Column({ name: 'depot_id' })
  depotId!: number;

  @Column({ type: 'int' })
  quantiteInitiale!: number;

  @Column({ type: 'int' })
  quantiteDisponible!: number;

  @Column({ type: 'date' })
  datePeremption!: Date;

  @Column({ type: 'date' })
  dateReception!: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixAchatUnitaire?: number;

  @Column({ length: 100, nullable: true })
  fournisseur?: string;

  @Column({ type: 'varchar', length: 20, default: StatutLot.ACTIF })
  statut!: StatutLot;

  @Column({ type: 'text', nullable: true })
  motifRappel?: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // --- Méthodes métier ---

  estDisponible(): boolean {
    return this.statut === StatutLot.ACTIF && this.quantiteDisponible > 0;
  }

  estPerime(): boolean {
    return new Date(this.datePeremption) < new Date();
  }

  peutDispenser(quantite: number): boolean {
    return this.estDisponible() && this.quantiteDisponible >= quantite;
  }
}
