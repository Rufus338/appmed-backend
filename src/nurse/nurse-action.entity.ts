import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Check,
  JoinColumn,
} from 'typeorm';
import { Patient } from '../patient/patient.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum NurseActionType {
  CARE = 'CARE', // Soins (toilette, pansements, etc.)
  INJECTION = 'INJECTION', // Injections
  VITAL_SIGNS = 'VITAL_SIGNS', // Prises de constantes vitales
  MEDICATION_ADMIN = 'MEDICATION_ADMIN', // Administration de médicaments
  OBSERVATION = 'OBSERVATION', // Observations cliniques
  WOUND_CARE = 'WOUND_CARE', // Soins de plaies
  MONITORING = 'MONITORING', // Surveillance
  HYGIENE = 'HYGIENE', // Hygiène corporelle
  POSITIONING = 'POSITIONING', // Positionnement du patient
  NUTRITION = 'NUTRITION', // Aide à l'alimentation
  MOBILITY = 'MOBILITY', // Aide à la mobilité
  OTHER = 'OTHER', // Autres actions
}

export enum NurseActionStatus {
  PENDING = 'PENDING', // En attente
  IN_PROGRESS = 'IN_PROGRESS', // En cours
  DONE = 'DONE', // Terminé
  REFUSED = 'REFUSED', // Refusé par le patient
  INCIDENT = 'INCIDENT', // Incident lors de l'action
  CANCELLED = 'CANCELLED', // Annulé
  DELEGATED = 'DELEGATED', // Délégué à un autre soignant
}

export enum NurseActionPriority {
  LOW = 'LOW', // Faible
  NORMAL = 'NORMAL', // Normal
  HIGH = 'HIGH', // Élevé
  URGENT = 'URGENT', // Urgent
}

@Entity('nurse_actions')
@Index('IDX_NURSE_ACTION_PATIENT', ['patient'])
@Index('IDX_NURSE_ACTION_MEMBERSHIP', ['staffMembership'])
@Index('IDX_NURSE_ACTION_TYPE', ['typeAction'])
@Index('IDX_NURSE_ACTION_STATUS', ['statut'])
@Index('IDX_NURSE_ACTION_PRIORITY', ['priority'])
@Index('IDX_NURSE_ACTION_DATE_TIME', ['dateTime'])
@Index('IDX_NURSE_ACTION_CREATED_AT', ['createdAt'])
@Index('IDX_NURSE_ACTION_PATIENT_DATE', ['patient', 'dateTime'])
@Index('IDX_NURSE_ACTION_MEMBERSHIP_DATE', ['staffMembership', 'dateTime'])
@Check(
  'CHK_NURSE_ACTION_DURATION',
  '"dureeMinutes" IS NULL OR "dureeMinutes" > 0',
)
@Check(
  'CHK_NURSE_ACTION_DATETIME',
  '"dateTime" >= CURRENT_DATE - INTERVAL \'1 year\'',
)
export class NurseAction {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ type: 'integer', name: 'patient_id' })
  patientId!: number;

  @Column({ type: 'uuid', name: 'staff_membership_id' })
  staffMembershipId!: string;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn({ name: 'patient_id' })
  patient!: Patient;

  @ManyToOne(() => StaffMembership, { onDelete: 'RESTRICT', nullable: false })
  @JoinColumn({ name: 'staff_membership_id' })
  staffMembership!: StaffMembership; // Infirmier qui effectue l'action

  @Column({
    type: 'varchar',
    length: 50,
    enum: NurseActionType,
    default: NurseActionType.CARE,
  })
  typeAction!: NurseActionType;

  @Column({ type: 'text' })
  description!: string;

  @Column({ type: 'timestamp' })
  dateTime!: Date;

  @Column({
    type: 'varchar',
    length: 20,
    enum: NurseActionStatus,
    default: NurseActionStatus.PENDING,
  })
  statut!: NurseActionStatus;

  @Column({
    type: 'varchar',
    length: 20,
    enum: NurseActionPriority,
    default: NurseActionPriority.NORMAL,
  })
  priority!: NurseActionPriority;

  @Column({ type: 'text', nullable: true })
  remarques?: string;

  @Column({ type: 'text', nullable: true })
  complications?: string;

  @Column({ type: 'int', nullable: true })
  dureeMinutes?: number; // Durée de l'action en minutes

  @Column({ type: 'timestamp', nullable: true })
  heureDebut?: Date; // Heure de début effective

  @Column({ type: 'timestamp', nullable: true })
  heureFin?: Date; // Heure de fin effective

  @Column({ type: 'varchar', length: 255, nullable: true })
  materielUtilise?: string; // Matériel utilisé pour l'action

  @Column({ type: 'varchar', length: 255, nullable: true })
  lieu?: string; // Lieu où l'action a été effectuée

  @Column({ type: 'text', nullable: true })
  protocoleReference?: string; // Référence au protocole suivi

  @Column({ type: 'boolean', default: false })
  isUrgent!: boolean; // Action urgente

  @Column({ type: 'boolean', default: false })
  needsFollowUp!: boolean; // Nécessite un suivi

  @Column({ type: 'timestamp', nullable: true })
  followUpDate?: Date; // Date de suivi prévue

  @Column({ type: 'uuid', nullable: true, name: 'staff_membership_id_modified' })
  staffMembershipIdModified?: string; // Membership du staff qui a modifié en dernier

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
