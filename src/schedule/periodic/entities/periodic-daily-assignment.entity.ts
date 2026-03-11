// 📁 src/schedule/periodic/entities/periodic-daily-assignment.entity.ts
// Entité pour les assignations par jour dans un programme périodique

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
import { PeriodicSchedule } from './periodic-schedule.entity';
import { ScheduleSlot } from './schedule-slot.entity';
import { BlocAssignment } from './bloc-assignment.entity';
import { SurgicalBlockSchedule } from '../../entities/surgical-block.entity';

@Entity('periodic_daily_assignments')
@Index('IDX_PERIODIC_DAILY_SCHEDULE', ['periodicSchedule'])
@Index('IDX_PERIODIC_DAILY_DATE', ['date'])
@Index('IDX_PERIODIC_DAILY_PUBLIC_ID', ['publicId'], { unique: true })
@Unique('UQ_PERIODIC_DAILY_SCHEDULE_DATE', ['periodicSchedule', 'date']) // Un jour = une assignation par programme
export class PeriodicDailyAssignment {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au programme périodique
  @ManyToOne(() => PeriodicSchedule, (schedule) => schedule.dailyAssignments, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'periodicScheduleId' })
  periodicSchedule!: PeriodicSchedule;

  @Column({ name: 'periodicScheduleId' })
  periodicScheduleId!: number;

  // Date du jour
  @Column({ type: 'date', nullable: false })
  date!: Date;

  // Relations pour PERMANENCE/GARDE : Créneaux horaires (A, B, C, AB)
  // ⚠️ IMPORTANT : Le staff n'est JAMAIS assigné directement au jour
  // Tout passe par les créneaux (ScheduleSlot) qui ont un superviseur + collaborateurs
  @OneToMany(() => ScheduleSlot, (slot) => slot.dailyAssignment, {
    cascade: true,
  })
  slots!: ScheduleSlot[];

  // Relations pour BLOC_OPERATOIRE : Blocs opératoires (Bloc 1, Bloc 2, etc.)
  // ⚠️ IMPORTANT : Le staff n'est JAMAIS assigné directement au jour
  // Tout passe par les blocs (BlocAssignment) qui ont un superviseur + collaborateurs
  @OneToMany(() => BlocAssignment, (bloc) => bloc.dailyAssignment, {
    cascade: true,
  })
  blocAssignments!: BlocAssignment[];

  // Blocs opératoires du jour (interventions chirurgicales - relation vers l'entité existante)
  @OneToMany(() => SurgicalBlockSchedule, (block) => block.dailyAssignment, {
    cascade: true,
  })
  surgicalBlocks!: SurgicalBlockSchedule[];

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

