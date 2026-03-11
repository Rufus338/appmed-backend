// 📁 src/schedule/entities/schedule-change-log.entity.ts
// Entité pour l'historique des modifications du programme

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
  Index,
  JoinColumn,
} from 'typeorm';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { PeriodicSchedule } from '../periodic/entities/periodic-schedule.entity';

/**
 * Type d'action effectuée
 */
export enum ChangeAction {
  CREATED = 'CREATED',
  UPDATED = 'UPDATED',
  STATUS_CHANGED = 'STATUS_CHANGED',
  ASSIGNMENT_ADDED = 'ASSIGNMENT_ADDED',
  ASSIGNMENT_REMOVED = 'ASSIGNMENT_REMOVED',
  ASSIGNMENT_UPDATED = 'ASSIGNMENT_UPDATED',
  SUPERVISOR_CHANGED = 'SUPERVISOR_CHANGED',
  SURGICAL_BLOCK_ADDED = 'SURGICAL_BLOCK_ADDED',
  SURGICAL_BLOCK_UPDATED = 'SURGICAL_BLOCK_UPDATED',
  SURGICAL_BLOCK_CANCELLED = 'SURGICAL_BLOCK_CANCELLED',
}

@Entity('schedule_change_logs')
@Index('IDX_CHANGELOG_SCHEDULE', ['schedule'])
@Index('IDX_CHANGELOG_MEMBERSHIP', ['changedByMembership'])
@Index('IDX_CHANGELOG_ACTION', ['action'])
@Index('IDX_CHANGELOG_CREATED', ['createdAt'])
export class ScheduleChangeLog {
  @PrimaryGeneratedColumn()
  id!: number;

  // Référence au programme périodique (UN SEUL SYSTÈME)
  @ManyToOne(() => PeriodicSchedule, (schedule) => schedule.changeLogs, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'scheduleId' })
  schedule!: PeriodicSchedule;

  @Column({ name: 'scheduleId' })
  scheduleId!: number;

  // Qui a fait la modification
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'changedByMembershipId' })
  changedByMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'changedByMembershipId' })
  changedByMembershipId!: string;

  // Type d'action
  @Column({
    type: 'varchar',
    length: 30,
    enum: ChangeAction,
  })
  action!: ChangeAction;

  // Champ modifié (optionnel)
  @Column({ type: 'varchar', length: 100, nullable: true })
  fieldName?: string;

  // Ancienne valeur (JSON stringifié)
  @Column({ type: 'text', nullable: true })
  oldValue?: string;

  // Nouvelle valeur (JSON stringifié)
  @Column({ type: 'text', nullable: true })
  newValue?: string;

  // Description de la modification
  @Column({ type: 'text', nullable: true })
  description?: string;

  // ID de l'entité concernée (assignation, bloc, etc.)
  @Column({ type: 'int', nullable: true })
  relatedEntityId?: number;

  // Type d'entité concernée
  @Column({ type: 'varchar', length: 50, nullable: true })
  relatedEntityType?: string;

  // Adresse IP (pour audit)
  @Column({ type: 'varchar', length: 45, nullable: true })
  ipAddress?: string;

  // User-Agent (pour audit)
  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent?: string;

  @CreateDateColumn()
  createdAt!: Date;
}

