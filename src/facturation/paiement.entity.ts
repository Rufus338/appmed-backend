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
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum ModePaiement {
  ESPECES = 'ESPECES',
  CHEQUE = 'CHEQUE',
  VIREMENT = 'VIREMENT',
  CARTE_BANCAIRE = 'CARTE_BANCAIRE',
  MOBILE_MONEY = 'MOBILE_MONEY',
  ASSURANCE = 'ASSURANCE',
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
@Check('CHK_paiement_montant', '"montant" > 0')
export class Paiement {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Facture, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'facture_id' })
  facture!: Facture;

  @Column({ name: 'facture_id' })
  factureId!: number;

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

