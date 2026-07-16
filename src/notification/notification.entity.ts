import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  Index,
} from 'typeorm';
import { User } from '../user/user.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

export enum NotificationType {
  // Types généraux
  TRANSFER = 'TRANSFER',
  MESSAGE = 'MESSAGE',
  STATUS_UPDATE = 'STATUS_UPDATE',
  SYSTEM = 'SYSTEM',
  ALERT = 'ALERT',
  REMINDER = 'REMINDER',

  // ✅ Types pour authentification et compte
  ACCOUNT_CREATED = 'ACCOUNT_CREATED',
  EMAIL_VERIFIED = 'EMAIL_VERIFIED',
  PASSWORD_RESET = 'PASSWORD_RESET',
  PASSWORD_CHANGED = 'PASSWORD_CHANGED',
  PROFILE_UPDATED = 'PROFILE_UPDATED',

  // ✅ Types pour consultations
  CONSULTATION_CREATED = 'CONSULTATION_CREATED',
  CONSULTATION_VALIDATED = 'CONSULTATION_VALIDATED',
  CONSULTATION_UPDATED = 'CONSULTATION_UPDATED',

  // ✅ Types pour examens
  EXAMEN_REQUESTED = 'EXAMEN_REQUESTED',
  EXAMEN_RESULTS_READY = 'EXAMEN_RESULTS_READY',
  EXAMEN_URGENT = 'EXAMEN_URGENT',
  EXAMEN_VALIDATED = 'EXAMEN_VALIDATED',

  // ✅ Types pour hospitalisations
  HOSPITALIZATION_ADMISSION = 'HOSPITALIZATION_ADMISSION',
  HOSPITALIZATION_DISCHARGE = 'HOSPITALIZATION_DISCHARGE',
  HOSPITALIZATION_STATUS_CHANGE = 'HOSPITALIZATION_STATUS_CHANGE',
  HOSPITALIZATION_FOLLOWUP = 'HOSPITALIZATION_FOLLOWUP',

  // ✅ Types pour facturation
  INVOICE_CREATED = 'INVOICE_CREATED',
  PAYMENT_RECEIVED = 'PAYMENT_RECEIVED',
  INVOICE_OVERDUE = 'INVOICE_OVERDUE',

  // ✅ Types pour soins infirmiers
  NURSE_ALERT = 'NURSE_ALERT',
  MEDICATION_DUE = 'MEDICATION_DUE',
  MEDICATION_MISSED = 'MEDICATION_MISSED',
  VITAL_SIGNS_ABNORMAL = 'VITAL_SIGNS_ABNORMAL',
  ACTION_OVERDUE = 'ACTION_OVERDUE',

  // ✅ Types pour file d'attente
  QUEUE_PATIENT_CALLED = 'QUEUE_PATIENT_CALLED',
  QUEUE_POSITION_UPDATE = 'QUEUE_POSITION_UPDATE',

  // ✅ Types pour rendez-vous
  APPOINTMENT_CREATED = 'APPOINTMENT_CREATED',
  APPOINTMENT_CONFIRMED = 'APPOINTMENT_CONFIRMED',
  APPOINTMENT_CANCELLED = 'APPOINTMENT_CANCELLED',
  APPOINTMENT_RESCHEDULED = 'APPOINTMENT_RESCHEDULED',
  APPOINTMENT_REMINDER_24H = 'APPOINTMENT_REMINDER_24H',
  APPOINTMENT_REMINDER_1H = 'APPOINTMENT_REMINDER_1H',
  APPOINTMENT_PATIENT_ARRIVED = 'APPOINTMENT_PATIENT_ARRIVED',
  APPOINTMENT_NO_SHOW = 'APPOINTMENT_NO_SHOW',

  // ✅ Types pour messagerie sécurisée du staff
  STAFF_MESSAGE = 'STAFF_MESSAGE',
  STAFF_CONVERSATION_INVITE = 'STAFF_CONVERSATION_INVITE',

  // ✅ Types pour validation manuelle des structures (Phase 4)
  STRUCTURE_APPROVED = 'STRUCTURE_APPROVED',
  STRUCTURE_REJECTED = 'STRUCTURE_REJECTED',
}

export enum NotificationPriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

@Entity('notifications')
@Index(['userId', 'read', 'createdAt'])
@Index(['membershipId', 'read', 'createdAt'])
export class Notification {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ nullable: true })
  userId?: number;

  @ManyToOne(() => User, { nullable: true, onDelete: 'CASCADE' })
  user?: User;

  @Column({ type: 'uuid', nullable: true })
  membershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true, onDelete: 'CASCADE' })
  membership?: StaffMembership;

  @Column({ type: 'text', enum: NotificationType })
  type!: NotificationType;

  @Column({
    type: 'text',
    enum: NotificationPriority,
    default: NotificationPriority.MEDIUM,
  })
  priority!: NotificationPriority;

  @Column({ type: 'text' })
  title!: string;

  @Column({ type: 'text' })
  message!: string;

  @Column({ type: 'jsonb', nullable: true })
  data?: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  link?: string;

  @Column({ default: false })
  read!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  readAt?: Date;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
