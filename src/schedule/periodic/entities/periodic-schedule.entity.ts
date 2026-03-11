// 📁 src/schedule/periodic/entities/periodic-schedule.entity.ts
// Entité racine pour les programmes hospitaliers périodiques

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
  BeforeInsert,
  Check,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { User } from '../../../user/user.entity';
import { Department } from '../../../department/department.entity';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import { ScheduleType, ScheduleStatus } from '../../entities/schedule-enums.entity';
import { PeriodicScheduleType } from '../enums/periodic-schedule-type.enum';
import { PeriodicDailyAssignment } from './periodic-daily-assignment.entity';
import { ScheduleChangeLog } from '../../entities/schedule-change-log.entity';

@Entity('periodic_schedules')
@Index('IDX_PERIODIC_SCHEDULE_USER', ['user'])
@Index('IDX_PERIODIC_SCHEDULE_DEPARTMENT', ['department'])
@Index('IDX_PERIODIC_SCHEDULE_DATE_RANGE', ['startDate', 'endDate'])
@Index('IDX_PERIODIC_SCHEDULE_STATUS', ['status'])
@Index('IDX_PERIODIC_SCHEDULE_TYPE', ['type'])
@Index('IDX_PERIODIC_SCHEDULE_PUBLIC_ID', ['publicId'], { unique: true })
@Check('CHK_PERIODIC_SCHEDULE_DATES', '"startDate" < "endDate"')
export class PeriodicSchedule {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // ✅ Isolation tenant (établissement)
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column({ name: 'userId' })
  userId!: number;

  // Type de période
  @Column({
    type: 'varchar',
    length: 20,
    enum: PeriodicScheduleType,
    nullable: false,
  })
  periodType!: PeriodicScheduleType;

  // Dates de la période
  @Column({ type: 'date', nullable: false })
  startDate!: Date;

  @Column({ type: 'date', nullable: false })
  endDate!: Date;

  // Type de programme
  @Column({
    type: 'varchar',
    length: 20,
    enum: ScheduleType,
    nullable: false,
  })
  type!: ScheduleType; // PERMANENCE, GARDE, BLOC_OPERATOIRE

  // Département concerné
  @ManyToOne(() => Department, { nullable: false })
  @JoinColumn({ name: 'departmentId' })
  department!: Department;

  @Column({ name: 'departmentId' })
  departmentId!: number;

  // Statut du programme
  @Column({
    type: 'varchar',
    length: 20,
    enum: ScheduleStatus,
    default: ScheduleStatus.DRAFT,
  })
  status!: ScheduleStatus;

  // Notes générales
  @Column({ type: 'text', nullable: true })
  notes?: string;

  // Créateur du programme (membership)
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'createdByMembershipId' })
  createdByMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'createdByMembershipId' })
  createdByMembershipId!: string;

  // Relations
  @OneToMany(() => PeriodicDailyAssignment, (assignment) => assignment.periodicSchedule, {
    cascade: true,
  })
  dailyAssignments!: PeriodicDailyAssignment[];

  @OneToMany(() => ScheduleChangeLog, (log) => log.schedule, {
    cascade: false,
  })
  changeLogs!: ScheduleChangeLog[];

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // ✅ Génération automatique de l'UUID
  @BeforeInsert()
  generatePublicId() {
    if (!this.publicId) {
      this.publicId = randomUUID();
    }
  }

  // Méthodes utilitaires
  canBeModified(): boolean {
    return this.status === ScheduleStatus.DRAFT;
  }

  canBeConfirmed(): boolean {
    return this.status === ScheduleStatus.DRAFT;
  }

  canBeActivated(): boolean {
    return this.status === ScheduleStatus.CONFIRMED;
  }

  canBeCancelled(): boolean {
    return [ScheduleStatus.DRAFT, ScheduleStatus.CONFIRMED].includes(this.status);
  }

  isActive(): boolean {
    return this.status === ScheduleStatus.ACTIVE;
  }
}

