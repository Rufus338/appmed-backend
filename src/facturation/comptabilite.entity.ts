import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn, UpdateDateColumn, Index, JoinColumn, Unique } from 'typeorm';
import { User } from '../user/user.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

/** Exercice comptable (annee fiscale) */
@Entity('exercice_comptable')
@Unique('UQ_exercice_user_code', ['user', 'code'])
export class ExerciceComptable {
  @PrimaryGeneratedColumn() id!: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' })
  user!: User; @Column({ name: 'user_id' }) userId!: number;
  @Column({ length: 20 }) code!: string;
  @Column({ length: 200 }) libelle!: string;
  @Column({ type: 'date' }) dateDebut!: Date;
  @Column({ type: 'date' }) dateFin!: Date;
  @Column({ type: 'boolean', default: false }) isCloture!: boolean;
  @Column({ type: 'timestamp', nullable: true }) dateCloture?: Date;
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cloture_par_membership_id' })
  clotureParMembership?: StaffMembership;
  @Column({ name: 'cloture_par_membership_id', type: 'uuid', nullable: true }) clotureParMembershipId?: string;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

/** Plan comptable (liste des comptes) */
@Entity('plan_comptable')
@Unique('UQ_plan_comptable_user_code', ['user', 'code'])
@Index('IDX_plan_comptable_user_type', ['user', 'type'])
export class PlanComptable {
  @PrimaryGeneratedColumn() id!: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' })
  user!: User; @Column({ name: 'user_id' }) userId!: number;
  @Column({ length: 20 }) code!: string;
  @Column({ length: 200 }) libelle!: string;
  @Column({ length: 30 }) type!: string; // PRODUIT, CHARGE, TRESORERIE, DETTE, CREANCE
  @Column({ type: 'boolean', default: true }) isActif!: boolean;
  @CreateDateColumn() createdAt!: Date;
  @UpdateDateColumn() updatedAt!: Date;
}

/** Ecriture comptable (piece comptable) */
@Entity('ecriture_comptable')
@Index('IDX_ecriture_facture', ['factureId'])
@Index('IDX_ecriture_exercice', ['exerciceId'])
@Index('IDX_ecriture_date', ['dateEcriture'])
export class EcritureComptable {
  @PrimaryGeneratedColumn() id!: number;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' })
  user!: User; @Column({ name: 'user_id' }) userId!: number;
  @Column({ type: 'date' }) dateEcriture!: Date;
  @Column({ length: 20 }) compteDebit!: string;
  @Column({ length: 20 }) compteCredit!: string;
  @Column({ type: 'decimal', precision: 14, scale: 2 }) montant!: number;
  @Column({ length: 10, default: 'FC' }) devise!: string;
  @Column({ length: 255 }) libelle!: string;
  @Column({ nullable: true }) factureId?: number;
  @Column({ nullable: true }) paiementId?: number;
  @Column({ nullable: true }) cautionId?: number;
  @Column({ nullable: true }) exerciceId?: number;
  @Column({ length: 20, nullable: true }) centreCout?: string;
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'cree_par_membership_id' })
  creeParMembership?: StaffMembership;
  @Column({ name: 'cree_par_membership_id', type: 'uuid', nullable: true }) creeParMembershipId?: string;
  @CreateDateColumn() createdAt!: Date;
}

/** Taux de change */
@Entity('taux_change')
@Unique('UQ_taux_change_devises_date', ['userId', 'deviseSource', 'deviseCible', 'dateTaux'])
export class TauxChange {
  @PrimaryGeneratedColumn() id!: number;
  @Column({ name: 'user_id' }) userId!: number;
  @Column({ length: 10 }) deviseSource!: string;
  @Column({ length: 10 }) deviseCible!: string;
  @Column({ type: 'decimal', precision: 14, scale: 6 }) taux!: number;
  @Column({ type: 'date' }) dateTaux!: Date;
  @CreateDateColumn() createdAt!: Date;
}
