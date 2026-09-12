import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
  Check,
} from 'typeorm';
import { Facture } from './facture.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum TypeRemise {
  POURCENTAGE = 'POURCENTAGE',
  MONTANT_FIXE = 'MONTANT_FIXE',
}

@Entity('remise')
@Index('IDX_remise_facture', ['facture'])
@Index('IDX_remise_accordee_par_membership_id', ['accordeeParMembership'])
@Index('IDX_remise_created_at', ['createdAt'])
@Index('IDX_remise_groupe', ['groupeRemiseId'])
@Check('CHK_remise_montant', '"montant" >= 0')
export class Remise {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'facture_id' })
  facture!: Facture;

  @Column({ name: 'facture_id' })
  factureId!: number;

  @Column({ type: 'varchar', length: 20, nullable: false })
  type!: TypeRemise;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  valeur!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montant!: number;

  @Column({ type: 'text', nullable: true })
  motif?: string;

  // ⚠️ Legacy column accordee_par_id existe en base et sera migrée
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'accordee_par_membership_id' })
  accordeeParMembership?: StaffMembership;

  @Column({ name: 'accordee_par_membership_id', type: 'uuid', nullable: true })
  accordeeParMembershipId?: string;

  /**
   * Regroupement : identifiant commun aux remises issues d'une même remise
   * groupée (ventilation d'une remise globale sur plusieurs factures).
   * Nul pour une remise saisie facture par facture.
   */
  @Column({ name: 'groupe_remise_id', type: 'varchar', length: 36, nullable: true })
  groupeRemiseId?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

