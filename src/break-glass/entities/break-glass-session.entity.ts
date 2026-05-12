import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  Index,
} from 'typeorm';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { User } from '../../user/user.entity';
import { Patient } from '../../patient/patient.entity';
import { BreakGlassRequest } from './break-glass-request.entity';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Entity: BreakGlassSession
 *
 * Représente une session active d'accès break-glass accordée à un staff member.
 *
 * Lifecycle:
 * 1. Créée après approbation d'une BreakGlassRequest
 * 2. Active pendant la durée autorisée (30-120 minutes)
 * 3. Peut être révoquée manuellement avant expiration
 * 4. Expire automatiquement après la durée
 *
 * Integration avec RLS (Phase 3):
 * - Pendant la session, les RLS policies sont temporairement ajustées
 * - Le TenantContextService peut override le userId pour accéder au patient cible
 * - Tous les accès sont loggués dans audit_logs avec flag break-glass
 *
 * Security:
 * - Session limitée dans le temps (pas de renouvellement automatique)
 * - Audit complet de toutes les actions pendant la session
 * - Révocation instantanée possible
 * - Review post-incident obligatoire
 */

export enum BreakGlassSessionStatus {
  ACTIVE = 'ACTIVE', // Session active
  EXPIRED = 'EXPIRED', // Expirée automatiquement
  REVOKED = 'REVOKED', // Révoquée manuellement
  COMPLETED = 'COMPLETED', // Terminée normalement par l'utilisateur
}

@Entity('break_glass_sessions')
@Index('IDX_BREAK_GLASS_SESSION_STATUS', ['status'])
@Index('IDX_BREAK_GLASS_SESSION_STAFF', ['staffMembershipId'])
@Index('IDX_BREAK_GLASS_SESSION_PATIENT', ['targetPatientId'])
@Index('IDX_BREAK_GLASS_SESSION_EXPIRES_AT', ['expiresAt'])
@Index('IDX_BREAK_GLASS_SESSION_ACTIVE', ['status', 'expiresAt']) // Composite pour queries actives
export class BreakGlassSession {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // === LINKED REQUEST ===

  @ManyToOne(() => BreakGlassRequest, { nullable: false })
  @JoinColumn({ name: 'requestId' })
  request!: BreakGlassRequest;

  @Column({ type: 'uuid', name: 'requestId', nullable: false })
  requestId!: string;

  // === STAFF MEMBER ===

  @ManyToOne(() => StaffMembership, { nullable: false })
  @JoinColumn({ name: 'staffMembershipId' })
  staffMembership!: StaffMembership;

  @Column({ type: 'uuid', name: 'staffMembershipId', nullable: false })
  staffMembershipId!: string;

  // Structure d'origine du staff (pour audit)
  @ManyToOne(() => User, { nullable: false })
  @JoinColumn({ name: 'originStructureId' })
  originStructure!: User;

  @Column({ type: 'int', name: 'originStructureId', nullable: false })
  originStructureId!: number;

  // === TARGET ACCESS ===

  @ManyToOne(() => Patient, { nullable: true })
  @JoinColumn({ name: 'targetPatientId' })
  targetPatient?: Patient;

  @Column({ type: 'int', name: 'targetPatientId', nullable: true })
  targetPatientId?: number;

  // Structure cible (pour cross-tenant access)
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'targetStructureId' })
  targetStructure?: User;

  @Column({ type: 'int', name: 'targetStructureId', nullable: true })
  targetStructureId?: number;

  // === SESSION DETAILS ===

  @Column({
    type: 'varchar',
    length: 20,
    enum: BreakGlassSessionStatus,
    default: BreakGlassSessionStatus.ACTIVE,
  })
  status!: BreakGlassSessionStatus;

  @CreateDateColumn()
  startedAt!: Date;

  @Column({ type: 'timestamp', nullable: false })
  expiresAt!: Date;

  @Column({ type: 'timestamp', nullable: true })
  endedAt?: Date;

  // Durée accordée en minutes
  @Column({ type: 'int', nullable: false })
  durationMinutes!: number;

  // === ACTIVITY TRACKING ===

  // Nombre d'actions effectuées pendant la session
  @Column({ type: 'int', default: 0 })
  actionsCount!: number;

  // Dernière activité (pour détecter sessions inactives)
  @Column({ type: 'timestamp', nullable: true })
  lastActivityAt?: Date;

  // Liste des ressources consultées (JSON array)
  @Column({ type: 'jsonb', nullable: true })
  accessedResources?: {
    resourceType: string; // 'consultation', 'examen', 'ordonnance', etc.
    resourceId: number;
    accessedAt: Date;
    action: string; // 'READ', 'UPDATE', 'CREATE'
  }[];

  // === REVOCATION ===

  @ManyToOne(() => StaffMembership, { nullable: true })
  @JoinColumn({ name: 'revokedByMembershipId' })
  revokedByMembership?: StaffMembership;

  @Column({ type: 'uuid', name: 'revokedByMembershipId', nullable: true })
  revokedByMembershipId?: string;

  @Column({ type: 'timestamp', nullable: true })
  revokedAt?: Date;

  @Column({ type: 'text', nullable: true })
  revocationReason?: string;

  // === SECURITY METADATA ===

  // IP addresses utilisées pendant la session (array JSON)
  @Column({ type: 'jsonb', nullable: true })
  ipAddresses?: string[];

  // User agents utilisés
  @Column({ type: 'jsonb', nullable: true })
  userAgents?: string[];

  // Anomalies détectées (accès depuis IPs multiples, etc.)
  @Column({ type: 'boolean', default: false })
  anomalyDetected!: boolean;

  @Column({ type: 'text', nullable: true })
  anomalyDescription?: string;

  // === HELPERS ===

  /**
   * Vérifie si la session est actuellement active
   */
  isActive(): boolean {
    if (this.status !== BreakGlassSessionStatus.ACTIVE) {
      return false;
    }
    return new Date() < this.expiresAt;
  }

  /**
   * Calcule le temps restant en minutes
   */
  getRemainingMinutes(): number {
    if (!this.isActive()) {
      return 0;
    }
    const now = new Date().getTime();
    const expires = this.expiresAt.getTime();
    return Math.max(0, Math.ceil((expires - now) / 60000));
  }

  /**
   * Enregistre une nouvelle activité
   */
  recordActivity(
    resourceType: string,
    resourceId: number,
    action: string,
  ): void {
    this.actionsCount++;
    this.lastActivityAt = new Date();

    if (!this.accessedResources) {
      this.accessedResources = [];
    }

    this.accessedResources.push({
      resourceType,
      resourceId,
      accessedAt: new Date(),
      action,
    });

    // Limiter à 1000 entrées pour éviter de saturer la colonne JSONB
    if (this.accessedResources.length > 1000) {
      this.accessedResources = this.accessedResources.slice(-1000);
    }
  }
}
