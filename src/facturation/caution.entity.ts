import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  Check,
} from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { CompteFinancier } from './compte-financier.entity';
import { Facture } from './facture.entity';

export enum StatutCaution {
  ACTIVE = 'ACTIVE',
  EPUISEE = 'EPUISEE',
  REMBOURSEE = 'REMBOURSEE',
  PARTIELLEMENT_REMBOURSEE = 'PARTIELLEMENT_REMBOURSEE',
}

@Entity('caution')
@Index('IDX_caution_user', ['user'])
@Index('IDX_caution_patient', ['patient'])
@Index('IDX_caution_hospitalization', ['hospitalizationId'])
@Check('CHK_caution_montant', '"montant" > 0')
export class Caution {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => Patient, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @Column({ name: 'patient_id' })
  patientId!: number;

  @Column({ name: 'hospitalization_id', nullable: true })
  hospitalizationId?: number;

  @Column({ type: 'date' })
  dateCaution!: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montant!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantUtilise!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  montantRembourse!: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  soldeDisponible!: number;

  @Column({
    type: 'varchar',
    length: 30,
    default: StatutCaution.ACTIVE,
  })
  statut!: StatutCaution;

  // Compte financier
  @ManyToOne(() => CompteFinancier, (cf) => cf.cautions, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'compte_financier_id' })
  compteFinancier?: CompteFinancier;

  @Column({ name: 'compte_financier_id', nullable: true })
  compteFinancierId?: number;

  @Column({ type: 'text', nullable: true })
  motif?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  // Relation vers le staff qui a encaisse
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'encaisse_par_membership_id' })
  encaisseParMembership?: StaffMembership;

  @Column({ name: 'encaisse_par_membership_id', type: 'uuid', nullable: true })
  encaisseParMembershipId?: string;

  // Relation vers le staff qui a rembourse
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'rembourse_par_membership_id' })
  rembourseParMembership?: StaffMembership;

  @Column({ name: 'rembourse_par_membership_id', type: 'uuid', nullable: true })
  rembourseParMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  dateRemboursement?: Date;

  @OneToMany(() => MouvementCaution, (mouvement) => mouvement.caution, { cascade: true })
  mouvements!: MouvementCaution[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Methodes metier
  calculerSolde(): void {
    this.soldeDisponible = this.montant - this.montantUtilise - this.montantRembourse;
    if (this.soldeDisponible <= 0 && this.montantUtilise > 0) {
      this.statut = StatutCaution.EPUISEE;
    } else if (this.montantRembourse > 0 && this.montantRembourse < this.montant - this.montantUtilise) {
      this.statut = StatutCaution.PARTIELLEMENT_REMBOURSEE;
    }
  }
}

export enum TypeMouvementCaution {
  ENCAISSEMENT = 'ENCAISSEMENT',
  DEDUCTION_ACTE = 'DEDUCTION_ACTE',
  REMBOURSEMENT = 'REMBOURSEMENT',
  AJUSTEMENT = 'AJUSTEMENT',
}

@Entity('mouvement_caution')
@Index('IDX_mouvement_caution', ['caution'])
export class MouvementCaution {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Caution, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'caution_id' })
  caution!: Caution;

  @Column({ name: 'caution_id' })
  cautionId!: number;

  @Column({ type: 'varchar', length: 30, nullable: false })
  type!: TypeMouvementCaution;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montant!: number;

  // ✅ Solde disponible AVANT le mouvement (traçabilité complète — jamais négatif)
  @Column({ name: 'solde_avant', type: 'decimal', precision: 12, scale: 2, nullable: true })
  soldeAvant?: number;

  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0 })
  soldeApres!: number;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'facture_id', nullable: true })
  factureId?: number;

  @ManyToOne(() => Facture, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'facture_id' })
  facture?: Facture;

  @Column({ name: 'effectue_par_membership_id', type: 'uuid', nullable: true })
  effectueParMembershipId?: string;

  // Relation vers le staff qui a effectué le mouvement (traçabilité)
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'effectue_par_membership_id' })
  effectueParMembership?: StaffMembership;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  dateMouvement!: Date;

  @CreateDateColumn()
  createdAt!: Date;
}
