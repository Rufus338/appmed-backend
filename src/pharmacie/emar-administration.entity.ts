import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, Index, JoinColumn } from 'typeorm';
import { Dispensation } from './dispensation.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';

export enum StatutAdministration {
  PLANIFIEE = 'PLANIFIEE',
  ADMINISTREE = 'ADMINISTREE',
  REFUSEE = 'REFUSEE',
  OMISE = 'OMISE',
  RETARD = 'RETARD',
}

/**
 * EMAR — Electronic Medication Administration Record.
 *
 * Enregistre chaque administration de médicament au patient.
 * Vérifie les "5B" : Bon patient, Bon médicament, Bonne dose, Bonne voie, Bon moment.
 */
@Entity('emar_administration')
@Index('IDX_emar_dispensation', ['dispensation'])
@Index('IDX_emar_date', ['dateAdministration'])
export class EmarAdministration {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Dispensation, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'dispensation_id' })
  dispensation!: Dispensation;

  @Column({ name: 'dispensation_id' })
  dispensationId!: number;

  @Column({ type: 'timestamp', name: 'date_administration' })
  dateAdministration!: Date;

  @Column({ type: 'varchar', length: 20, default: StatutAdministration.PLANIFIEE, name: 'statut' })
  statut!: StatutAdministration;

  @Column({ type: 'varchar', length: 20, default: 'PLANIFIEE', name: 'statut_administration' })
  statutAdministration!: string;

  @Column({ type: 'int', name: 'quantite_administree' })
  quantiteAdministree!: number;

  @Column({ length: 100, nullable: true, name: 'voie_administration' })
  voieAdministration?: string;

  @Column({ type: 'text', nullable: true, name: 'commentaire' })
  commentaire?: string;

  @Column({ type: 'uuid', name: 'administre_par_membership_id', nullable: true })
  administreParMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'administre_par_membership_id' })
  administreParMembership?: StaffMembership;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;
}
