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
} from 'typeorm';
import { User } from '../user/user.entity';
import { Patient } from '../patient/patient.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { Consultation } from '../consultation/consultation.entity';
import { Hospitalization } from '../hospitalization/hospitalization.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LigneDispensation } from './ligne-dispensation.entity';

export enum StatutDispensation {
  EN_ATTENTE = 'EN_ATTENTE',
  PARTIELLE = 'PARTIELLE',
  COMPLETE = 'COMPLETE',
  ANNULEE = 'ANNULEE',
}

@Entity('dispensation')
@Index('IDX_dispensation_patient', ['patient'])
@Index('IDX_dispensation_ordonnance', ['ordonnance'])
@Index('IDX_dispensation_date', ['dateDispensation'])
export class Dispensation {
  @PrimaryGeneratedColumn()
  id!: number;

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

  // Source de la prescription
  @ManyToOne(() => Ordonnance, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'ordonnance_id' })
  ordonnance?: Ordonnance;

  @Column({ name: 'ordonnance_id', nullable: true })
  ordonnanceId?: number;

  @ManyToOne(() => Consultation, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'consultation_id' })
  consultation?: Consultation;

  @Column({ name: 'consultation_id', nullable: true })
  consultationId?: number;

  @ManyToOne(() => Hospitalization, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'hospitalization_id' })
  hospitalization?: Hospitalization;

  @Column({ name: 'hospitalization_id', nullable: true })
  hospitalizationId?: number;

  // Personnel
  // ⚠️ Legacy columns (prescripteur_id, dispensateur_id) existent en base et seront migrées
  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'prescripteur_membership_id' })
  prescripteurMembership?: StaffMembership;

  @Column({ name: 'prescripteur_membership_id', type: 'uuid', nullable: true })
  prescripteurMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'dispensateur_membership_id' })
  dispensateurMembership?: StaffMembership;

  @Column({ name: 'dispensateur_membership_id', type: 'uuid', nullable: true })
  dispensateurMembershipId?: string;

  @Column({ type: 'date' })
  dateDispensation!: Date;

  @Column({
    type: 'varchar',
    length: 20,
    default: StatutDispensation.EN_ATTENTE,
  })
  statut!: StatutDispensation;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  /** Client externe (nom pour les patients sans dossier) */
  @Column({ name: 'nom_client', type: 'varchar', length: 200, nullable: true })
  nomClient?: string;

  /** Téléphone du client externe */
  @Column({ name: 'telephone_client', type: 'varchar', length: 30, nullable: true })
  telephoneClient?: string;

  /** Ordonnance externe (hors système Mediqora) */
  @Column({ name: 'est_ordonnance_externe', type: 'boolean', default: false })
  estOrdonnanceExterne!: boolean;

  /** Source de l'ordonnance externe (ex: "Hôpital Central", "Clinique X") */
  @Column({ name: 'source_externe', type: 'varchar', length: 255, nullable: true })
  sourceExterne?: string;

  @OneToMany(() => LigneDispensation, (ligne) => ligne.dispensation, {
    cascade: true,
  })
  lignes!: LigneDispensation[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

