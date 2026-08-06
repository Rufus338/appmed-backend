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
import { Depot } from './depot.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';

export enum StatutTransfert {
  BROUILLON = 'BROUILLON',
  VALIDE = 'VALIDE',
  ANNULE = 'ANNULE',
}

/**
 * TransfertStock — Transfert de stock entre deux dépôts.
 *
 * Exemple : Pharmacie Centrale → Dépôt Urgences.
 * Chaque transfert a un dépôt source, un dépôt destination,
 * et une liste de lignes (médicament + lot + quantité).
 *
 * Le transfert est créé en BROUILLON, puis validé.
 * À la validation, les quantités sont décrémentées du dépôt source
 * et incrémentées dans le dépôt destination.
 */
@Entity('transfert_stock')
@Index('IDX_transfert_source', ['depotSource'])
@Index('IDX_transfert_dest', ['depotDestination'])
@Index('IDX_transfert_user_date', ['user', 'createdAt'])
export class TransfertStock {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Depot, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'depot_source_id' })
  depotSource!: Depot;

  @Column({ name: 'depot_source_id' })
  depotSourceId!: number;

  @ManyToOne(() => Depot, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'depot_destination_id' })
  depotDestination!: Depot;

  @Column({ name: 'depot_destination_id' })
  depotDestinationId!: number;

  @Column({ type: 'date', name: 'date_transfert' })
  dateTransfert!: Date;

  @Column({ type: 'varchar', length: 20, default: StatutTransfert.BROUILLON, name: 'statut' })
  statut!: StatutTransfert;

  @Column({ type: 'text', nullable: true, name: 'notes' })
  notes?: string;

  @Column({ type: 'uuid', name: 'cree_par_membership_id', nullable: true })
  creeParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cree_par_membership_id' })
  creeParMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'valide_par_membership_id', nullable: true })
  valideParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'valide_par_membership_id' })
  valideParMembership?: StaffMembership;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}
