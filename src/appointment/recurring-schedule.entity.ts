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
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';

@Entity('recurring_schedules')
@Index('IDX_SCHEDULE_STAFF', ['staffMembership'])
@Index('IDX_SCHEDULE_USER', ['user'])
@Index('IDX_SCHEDULE_DAY', ['dayOfWeek'])
export class RecurringSchedule {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ Isolation tenant
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ name: 'userId' })
  userId!: number;

  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'staffMembershipId' })
  staffMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'staffMembershipId' })
  staffMembershipId!: string;

  @ManyToOne(() => Department, { nullable: true })
  @JoinColumn({ name: 'departmentId' })
  department?: Department;

  @Column({ name: 'departmentId', nullable: true })
  departmentId?: number;

  // Jour de la semaine (0=Dimanche, 1=Lundi, ..., 6=Samedi)
  @Column({ type: 'int' })
  dayOfWeek!: number;

  // Heures de travail
  @Column({ type: 'time' })
  startTime!: string; // "08:00"

  @Column({ type: 'time' })
  endTime!: string; // "17:00"

  // Pause déjeuner (optionnel)
  @Column({ type: 'time', nullable: true })
  breakStartTime?: string; // "12:00"

  @Column({ type: 'time', nullable: true })
  breakEndTime?: string; // "13:00"

  // Durée des créneaux
  @Column({ type: 'int', default: 30 })
  slotDurationMinutes!: number;

  // Nombre max de RDV simultanés
  @Column({ type: 'int', default: 1 })
  maxConcurrentAppointments!: number;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  // Période de validité
  @Column({ type: 'date', nullable: true })
  validFrom?: Date;

  @Column({ type: 'date', nullable: true })
  validUntil?: Date;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

