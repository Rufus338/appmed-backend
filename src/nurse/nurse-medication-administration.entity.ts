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
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';

export enum MedicationAdministrationStatus {
  ADMINISTERED = 'ADMINISTERED', // Administré
  REFUSED = 'REFUSED', // Refusé par le patient
  MISSED = 'MISSED', // Oublié/Manqué
  DELAYED = 'DELAYED', // Retardé
  PARTIAL = 'PARTIAL', // Partiellement administré
  CONTRAINDICATED = 'CONTRAINDICATED', // Contre-indiqué
}

@Entity()
@Index('IDX_NURSE_MED_ADMIN_PATIENT', ['patient'])
@Index('IDX_NURSE_MED_ADMIN_MEMBERSHIP', ['nurseMembership'])
@Index('IDX_NURSE_MED_ADMIN_ORDONNANCE', ['ordonnance'])
@Index('IDX_NURSE_MED_ADMIN_STATUS', ['statut'])
@Index('IDX_NURSE_MED_ADMIN_HEURE', ['heureAdministration'])
export class NurseMedicationAdministration {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer' })
  patientId!: number;

  @Column({ type: 'integer' })
  ordonnanceId!: number;

  @Column({ type: 'uuid', name: 'nurse_membership_id' })
  nurseMembershipId!: string;

  @ManyToOne(() => Ordonnance, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ordonnanceId' })
  ordonnance!: Ordonnance;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;

  @Column({ type: 'varchar', length: 255 })
  medicationName!: string; // Nom du médicament

  @ManyToOne(() => StaffMembership, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nurse_membership_id' })
  nurseMembership!: StaffMembership; // Infirmier qui administre

  @Column({ type: 'varchar', length: 100 })
  doseDonnee!: string; // Dose administrée

  @Column({ type: 'timestamp' })
  heureAdministration!: Date;

  @Column({ type: 'timestamp', nullable: true })
  heurePrescrite?: Date; // Heure prévue pour l'administration

  @Column({
    type: 'varchar',
    length: 30,
    enum: MedicationAdministrationStatus,
    default: MedicationAdministrationStatus.ADMINISTERED,
  })
  statut!: MedicationAdministrationStatus;

  @Column({ type: 'text', nullable: true })
  remarque?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  voieAdministration?: string; // Voie d'administration (orale, IV, IM, etc.)

  @Column({ type: 'varchar', length: 100, nullable: true })
  lotMedicament?: string; // Numéro de lot du médicament

  @Column({ type: 'date', nullable: true })
  datePeremption?: Date; // Date de péremption

  @Column({ type: 'text', nullable: true })
  raisonsRefus?: string; // Raisons en cas de refus

  @Column({ type: 'text', nullable: true })
  effetsSecondaires?: string; // Effets secondaires observés

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
