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
import { Depot } from './depot.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';

export enum TypeAlerte {
  STOCK_FAIBLE = 'STOCK_FAIBLE',
  PEREMPTION_PROCHAIN = 'PEREMPTION_PROCHAIN',
  RUPTURE = 'RUPTURE',
  LOT_RAPPELE = 'LOT_RAPPELE',
  ORDONNANCE_EN_ATTENTE = 'ORDONNANCE_EN_ATTENTE',
}

/**
 * AlerteStock — File d'alertes pharmacie.
 *
 * Générée automatiquement par AlertePharmacieService (scheduler ou événement).
 * Acquittée manuellement par un pharmacien.
 */
@Entity('alerte_stock')
@Index('IDX_alerte_user_acq', ['user', 'acquittee'])
@Index('IDX_alerte_type', ['type'])
export class AlerteStock {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'varchar', length: 30, name: 'type' })
  type!: TypeAlerte;

  @ManyToOne(() => Medicament, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medicament_id' })
  medicament!: Medicament;

  @Column({ name: 'medicament_id' })
  medicamentId!: number;

  @ManyToOne(() => Depot, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'depot_id' })
  depot?: Depot;

  @Column({ name: 'depot_id', nullable: true })
  depotId?: number;

  @Column({ type: 'text', name: 'message' })
  message!: string;

  @Column({ type: 'boolean', default: false, name: 'acquittee' })
  acquittee!: boolean;

  @Column({ type: 'uuid', name: 'acquittee_par_membership_id', nullable: true })
  acquitteeParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'acquittee_par_membership_id' })
  acquitteeParMembership?: StaffMembership;

  @Column({ type: 'timestamp', nullable: true, name: 'acquittee_a' })
  acquitteeA?: Date;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
