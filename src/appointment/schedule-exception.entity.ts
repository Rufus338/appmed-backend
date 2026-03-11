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

export enum ExceptionType {
  BLOCKED = 'BLOCKED',     // Indisponible (congé, absence)
  EXTENDED = 'EXTENDED',   // Horaires étendus
  REDUCED = 'REDUCED',     // Horaires réduits
}

@Entity('schedule_exceptions')
@Index('IDX_EXCEPTION_STAFF_DATE', ['staffMembership', 'date'])
@Index('IDX_EXCEPTION_USER', ['user'])
export class ScheduleException {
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

  @Column({ type: 'date' })
  date!: Date;

  @Column({ type: 'varchar', length: 20, default: ExceptionType.BLOCKED })
  type!: ExceptionType;

  // Si EXTENDED ou REDUCED, nouvelles heures
  @Column({ type: 'time', nullable: true })
  startTime?: string;

  @Column({ type: 'time', nullable: true })
  endTime?: string;

  @Column({ type: 'text', nullable: true })
  reason?: string; // Congé, Formation, etc.

  @Column({ type: 'boolean', default: true })
  allDay!: boolean;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

