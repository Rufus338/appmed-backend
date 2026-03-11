// 📁 src/schedule/periodic/entities/bloc-assignment.entity.ts
// Entité pour les blocs opératoires dans un programme périodique
// Organisation par Bloc 1, Bloc 2, Bloc 3 (pas d'horaires)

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
import { BlocStaffAssignment } from './bloc-staff-assignment.entity';

/**
 * Numéro de bloc opératoire
 */
export enum BlocNumber {
  BLOC_1 = 'BLOC_1',
  BLOC_2 = 'BLOC_2',
  BLOC_3 = 'BLOC_3',
  BLOC_4 = 'BLOC_4',
  BLOC_5 = 'BLOC_5',
}

/**
 * Labels français des blocs
 */
export const BlocNumberLabels: Record<BlocNumber, string> = {
  [BlocNumber.BLOC_1]: 'Bloc 1',
  [BlocNumber.BLOC_2]: 'Bloc 2',
  [BlocNumber.BLOC_3]: 'Bloc 3',
  [BlocNumber.BLOC_4]: 'Bloc 4',
  [BlocNumber.BLOC_5]: 'Bloc 5',
};

@Entity('bloc_assignments')
@Index('IDX_BLOC_ASSIGNMENT_DAILY', ['dailyAssignment'])
@Index('IDX_BLOC_ASSIGNMENT_NUMBER', ['blocNumber'])
@Index('IDX_BLOC_ASSIGNMENT_PUBLIC_ID', ['publicId'], { unique: true })
@Unique('UQ_BLOC_ASSIGNMENT_DAILY_NUMBER', ['dailyAssignment', 'blocNumber']) // Un bloc = un numéro unique par jour
export class BlocAssignment {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au jour (DailyAssignment)
  @ManyToOne(() => PeriodicDailyAssignment, (assignment) => assignment.blocAssignments, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'dailyAssignmentId' })
  dailyAssignment!: PeriodicDailyAssignment;

  @Column({ name: 'dailyAssignmentId' })
  dailyAssignmentId!: number;

  // Numéro du bloc (BLOC_1, BLOC_2, etc.)
  @Column({
    type: 'varchar',
    length: 20,
    enum: BlocNumber,
    nullable: false,
  })
  blocNumber!: BlocNumber;

  // Médecin superviseur obligatoire
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'supervisorMembershipId' })
  supervisorMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'supervisorMembershipId' })
  supervisorMembershipId!: string;

  // Relations : Collaborateurs assignés à ce bloc
  @OneToMany(() => BlocStaffAssignment, (assignment) => assignment.blocAssignment, {
    cascade: true,
  })
  staffAssignments!: BlocStaffAssignment[];

  // Notes spécifiques au bloc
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

