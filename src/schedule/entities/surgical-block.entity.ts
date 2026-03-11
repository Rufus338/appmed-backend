// 📁 src/schedule/entities/surgical-block.entity.ts
// Entité pour le programme de bloc opératoire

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
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { Patient } from '../../patient/patient.entity';
import { PeriodicDailyAssignment } from '../periodic/entities/periodic-daily-assignment.entity';

/**
 * Statut de l'intervention programmée
 */
export enum SurgicalBlockStatus {
  SCHEDULED = 'SCHEDULED',       // Programmé
  PREPARING = 'PREPARING',       // En préparation
  IN_PROGRESS = 'IN_PROGRESS',   // En cours
  COMPLETED = 'COMPLETED',       // Terminé
  CANCELLED = 'CANCELLED',       // Annulé
  POSTPONED = 'POSTPONED',       // Reporté
}

/**
 * Priorité de l'intervention
 */
export enum SurgicalPriority {
  ELECTIVE = 'ELECTIVE',         // Programmée (non urgente)
  URGENT = 'URGENT',             // Urgente (< 24h)
  EMERGENCY = 'EMERGENCY',       // Urgence vitale
}

/**
 * Type d'anesthésie
 */
export enum AnesthesiaType {
  GENERAL = 'GENERAL',           // Anesthésie générale
  LOCAL = 'LOCAL',               // Anesthésie locale
  LOCO_REGIONAL = 'LOCO_REGIONAL', // Loco-régionale (rachianesthésie, péridurale)
  SEDATION = 'SEDATION',         // Sédation
}

@Entity('surgical_block_schedules')
@Index('IDX_SURGICAL_DAILY_ASSIGNMENT', ['dailyAssignment'])
@Index('IDX_SURGICAL_PATIENT', ['patient'])
@Index('IDX_SURGICAL_SURGEON', ['surgeonMembership'])
@Index('IDX_SURGICAL_STATUS', ['status'])
@Index('IDX_SURGICAL_BLOCK_NUMBER', ['blockNumber'])
@Index('IDX_SURGICAL_PUBLIC_ID', ['publicId'], { unique: true })
export class SurgicalBlockSchedule {
  @PrimaryGeneratedColumn()
  id!: number;

  // ✅ UUID public
  @Column({ type: 'uuid', unique: true, nullable: false, name: 'public_id' })
  publicId!: string;

  // Référence au programme périodique (UN SEUL SYSTÈME)
  @ManyToOne(() => PeriodicDailyAssignment, (assignment) => assignment.surgicalBlocks, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'dailyAssignmentId' })
  dailyAssignment!: PeriodicDailyAssignment;

  @Column({ name: 'dailyAssignmentId' })
  dailyAssignmentId!: number;

  // Numéro de salle de bloc
  @Column({ type: 'varchar', length: 10 })
  blockNumber!: string; // Ex: "BLOC-1", "BLOC-A"

  // Patient
  @ManyToOne(() => Patient, { nullable: false })
  @JoinColumn({ name: 'patientId' })
  patient!: Patient;

  @Column({ name: 'patientId' })
  patientId!: number;

  // Horaires prévus
  @Column({ type: 'time' })
  scheduledStartTime!: string; // "08:00"

  @Column({ type: 'time' })
  scheduledEndTime!: string; // "10:00"

  @Column({ type: 'int', default: 60 })
  estimatedDurationMinutes!: number;

  // Horaires réels (remplis lors de l'exécution)
  @Column({ type: 'timestamp', nullable: true })
  actualStartTime?: Date;

  @Column({ type: 'timestamp', nullable: true })
  actualEndTime?: Date;

  // Type d'intervention
  @Column({ type: 'varchar', length: 200 })
  procedureType!: string; // Ex: "Appendicectomie", "Césarienne"

  @Column({ type: 'text', nullable: true })
  procedureDescription?: string;

  // Priorité
  @Column({
    type: 'varchar',
    length: 20,
    enum: SurgicalPriority,
    default: SurgicalPriority.ELECTIVE,
  })
  priority!: SurgicalPriority;

  // Statut
  @Column({
    type: 'varchar',
    length: 20,
    enum: SurgicalBlockStatus,
    default: SurgicalBlockStatus.SCHEDULED,
  })
  status!: SurgicalBlockStatus;

  // Type d'anesthésie
  @Column({
    type: 'varchar',
    length: 20,
    enum: AnesthesiaType,
    default: AnesthesiaType.GENERAL,
  })
  anesthesiaType!: AnesthesiaType;

  // Équipe chirurgicale
  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'surgeonMembershipId' })
  surgeonMembership!: StaffMembership; // Chirurgien principal

  @Column({ type: 'uuid', name: 'surgeonMembershipId' })
  surgeonMembershipId!: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'assistantSurgeonMembershipId' })
  assistantSurgeonMembership?: StaffMembership; // Chirurgien assistant

  @Column({ type: 'uuid', name: 'assistantSurgeonMembershipId', nullable: true })
  assistantSurgeonMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'anesthesistMembershipId' })
  anesthesistMembership!: StaffMembership; // Anesthésiste

  @Column({ type: 'uuid', name: 'anesthesistMembershipId' })
  anesthesistMembershipId!: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'instrumentistMembershipId' })
  instrumentistMembership?: StaffMembership; // Infirmier instrumentiste

  @Column({ type: 'uuid', name: 'instrumentistMembershipId', nullable: true })
  instrumentistMembershipId?: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'circulatingNurseMembershipId' })
  circulatingNurseMembership?: StaffMembership; // Infirmier circulant

  @Column({ type: 'uuid', name: 'circulatingNurseMembershipId', nullable: true })
  circulatingNurseMembershipId?: string;

  // Ordre dans le programme (1, 2, 3...)
  @Column({ type: 'int', default: 1 })
  orderIndex!: number;

  // Notes préopératoires
  @Column({ type: 'text', nullable: true })
  preoperativeNotes?: string;

  // Notes postopératoires
  @Column({ type: 'text', nullable: true })
  postoperativeNotes?: string;

  // Complications éventuelles
  @Column({ type: 'text', nullable: true })
  complications?: string;

  // Raison d'annulation/report
  @Column({ type: 'text', nullable: true })
  cancellationReason?: string;

  @Column({ type: 'timestamp', nullable: true })
  postponedTo?: Date;

  // Créé par
  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'createdByMembershipId' })
  createdByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'createdByMembershipId', nullable: true })
  createdByMembershipId?: string;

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

  // Méthodes utilitaires
  canBeModified(): boolean {
    return [
      SurgicalBlockStatus.SCHEDULED,
      SurgicalBlockStatus.PREPARING,
    ].includes(this.status);
  }

  canBeStarted(): boolean {
    return this.status === SurgicalBlockStatus.PREPARING;
  }

  canBeCancelled(): boolean {
    return [
      SurgicalBlockStatus.SCHEDULED,
      SurgicalBlockStatus.PREPARING,
    ].includes(this.status);
  }

  isInProgress(): boolean {
    return this.status === SurgicalBlockStatus.IN_PROGRESS;
  }

  getActualDuration(): number | null {
    if (this.actualStartTime && this.actualEndTime) {
      return Math.round(
        (this.actualEndTime.getTime() - this.actualStartTime.getTime()) / 60000,
      );
    }
    return null;
  }
}

