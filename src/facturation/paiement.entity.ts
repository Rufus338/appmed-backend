import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  Check,
} from 'typeorm';
import { Facture } from './facture.entity';
import { LigneFacture } from './ligne-facture.entity';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { CompteFinancier } from './compte-financier.entity';

export enum ModePaiement {
  ESPECES = 'ESPECES',
  CHEQUE = 'CHEQUE',
  VIREMENT = 'VIREMENT',
  CARTE_BANCAIRE = 'CARTE_BANCAIRE',
  MOBILE_MONEY = 'MOBILE_MONEY',
  ASSURANCE = 'ASSURANCE',
  CAUTION = 'CAUTION',
  AUTRE = 'AUTRE',
}

export enum StatutPaiement {
  VALIDE = 'VALIDE',
  ANNULE = 'ANNULE',
  REMBOURSE = 'REMBOURSE',
}

@Entity('paiement')
@Index('IDX_paiement_facture_date', ['facture', 'datePaiement'])
@Index('IDX_paiement_patient', ['patient'])
@Index('IDX_paiement_statut', ['statut'])
@Index('IDX_paiement_mode', ['modePaiement'])
@Index('IDX_paiement_groupe', ['groupeId'])
@Check('CHK_paiement_montant', '"montant" > 0')
export class Paiement {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'facture_id' })
  facture!: Facture;

  @Column({ name: 'facture_id' })
  factureId!: number;

  // Ligne ciblée facultativement. Sans ligne, le paiement concerne la facture entière.
  @ManyToOne(() => LigneFacture, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ligne_facture_id' })
  ligneFacture?: LigneFacture;

  @Column({ name: 'ligne_facture_id', nullable: true })
  ligneFactureId?: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'user_id' })
  userId!: number;

  @ManyToOne(() => Patient, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'patient_id' })
  patient?: Patient;

  @Column({ name: 'patient_id', nullable: true })
  patientId?: number;

  @Column({ type: 'date' })
  datePaiement!: Date;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  montant!: number;

  @Column({ type: 'varchar', length: 20, nullable: false })
  modePaiement!: ModePaiement;

  @Column({ length: 100, nullable: true })
  reference?: string;

  // ⚠️ Legacy column encaisse_par_id existe en base et sera migrée
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'encaisse_par_membership_id' })
  encaisseParMembership?: StaffMembership;

  @Column({ name: 'encaisse_par_membership_id', type: 'uuid', nullable: true })
  encaisseParMembershipId?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({
    type: 'varchar',
    length: 20,
    default: StatutPaiement.VALIDE,
  })
  statut!: StatutPaiement;

  // Compte financier
  @ManyToOne(() => CompteFinancier, (cf) => cf.paiements, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'compte_financier_id' })
  compteFinancier?: CompteFinancier;

  @Column({ name: 'compte_financier_id', nullable: true })
  compteFinancierId?: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  typePaiement?: string;

  // ✅ Regroupement : identifiant du paiement groupé (reçu unique).
  //    Nul pour un paiement de facture simple.
  @Column({ name: 'groupe_id', type: 'varchar', length: 36, nullable: true })
  groupeId?: string;

  // ✅ Devise du paiement
  @Column({ type: 'varchar', length: 10, default: 'FC' })
  currency!: string;

  // ✅ Montant converti en devise de base (FC) pour les rapports
  @Column({ name: 'montant_en_fc', type: 'decimal', precision: 12, scale: 2, nullable: true })
  montantEnFC?: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

