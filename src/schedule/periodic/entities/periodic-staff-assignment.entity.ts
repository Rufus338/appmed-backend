// 📁 src/schedule/periodic/entities/periodic-staff-assignment.entity.ts
// Entité pour les assignations de staff PERMANENT/GARDIEN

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
import { ShiftType } from '../../entities/schedule-assignment.entity';

export enum StaffCategory {
  PERMANENT = 'PERMANENT',
  GARDIEN = 'GARDIEN',
}

@Entity('periodic_staff_assignments')
@Index('IDX_PERIODIC_STAFF_DAILY', ['dailyAssignment'])
@Index('IDX_PERIODIC_STAFF_STAFF', ['staffMembership'])
@Index('IDX_PERIODIC_STAFF_CATEGORY', ['category'])
@Index('IDX_PERIODIC_STAFF_PUBLIC_ID', ['publicId'], { unique: true })
export class PeriodicStaffAssignment {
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

  // Catégorie: PERMANENT ou GARDIEN
  @Column({
    type: 'varchar',
    length: 20,
    enum: StaffCategory,
    nullable: false,
  })
  category!: StaffCategory;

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

