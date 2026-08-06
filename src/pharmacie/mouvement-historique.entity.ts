import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { Medicament } from './medicament.entity';
import { LotMedicament } from './lot-medicament.entity';
import { Depot } from './depot.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';

export enum TypeMouvement {
  ENTREE = 'ENTREE',
  SORTIE = 'SORTIE',
  TRANSFERT = 'TRANSFERT',
  AJUSTEMENT = 'AJUSTEMENT',
  INVENTAIRE = 'INVENTAIRE',
  PEREMPTION = 'PEREMPTION',
  RAPPEL = 'RAPPEL',
}

/**
 * MouvementStockHistorique — Audit trail de tous les mouvements de stock.
 *
 * Chaque opération (entrée, sortie, transfert, ajustement...) génère
 * une ligne d'historique. Aucune suppression possible : uniquement des insertions.
 *
 * Permet la traçabilité réglementaire complète.
 */
@Entity('mouvement_stock_historique')
@Index('IDX_mvt_medicament_date', ['medicament', 'createdAt'])
@Index('IDX_mvt_depot_date', ['depot', 'createdAt'])
@Index('IDX_mvt_user_date', ['user', 'createdAt'])
export class MouvementStockHistorique {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 30 })
  type!: TypeMouvement;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @ManyToOne(() => LotMedicament, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lot_id' })
  lot?: LotMedicament;

  @Column({ name: 'lot_id', nullable: true })
  lotId?: number;

  @ManyToOne(() => Depot, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'depot_id' })
  depot!: Depot;

  @Column({ name: 'depot_id' })
  depotId!: number;

  @Column({ type: 'int', name: 'quantite_avant' })
  quantiteAvant!: number;

  @Column({ type: 'int', name: 'quantite_apres' })
  quantiteApres!: number;

  @Column({ type: 'int', name: 'quantite_mouvement' })
  quantiteMouvement!: number;

  @Column({ type: 'text', nullable: true, name: 'motif' })
  motif?: string;

  @Column({ type: 'uuid', name: 'effectue_par_membership_id', nullable: true })
  effectueParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'effectue_par_membership_id' })
  effectueParMembership?: StaffMembership;

  @Column({ length: 50, nullable: true, name: 'adresse_ip' })
  adresseIP?: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
