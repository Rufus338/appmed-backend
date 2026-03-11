// 📁 src/schedule/periodic/entities/slot-staff-assignment.entity.ts
// Assignation d'un membre du staff à un créneau spécifique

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
  Unique,
} from 'typeorm';
import { randomUUID } from 'crypto';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import { ScheduleSlot } from './schedule-slot.entity';

@Entity('slot_staff_assignments')
@Index('IDX_SLOT_STAFF_ASSIGNMENT_SLOT', ['slot'])
@Index('IDX_SLOT_STAFF_ASSIGNMENT_STAFF', ['staffMembership'])
@Index('IDX_SLOT_STAFF_ASSIGNMENT_PUBLIC_ID', ['publicId'], { unique: true })
@Unique('UQ_SLOT_STAFF_ASSIGNMENT_SLOT_STAFF', ['slot', 'staffMembership']) // Un staff = une assignation par créneau
export class SlotStaffAssignment {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au créneau
  @ManyToOne(() => ScheduleSlot, (slot) => slot.staffAssignments, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'slotId' })
  slot!: ScheduleSlot;

  @Column({ name: 'slotId' })
  slotId!: number;

  // Staff assigné (collaborateur, pas superviseur)
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'staffMembershipId' })
  staffMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'staffMembershipId' })
  staffMembershipId!: string;

  // Notes spécifiques à cette assignation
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

