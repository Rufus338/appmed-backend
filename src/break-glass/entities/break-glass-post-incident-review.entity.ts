import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { BreakGlassSession } from './break-glass-session.entity';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Entity: BreakGlassPostIncidentReview
 *
 * Obligatoire sous 48h après toute session break-glass terminée.
 * Garantit accountability et compliance HIPAA.
 *
 * Compliance:
 * - HIPAA 164.308(a)(5)(ii)(C) — Log-in monitoring (log-in review)
 * - ISO 27001 A.16.1 — Management of information security incidents
 */

export enum PostIncidentReviewStatus {
  PENDING = 'PENDING', // En attente (< 48h)
  COMPLETED = 'COMPLETED', // Revue complétée
  OVERDUE = 'OVERDUE', // Dépassé (> 48h sans revue)
  ESCALATED = 'ESCALATED', // Escaladé à la direction médicale
}

export enum PostIncidentOutcome {
  JUSTIFIED = 'JUSTIFIED', // Accès justifié cliniquement
  UNJUSTIFIED = 'UNJUSTIFIED', // Accès non justifié → disciplinaire
  NEEDS_INVESTIGATION = 'NEEDS_INVESTIGATION', // Enquête complémentaire
  POLICY_UPDATE_REQUIRED = 'POLICY_UPDATE_REQUIRED', // Politique à mettre à jour
}

@Entity('break_glass_post_incident_reviews')
@Index('IDX_BGPIR_SESSION', ['sessionId'])
@Index('IDX_BGPIR_STATUS', ['status'])
@Index('IDX_BGPIR_REVIEWER', ['reviewerMembershipId'])
@Index('IDX_BGPIR_DUE_DATE', ['reviewDueAt'])
export class BreakGlassPostIncidentReview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // === LINKED SESSION ===

  @ManyToOne(() => BreakGlassSession, { nullable: false })
  @JoinColumn({ name: 'sessionId' })
  session!: BreakGlassSession;

  @Column({ type: 'uuid', name: 'sessionId', nullable: false })
  sessionId!: string;

  // === REVIEW STATUS ===

  @Column({
    type: 'varchar',
    length: 30,
    enum: PostIncidentReviewStatus,
    default: PostIncidentReviewStatus.PENDING,
  })
  status!: PostIncidentReviewStatus;

  // Date limite pour soumettre la revue (48h après fin de session)
  @Column({ type: 'timestamp', nullable: false })
  reviewDueAt!: Date;

  // === REVIEWER ===

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'reviewerMembershipId' })
  reviewerMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'reviewerMembershipId', nullable: true })
  reviewerMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewedAt?: Date;

  // === REVIEW CONTENT ===

  @Column({
    type: 'varchar',
    length: 30,
    enum: PostIncidentOutcome,
    nullable: true,
  })
  outcome?: PostIncidentOutcome;

  // Résumé de la revue clinique
  @Column({ type: 'text', nullable: true })
  clinicalSummary?: string;

  // Justification de l'outcome
  @Column({ type: 'text', nullable: true })
  outcomeJustification?: string;

  // Actions correctives éventuelles
  @Column({ type: 'text', nullable: true })
  correctiveActions?: string;

  // === ESCALATION ===

  @Column({ type: 'boolean', default: false })
  escalated!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  escalatedAt?: Date;

  @Column({ type: 'text', nullable: true })
  escalationReason?: string;

  // === TIMESTAMPS ===

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
