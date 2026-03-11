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

export enum QueuePriority {
  LOW = 'LOW',
  NORMAL = 'NORMAL',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export enum QueueStatus {
  WAITING = 'WAITING',         // En attente
  IN_PROGRESS = 'IN_PROGRESS', // En cours (appelé par le médecin)
  COMPLETED = 'COMPLETED',     // Consultation terminée
  CANCELLED = 'CANCELLED',     // Annulé
  NO_SHOW = 'NO_SHOW',         // Patient absent
}

@Entity('waiting_queue')
@Index('IDX_QUEUE_PATIENT_ID', ['patient'])
@Index('IDX_QUEUE_DEPARTMENT', ['department'])
@Index('IDX_QUEUE_STATUS', ['status'])
@Index('IDX_QUEUE_PRIORITY', ['priority'])
@Index('IDX_QUEUE_REGISTRATION_DATE', ['registrationDate'])
@Index('IDX_QUEUE_USER_ID', ['user'])
@Index('IDX_QUEUE_POSITION', ['position'])
@Index('IDX_QUEUE_ASSIGNED_STAFF_MEMBERSHIP', ['assignedStaffMembershipId'])
export class WaitingQueue {
  @PrimaryGeneratedColumn()
  id!: number;

  @ManyToOne(() => Patient, { onDelete: 'CASCADE', nullable: false })
  patient!: Patient;

  @ManyToOne(() => User, { nullable: false })
  user!: User;

  @ManyToOne(() => Department, { nullable: false })
  department!: Department;

  @Column({ type: 'text', nullable: true })
  reasonForVisit?: string;

  @Column({ type: 'timestamp' })
  registrationDate!: Date;

  @Column({ type: 'timestamp', nullable: true })
  startTime?: Date;

  @Column({ type: 'timestamp', nullable: true })
  endTime?: Date;

  @Column({
    type: 'varchar',
    length: 20,
    enum: QueuePriority,
    default: QueuePriority.NORMAL,
  })
  priority!: QueuePriority;

  @Column({
    type: 'varchar',
    length: 20,
    enum: QueueStatus,
    default: QueueStatus.WAITING,
  })
  status!: QueueStatus;

  @Column({ type: 'int', default: 0 })
  position!: number;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'assignedStaffMembershipId' })
  assignedStaffMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'assignedStaffMembershipId', nullable: true })
  assignedStaffMembershipId?: string;

  @Column({ type: 'int', nullable: true })
  estimatedWaitTimeMinutes?: number;

  @Column({ type: 'varchar', length: 100, nullable: true })
  notes?: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
} 