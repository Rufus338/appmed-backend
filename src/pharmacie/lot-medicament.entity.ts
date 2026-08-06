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

  @Column({ length: 100, name: 'numero_lot' })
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

  @Column({ type: 'int', name: 'quantite_initiale' })
  quantiteInitiale!: number;

  @Column({ type: 'int', name: 'quantite_disponible' })
  quantiteDisponible!: number;

  @Column({ type: 'date', name: 'date_peremption' })
  datePeremption!: Date;

  @Column({ type: 'date', name: 'date_reception' })
  dateReception!: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true, name: 'prix_achat_unitaire' })
  prixAchatUnitaire?: number;

  @Column({ length: 100, nullable: true, name: 'fournisseur' })
  fournisseur?: string;

  @Column({ type: 'varchar', length: 20, default: StatutLot.ACTIF, name: 'statut' })
  statut!: StatutLot;

  @Column({ type: 'text', nullable: true, name: 'motif_rappel' })
  motifRappel?: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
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
