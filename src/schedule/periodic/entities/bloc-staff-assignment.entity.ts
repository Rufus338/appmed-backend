// 📁 src/schedule/periodic/entities/bloc-staff-assignment.entity.ts
// Assignation d'un membre du staff à un bloc opératoire spécifique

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
import { BlocAssignment } from './bloc-assignment.entity';
import { ScheduleRole } from '../../entities/schedule-assignment.entity';

@Entity('bloc_staff_assignments')
@Index('IDX_BLOC_STAFF_ASSIGNMENT_BLOC', ['blocAssignment'])
@Index('IDX_BLOC_STAFF_ASSIGNMENT_STAFF', ['staffMembership'])
@Index('IDX_BLOC_STAFF_ASSIGNMENT_PUBLIC_ID', ['publicId'], { unique: true })
@Unique('UQ_BLOC_STAFF_ASSIGNMENT_BLOC_STAFF', ['blocAssignment', 'staffMembership']) // Un staff = une assignation par bloc
export class BlocStaffAssignment {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au bloc opératoire
  @ManyToOne(() => BlocAssignment, (bloc) => bloc.staffAssignments, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'blocAssignmentId' })
  blocAssignment!: BlocAssignment;

  @Column({ name: 'blocAssignmentId' })
  blocAssignmentId!: number;

  // Staff assigné (collaborateur, pas superviseur)
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'staffMembershipId' })
  staffMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'staffMembershipId' })
  staffMembershipId!: string;

  // Rôle dans le bloc (CHIRURGIEN, ANESTHESISTE, INSTRUMENTISTE, etc.)
  @Column({
    type: 'varchar',
    length: 50,
    enum: ScheduleRole,
    nullable: false,
  })
  scheduleRole!: ScheduleRole;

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

