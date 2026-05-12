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
import { User } from '../../user/user.entity';
import { Patient } from '../../patient/patient.entity';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Entity: BreakGlassRequest
 *
 * Représente une demande d'accès d'urgence à des données patient hors du périmètre
 * normal d'accès du staff (cross-department, cross-tenant en urgence médicale).
 *
 * Use Cases:
 * - Urgence médicale : Patient inconnu arrivant aux urgences sans dossier accessible
 * - Transfert inter-hospitalier : Besoin d'accéder au dossier d'un patient transféré
 * - Situation critique : Accès immédiat requis pour sauver une vie
 *
 * Compliance:
 * - HIPAA 164.312(a)(2)(ii) — Emergency Access Procedure
 * - ISO 27001 A.9.2.1 — User registration and de-registration
 * - RGPD Article 9(2)(c) — Traitement pour protéger les intérêts vitaux
 *
 * Audit Trail:
 * - Toutes les demandes sont loguées dans audit_logs (forensic chain Phase 2)
 * - Justification médicale obligatoire et archivée
 * - Review post-incident requis sous 48h
 */

export enum BreakGlassRequestStatus {
  PENDING = 'PENDING', // En attente d'approbation
  APPROVED = 'APPROVED', // Approuvée, session créée
  REJECTED = 'REJECTED', // Rejetée par l'approbateur
  EXPIRED = 'EXPIRED', // Expirée sans action (timeout 10 minutes)
  CANCELLED = 'CANCELLED', // Annulée par le demandeur
}

export enum BreakGlassReason {
  MEDICAL_EMERGENCY = 'MEDICAL_EMERGENCY', // Urgence vitale
  INTER_HOSPITAL_TRANSFER = 'INTER_HOSPITAL_TRANSFER', // Transfert inter-hospitalier
  PATIENT_UNCONSCIOUS = 'PATIENT_UNCONSCIOUS', // Patient inconscient sans ID
  CRITICAL_CARE = 'CRITICAL_CARE', // Soins critiques immédiats
  MASS_CASUALTY = 'MASS_CASUALTY', // Incident à victimes multiples
  NATURAL_DISASTER = 'NATURAL_DISASTER', // Catastrophe naturelle
  OTHER_EMERGENCY = 'OTHER_EMERGENCY', // Autre urgence (justification requise)
}

@Entity('break_glass_requests')
@Index('IDX_BREAK_GLASS_STATUS', ['status'])
@Index('IDX_BREAK_GLASS_REQUESTER', ['requesterMembershipId'])
@Index('IDX_BREAK_GLASS_TARGET_PATIENT', ['targetPatientId'])
@Index('IDX_BREAK_GLASS_CREATED_AT', ['createdAt'])
export class BreakGlassRequest {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // === REQUESTER INFORMATION ===

  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'requesterMembershipId' })
  requesterMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'requesterMembershipId', nullable: false })
  requesterMembershipId!: string;

  // Structure d'origine du demandeur (pour audit trail)
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'requesterStructureId' })
  requesterStructure!: User;

  @Column({ type: 'int', name: 'requesterStructureId', nullable: false })
  requesterStructureId!: number;

  // === TARGET INFORMATION ===

  // Patient cible (peut être NULL si patient non encore identifié)
  @ManyToOne(() => Patient, { nullable: true })
  @JoinColumn({ name: 'targetPatientId' })
  targetPatient?: Patient;

  @Column({ type: 'int', name: 'targetPatientId', nullable: true })
  targetPatientId?: number;

  // Structure propriétaire du patient (pour cross-tenant access)
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'targetStructureId' })
  targetStructure?: User;

  @Column({ type: 'int', name: 'targetStructureId', nullable: true })
  targetStructureId?: number;

  // Identifiants temporaires si patient non identifié
  @Column({ type: 'varchar', length: 200, nullable: true })
  temporaryPatientIdentifier?: string; // Ex: "John Doe accident A1 12/05/2026"

  // === REQUEST DETAILS ===

  @Column({
    type: 'varchar',
    length: 50,
    enum: BreakGlassReason,
    nullable: false,
  })
  reason!: BreakGlassReason;

  @Column({ type: 'text', nullable: false })
  justification!: string; // Justification médicale détaillée

  @Column({ type: 'text', nullable: true })
  clinicalContext?: string; // Contexte clinique additionnel

  // Durée demandée en minutes (défaut: 30, max: 120)
  @Column({ type: 'int', default: 30 })
  requestedDurationMinutes!: number;

  // === APPROVAL/REJECTION ===

  @Column({
    type: 'varchar',
    length: 20,
    enum: BreakGlassRequestStatus,
    default: BreakGlassRequestStatus.PENDING,
  })
  status!: BreakGlassRequestStatus;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'approvedByMembershipId' })
  approvedByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'approvedByMembershipId', nullable: true })
  approvedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt?: Date;

  @Column({ type: 'text', nullable: true })
  approvalNotes?: string;

  @Column({ type: 'text', nullable: true })
  rejectionReason?: string;

  // === SESSION INFORMATION ===

  // Session break-glass créée (relation vers BreakGlassSession)
  @Column({ type: 'uuid', nullable: true })
  sessionId?: string;

  // === AUDIT & REVIEW ===

  // IP address du demandeur (pour audit forensic)
  @Column({ type: 'varchar', length: 45, nullable: true })
  requesterIpAddress?: string;

  // User agent du demandeur
  @Column({ type: 'varchar', length: 500, nullable: true })
  requesterUserAgent?: string;

  // Review post-incident (requis sous 48h)
  @Column({ type: 'boolean', default: false })
  postIncidentReviewCompleted!: boolean;

  @Column({ type: 'timestamp', nullable: true })
  postIncidentReviewDate?: Date;

  @Column({ type: 'text', nullable: true })
  postIncidentReviewNotes?: string;

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'reviewedByMembershipId' })
  reviewedByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'reviewedByMembershipId', nullable: true })
  reviewedByMembershipId?: string;

  // === TIMESTAMPS ===

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  // Expiration automatique de la demande (10 minutes si pas d'action)
  @Column({ type: 'timestamp', nullable: false })
  expiresAt!: Date;
}
