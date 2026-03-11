// 📁 src/schedule/periodic/entities/rotation-pattern.entity.ts
// Entité pour les modèles de roulement CHU
// Permet la programmation rapide par semaines types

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
} from 'typeorm';
import { randomUUID } from 'crypto';
import { PeriodicSchedule } from './periodic-schedule.entity';
import { ScheduleSlotCode } from './schedule-slot.entity';
import { BlocNumber } from './bloc-assignment.entity';
import { ScheduleRole } from '../../entities/schedule-assignment.entity';

/**
 * Type de pattern de roulement
 */
export enum RotationPatternType {
  WEEKLY = 'WEEKLY', // Semaine type (répétée)
  CUSTOM = 'CUSTOM', // Pattern personnalisé
}

/**
 * Définition d'un slot dans le pattern (pour PERMANENCE/GARDE)
 */
export interface PatternSlot {
  dayOfWeek: number; // 0 = Dimanche, 1 = Lundi, ..., 6 = Samedi
  slotCode: ScheduleSlotCode; // A, B, C, AB
  supervisorMembershipId: string; // UUID (StaffMembership.id)
  collaboratorMembershipIds: string[]; // UUIDs (optionnels)
}

/**
 * Définition d'un bloc dans le pattern (pour BLOC_OPERATOIRE)
 */
export interface PatternBloc {
  dayOfWeek: number; // 0 = Dimanche, 1 = Lundi, ..., 6 = Samedi
  blocNumber: BlocNumber; // BLOC_1, BLOC_2, etc.
  supervisorMembershipId: string; // UUID (StaffMembership.id)
  collaborators: Array<{
    staffMembershipId: string; // UUID (StaffMembership.id)
    scheduleRole: ScheduleRole;
  }>; // Optionnels
}

@Entity('rotation_patterns')
@Index('IDX_ROTATION_PATTERN_SCHEDULE', ['periodicSchedule'])
@Index('IDX_ROTATION_PATTERN_PUBLIC_ID', ['publicId'], { unique: true })
export class RotationPattern {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au programme (optionnel - peut être un modèle réutilisable)
  @ManyToOne(() => PeriodicSchedule, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'periodicScheduleId' })
  periodicSchedule?: PeriodicSchedule;

  @Column({ name: 'periodicScheduleId', nullable: true })
  periodicScheduleId?: number;

  // Nom du pattern (ex: "Équipe A", "Rotation standard", "Semaine type Urgences")
  @Column({ type: 'varchar', length: 100, nullable: false })
  name!: string;

  // Type de pattern
  @Column({
    type: 'varchar',
    length: 20,
    enum: RotationPatternType,
    nullable: false,
  })
  patternType!: RotationPatternType;

  // Slots pour PERMANENCE/GARDE (stockés en JSON)
  @Column({ type: 'json', nullable: true })
  slots?: PatternSlot[];

  // Blocs pour BLOC_OPERATOIRE (stockés en JSON)
  @Column({ type: 'json', nullable: true })
  blocs?: PatternBloc[];

  // Notes sur le pattern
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

