// 📁 src/schedule/periodic/entities/periodic-bloc-staff-assignment.entity.ts
// Entité pour les assignations de staff dans les programmes de bloc opératoire

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  JoinColumn,
  BeforeInsert,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import { PeriodicDailyAssignment } from './periodic-daily-assignment.entity';
import { ScheduleRole, ShiftType } from '../../entities/schedule-assignment.entity';

@Entity('periodic_bloc_staff_assignments')
@Index('IDX_PERIODIC_BLOC_STAFF_DAILY', ['dailyAssignment'])
@Index('IDX_PERIODIC_BLOC_STAFF_STAFF', ['staffMembership'])
@Index('IDX_PERIODIC_BLOC_STAFF_ROLE', ['scheduleRole'])
@Index('IDX_PERIODIC_BLOC_STAFF_PUBLIC_ID', ['publicId'], { unique: true })
export class PeriodicBlocStaffAssignment {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // ⚠️ ANCIENNE ENTITÉ - À SUPPRIMER APRÈS MIGRATION
  // Référence à l'assignation du jour
  // @ManyToOne(() => PeriodicDailyAssignment, (assignment) => assignment.staffAssignments, {
  //   nullable: false,
  //   onDelete: 'CASCADE',
  // })
  // @JoinColumn({ name: 'dailyAssignmentId' })
  // dailyAssignment!: PeriodicDailyAssignment;
  
  // Relation temporaire pour éviter les erreurs de compilation
  @ManyToOne(() => PeriodicDailyAssignment, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'dailyAssignmentId' })
  dailyAssignment!: PeriodicDailyAssignment;

  @Column({ name: 'dailyAssignmentId' })
  dailyAssignmentId!: number;

  // Staff assigné
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'staffMembershipId' })
  staffMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'staffMembershipId' })
  staffMembershipId!: string;

  // Rôle dans le bloc opératoire
  @Column({
    type: 'varchar',
    length: 30,
    enum: ScheduleRole,
    nullable: false,
  })
  scheduleRole!: ScheduleRole; // CHIRURGIEN, ANESTHESISTE, INSTRUMENTISTE, etc.

  // Créneau horaire (optionnel)
  @Column({
    type: 'varchar',
    length: 20,
    enum: ShiftType,
    nullable: true,
  })
  shiftType?: ShiftType;

  // Notes spécifiques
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

