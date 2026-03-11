// 📁 src/schedule/periodic/entities/schedule-slot.entity.ts
// Entité pour les créneaux horaires dans un programme hospitalier
// Créneaux standards CHU : A (Matin), B (Midi), C (Garde), AB (Journée)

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
  Unique,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import { PeriodicDailyAssignment } from './periodic-daily-assignment.entity';
import { SlotStaffAssignment } from './slot-staff-assignment.entity';

/**
 * Codes de créneaux standards CHU
 */
export enum ScheduleSlotCode {
  A = 'A', // Matin
  B = 'B', // Midi
  C = 'C', // Garde
  AB = 'AB', // Journée complète
}

/**
 * Labels français des créneaux
 */
export const ScheduleSlotCodeLabels: Record<ScheduleSlotCode, string> = {
  [ScheduleSlotCode.A]: 'Matin',
  [ScheduleSlotCode.B]: 'Midi',
  [ScheduleSlotCode.C]: 'Garde',
  [ScheduleSlotCode.AB]: 'Journée',
};

@Entity('schedule_slots')
@Index('IDX_SCHEDULE_SLOT_DAILY_ASSIGNMENT', ['dailyAssignment'])
@Index('IDX_SCHEDULE_SLOT_CODE', ['code'])
@Index('IDX_SCHEDULE_SLOT_PUBLIC_ID', ['publicId'], { unique: true })
@Unique('UQ_SCHEDULE_SLOT_DAILY_CODE', ['dailyAssignment', 'code']) // Un créneau = un code unique par jour
export class ScheduleSlot {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au jour (DailyAssignment)
  @ManyToOne(() => PeriodicDailyAssignment, (assignment) => assignment.slots, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'dailyAssignmentId' })
  dailyAssignment!: PeriodicDailyAssignment;

  @Column({ name: 'dailyAssignmentId' })
  dailyAssignmentId!: number;

  // Code du créneau (A, B, C, AB)
  @Column({
    type: 'varchar',
    length: 10,
    enum: ScheduleSlotCode,
    nullable: false,
  })
  code!: ScheduleSlotCode;

  // Médecin superviseur obligatoire
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'supervisorMembershipId' })
  supervisorMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'supervisorMembershipId' })
  supervisorMembershipId!: string;

  // Relations : Collaborateurs assignés à ce créneau
  @OneToMany(() => SlotStaffAssignment, (assignment) => assignment.slot, {
    cascade: true,
  })
  staffAssignments!: SlotStaffAssignment[];

  // Notes spécifiques au créneau
  @Column({ type: 'text', nullable: true })
  notes?: string;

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
}

