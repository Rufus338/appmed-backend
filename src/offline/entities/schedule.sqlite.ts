// 📁 src/offline/entities/schedule.sqlite.ts
// Entités SQLite pour Schedule (mode offline - LECTURE SEULE)

import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ScheduleType, ScheduleStatus } from '../../schedule/entities/schedule-enums.entity';

// ================================
// 📅 DailySchedule SQLite (Cache - Lecture Seule)
// ================================

@Entity('daily_schedule_cache')
@Index('IDX_SCHEDULE_CACHE_USER', ['userId'])
@Index('IDX_SCHEDULE_CACHE_DATE', ['date'])
@Index('IDX_SCHEDULE_CACHE_DEPARTMENT', ['departmentId'])
export class DailyScheduleCache {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'user_id' })
  userId!: number;

  @Column({ name: 'public_id', type: 'varchar', length: 36 })
  publicId!: string;

  @Column({ name: 'department_id' })
  departmentId!: number;

  @Column({ name: 'department_name', type: 'varchar', length: 100 })
  departmentName!: string;

  @Column({ type: 'date' })
  date!: Date;

  @Column({ type: 'varchar', length: 30 })
  type!: ScheduleType;

  @Column({ type: 'varchar', length: 30 })
  status!: ScheduleStatus;

  @Column({ type: 'varchar', length: 200, nullable: true })
  title?: string;

  @Column({ type: 'text', nullable: true })
  description?: string;

  @Column({ name: 'created_by_id', nullable: true })
  createdById?: number;

  @Column({ name: 'created_by_name', type: 'varchar', length: 100, nullable: true })
  createdByName?: string;

  /** Assignments stockés en JSON */
  @Column({ type: 'text', nullable: true })
  assignments?: string;

  /** Blocs chirurgicaux stockés en JSON */
  @Column({ name: 'surgical_blocks', type: 'text', nullable: true })
  surgicalBlocks?: string;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

// ================================
// 👤 ScheduleAssignment SQLite (Cache)
// ================================

@Entity('schedule_assignment_cache')
@Index('IDX_ASSIGNMENT_CACHE_SCHEDULE', ['scheduleId'])
@Index('IDX_ASSIGNMENT_CACHE_STAFF', ['staffId'])
export class ScheduleAssignmentCache {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'schedule_id' })
  scheduleId!: string;

  @Column({ name: 'staff_id' })
  staffId!: number;

  @Column({ name: 'staff_name', type: 'varchar', length: 100 })
  staffName!: string;

  @Column({ name: 'staff_role', type: 'varchar', length: 50 })
  staffRole!: string;

  @Column({ name: 'start_time', type: 'varchar', length: 10 })
  startTime!: string;

  @Column({ name: 'end_time', type: 'varchar', length: 10 })
  endTime!: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  role?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

// ================================
// 🔪 SurgicalBlockSchedule SQLite (Cache)
// ================================

@Entity('surgical_block_cache')
@Index('IDX_SURGICAL_CACHE_SCHEDULE', ['scheduleId'])
@Index('IDX_SURGICAL_CACHE_PATIENT', ['patientId'])
export class SurgicalBlockCache {
  @PrimaryColumn()
  id!: string;

  @Column({ name: 'schedule_id' })
  scheduleId!: string;

  @Column({ name: 'patient_id', nullable: true })
  patientId?: string;

  @Column({ name: 'patient_name', type: 'varchar', length: 100, nullable: true })
  patientName?: string;

  @Column({ name: 'surgeon_id', nullable: true })
  surgeonId?: number;

  @Column({ name: 'surgeon_name', type: 'varchar', length: 100, nullable: true })
  surgeonName?: string;

  @Column({ name: 'procedure_name', type: 'varchar', length: 255 })
  procedureName!: string;

  @Column({ name: 'start_time', type: 'varchar', length: 10 })
  startTime!: string;

  @Column({ name: 'end_time', type: 'varchar', length: 10 })
  endTime!: string;

  @Column({ name: 'operating_room', type: 'varchar', length: 50, nullable: true })
  operatingRoom?: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  status?: string;

  @Column({ type: 'text', nullable: true })
  notes?: string;

  @Column({ name: 'cached_at', type: 'bigint' })
  cachedAt!: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;
}

