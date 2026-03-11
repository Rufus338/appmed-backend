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
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { Consultation } from '../consultation/consultation.entity';

export enum AppointmentStatus {
  PENDING = 'PENDING',           // En attente de confirmation
  CONFIRMED = 'CONFIRMED',       // Confirmé
  CHECKED_IN = 'CHECKED_IN',     // Patient arrivé
  IN_PROGRESS = 'IN_PROGRESS',   // Consultation en cours
  COMPLETED = 'COMPLETED',       // Terminé
  CANCELLED = 'CANCELLED',       // Annulé
  NO_SHOW = 'NO_SHOW',           // Patient absent
  RESCHEDULED = 'RESCHEDULED',   // Reporté
}

export enum AppointmentType {
  FIRST_VISIT = 'FIRST_VISIT',           // Première consultation
  FOLLOW_UP = 'FOLLOW_UP',               // Suivi
  CONTROL = 'CONTROL',                   // Contrôle
  EMERGENCY = 'EMERGENCY',               // Urgence (prioritaire)
  TELECONSULTATION = 'TELECONSULTATION', // À distance
  LAB_EXAM = 'LAB_EXAM',                 // Examen laboratoire
  IMAGING = 'IMAGING',                   // Imagerie
}

export enum AppointmentPriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

@Entity('appointments')
@Index('IDX_APPOINTMENT_USER_DATE', ['user', 'appointmentDate'])
@Index('IDX_APPOINTMENT_PATIENT_DATE', ['patient', 'appointmentDate'])
@Index('IDX_APPOINTMENT_STAFF_DATE', ['staffMembership', 'appointmentDate'])
@Index('IDX_APPOINTMENT_DEPARTMENT_DATE', ['department', 'appointmentDate'])
@Index('IDX_APPOINTMENT_STATUS', ['status'])
@Index('IDX_APPOINTMENT_DATE', ['appointmentDate'])
export class Appointment {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ Isolation tenant
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ name: 'userId' })
  userId!: number;

  @ManyToOne(() => Patient, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;

  @Column({ name: 'patientId' })
  patientId!: number;

  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'staffMembershipId' })
  staffMembership!: StaffMembership; // Médecin assigné

  @Column({ type: 'uuid', name: 'staffMembershipId' })
  staffMembershipId!: string;

  @ManyToOne(() => Department, { nullable: true })
  @JoinColumn({ name: 'departmentId' })
  department?: Department;

  @Column({ name: 'departmentId', nullable: true })
  departmentId?: number;

  // Date et heure du RDV
  @Column({ type: 'date' })
  appointmentDate!: Date;

  @Column({ type: 'time' })
  startTime!: string; // "09:00"

  @Column({ type: 'time' })
  endTime!: string; // "09:30"

  @Column({ type: 'int', default: 30 })
  durationMinutes!: number;

  // Type et statut
  @Column({ type: 'varchar', length: 30, default: AppointmentType.FIRST_VISIT })
  type!: AppointmentType;

  @Column({ type: 'varchar', length: 20, default: AppointmentStatus.PENDING })
  status!: AppointmentStatus;

  @Column({ type: 'varchar', length: 20, default: AppointmentPriority.NORMAL })
  priority!: AppointmentPriority;

  // Motif et notes
  @Column({ type: 'text', nullable: true })
  reason?: string; // Motif du RDV

  @Column({ type: 'text', nullable: true })
  notes?: string; // Notes internes

  @Column({ type: 'text', nullable: true })
  patientNotes?: string; // Notes du patient

  // Rappels
  @Column({ type: 'boolean', default: false })
  reminder24hSent!: boolean;

  @Column({ type: 'boolean', default: false })
  reminder1hSent!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastReminderSentAt?: Date;

  // Lien vers consultation créée
  @ManyToOne(() => Consultation, { nullable: true })
  @JoinColumn({ name: 'consultationId' })
  consultation?: Consultation;

  @Column({ name: 'consultationId', nullable: true })
  consultationId?: number;

  // Historique des actions
  @Column({ type: 'timestamp', nullable: true })
  confirmedAt?: Date;

  @Column({ type: 'uuid', nullable: true, name: 'confirmedByMembershipId' })
  confirmedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  checkedInAt?: Date;

  @Column({ type: 'timestamp', nullable: true })
  startedAt?: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt?: Date;

  @Column({ type: 'timestamp', nullable: true })
  cancelledAt?: Date;

  @Column({ type: 'uuid', nullable: true, name: 'cancelledByMembershipId' })
  cancelledByMembershipId?: string;

  @Column({ type: 'text', nullable: true })
  cancellationReason?: string;

  // RDV précédent (si reporté)
  @Column({ type: 'int', nullable: true })
  previousAppointmentId?: number;

  @Column({ type: 'timestamp', nullable: true })
  rescheduledAt?: Date;

  @Column({ type: 'text', nullable: true })
  rescheduleReason?: string;

  // Créateur
  @Column({ type: 'uuid', nullable: true, name: 'createdByMembershipId' })
  createdByMembershipId?: string;

  // Couleur pour l'affichage calendrier
  @Column({ type: 'varchar', length: 20, nullable: true })
  color?: string;

  // ✅ Archivage automatique des rendez-vous terminés
  @Column({ name: 'isArchived', type: 'boolean', default: false })
  isArchived!: boolean;

  @Column({ name: 'archivedAt', type: 'timestamp', nullable: true })
  archivedAt?: Date;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

