import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { StaffMembership } from './staff-membership.entity';
import {
  IsEnum,
  IsOptional,
  IsDateString,
  IsUUID,
  IsBoolean,
} from 'class-validator';

/**
 * Rôles dans l'équipe de soins
 */
export enum CareRole {
  PRIMARY_PHYSICIAN = 'PRIMARY_PHYSICIAN', // Médecin référent
  CONSULTING_PHYSICIAN = 'CONSULTING_PHYSICIAN', // Médecin consultant
  RESIDENT_PHYSICIAN = 'RESIDENT_PHYSICIAN', // Médecin résident
  PRIMARY_NURSE = 'PRIMARY_NURSE', // Infirmier référent
  CARE_NURSE = 'CARE_NURSE', // Infirmier de soins
  NIGHT_NURSE = 'NIGHT_NURSE', // Infirmier de nuit
  PHARMACIST = 'PHARMACIST', // Pharmacien
  LABORATORY_TECH = 'LABORATORY_TECH', // Technicien labo
  SPECIALIST = 'SPECIALIST', // Spécialiste
  SUPERVISOR = 'SUPERVISOR', // Superviseur
  TEMPORARY = 'TEMPORARY', // Temporaire (garde, remplacement)
}

/**
 * 👥 CareTeam - Équipe de soins pour un patient
 *
 * OBJECTIF ABAC MÉDICAL:
 * - Définir qui peut accéder aux données d'un patient
 * - Gérer les équipes de soins multi-disciplinaires
 * - Traçabilité complète des accès
 * - Temporalité des assignations
 *
 * RÈGLES CRITIQUES:
 * - Seuls les membres de l'équipe peuvent accéder au patient
 * - + Hiérarchie (MEDECIN_DIRECTEUR voit tout)
 * - + Urgence (break-glass avec audit renforcé)
 * - Assignation/révocation tracée
 * - Validation des conflits d'intérêt
 *
 * EXEMPLES RÉALISTES:
 * - Patient en cardiologie: Cardiologue (PRIMARY) + Infirmier (CARE) + Pharmacien
 * - Patient en urgence: Urgentiste (PRIMARY) + Infirmier (NIGHT) + Résident (RESIDENT)
 */
@Entity('care_team')
@Index('IDX_CARE_PATIENT', ['patientId'])
@Index('IDX_CARE_MEMBERSHIP', ['membershipId'])
@Index('IDX_CARE_ROLE', ['careRole'])
@Index('IDX_CARE_ACTIVE', ['patientId', 'isActive', 'startDate', 'endDate'])
@Index('IDX_CARE_PRIMARY', ['patientId', 'isPrimary'])
// Contrainte: un seul médecin primary par patient actif
@Index('UQ_CARE_PRIMARY_PHYSICIAN', ['patientId', 'careRole', 'isPrimary'], {
  unique: true,
  where:
    "care_role = 'PRIMARY_PHYSICIAN' AND is_primary = true AND is_active = true",
})
export class CareTeam {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ✅ RELATIONS PRINCIPALES
  @Column({
    type: 'uuid',
    name: 'patient_id',
  })
  @IsUUID(4, { message: 'Patient ID invalide' })
  patientId!: string;

  // Note: Relation vers Patient sera ajoutée quand entité Patient sera refactorisée

  @Column({
    type: 'uuid',
    name: 'membership_id',
  })
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId!: string;

  @ManyToOne(() => StaffMembership, (membership) => membership.careTeams, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'membership_id' })
  membership!: StaffMembership;

  // ✅ RÔLE DANS L'ÉQUIPE
  @Column({
    type: 'enum',
    enum: CareRole,
    nullable: false,
    name: 'care_role',
  })
  @IsEnum(CareRole, { message: 'Rôle de soins invalide' })
  careRole!: CareRole;

  @Column({
    type: 'boolean',
    default: false,
    name: 'is_primary',
  })
  @IsBoolean()
  isPrimary!: boolean; // Responsable principal pour ce type de rôle

  // ✅ TEMPORALITÉ & STATUT
  @Column({
    type: 'timestamp',
    nullable: false,
    name: 'start_date',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  startDate!: Date;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'end_date',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  endDate?: Date;

  @Column({
    type: 'boolean',
    default: true,
    name: 'is_active',
  })
  @IsBoolean()
  isActive!: boolean;

  // ✅ ASSIGNATION & TRAÇABILITÉ
  @Column({
    type: 'uuid',
    nullable: false,
    name: 'assigned_by',
  })
  @IsUUID(4, { message: 'Assigned by ID invalide' })
  assignedBy!: string; // Identity ID de qui a assigné

  @Column({
    type: 'timestamp',
    nullable: false,
    name: 'assigned_at',
  })
  assignedAt!: Date;

  @Column({
    type: 'text',
    nullable: true,
    name: 'assignment_reason',
  })
  assignmentReason?: string;

  // ✅ RÉVOCATION
  @Column({
    type: 'uuid',
    nullable: true,
    name: 'removed_by',
  })
  removedBy?: string;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'removed_at',
  })
  removedAt?: Date;

  @Column({
    type: 'text',
    nullable: true,
    name: 'removal_reason',
  })
  removalReason?: string;

  // ✅ SPÉCIALISATION
  @Column({
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  specialization?: string; // Spécialisation médicale si applicable

  @Column({
    type: 'text',
    nullable: true,
  })
  notes?: string; // Notes sur l'assignation

  // ✅ AUDIT
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'last_access_at',
  })
  lastAccessAt?: Date; // Dernier accès aux données patient

  @Column({
    type: 'integer',
    default: 0,
    name: 'access_count',
  })
  accessCount!: number; // Nombre d'accès aux données

  // ✅ VALIDATION HOOKS
  @BeforeInsert()
  @BeforeUpdate()
  validateCareTeam() {
    // Vérifier cohérence des dates
    if (this.endDate && this.startDate && this.endDate <= this.startDate) {
      throw new Error('Date de fin doit être postérieure à date de début');
    }

    // Auto-désactivation si date de fin dépassée
    if (this.endDate && this.endDate < new Date() && this.isActive) {
      this.isActive = false;
      this.removedAt = new Date();
      this.removalReason = 'Expiration automatique';
    }

    // Initialiser assignedAt si pas défini
    if (!this.assignedAt) {
      this.assignedAt = new Date();
    }
  }

  // ✅ MÉTHODES MÉTIER

  /**
   * Vérifier si l'assignation est actuellement active
   */
  isCurrentlyActive(): boolean {
    if (!this.isActive) return false;

    const now = new Date();
    return this.startDate <= now && (!this.endDate || this.endDate > now);
  }

  /**
   * Enregistrer un accès aux données patient
   */
  recordAccess(): void {
    this.lastAccessAt = new Date();
    this.accessCount += 1;
  }

  /**
   * Retirer de l'équipe de soins
   */
  remove(removedBy: string, reason?: string, endDate?: Date): void {
    this.isActive = false;
    this.endDate = endDate || new Date();
    this.removedBy = removedBy;
    this.removedAt = new Date();
    this.removalReason = reason;
  }

  /**
   * Réactiver dans l'équipe
   */
  reactivate(reactivatedBy: string, newEndDate?: Date): void {
    this.isActive = true;
    this.endDate = newEndDate;
    this.assignedBy = reactivatedBy; // Nouvelle assignation
    this.assignedAt = new Date();
    this.removedBy = undefined;
    this.removedAt = undefined;
    this.removalReason = undefined;
  }

  /**
   * Promouvoir comme responsable principal
   */
  promoteAsPrimary(promotedBy: string): void {
    this.isPrimary = true;
    this.assignedBy = promotedBy;
    this.assignedAt = new Date();
    this.assignmentReason = `${this.assignmentReason || ''} | Promu responsable principal`;
  }

  /**
   * Rétrograder (plus responsable principal)
   */
  demoteFromPrimary(demotedBy: string, reason?: string): void {
    this.isPrimary = false;
    this.assignedBy = demotedBy;
    this.assignedAt = new Date();
    this.assignmentReason = `${this.assignmentReason || ''} | Rétrogradé: ${reason || 'Non spécifié'}`;
  }

  /**
   * Vérifier si peut superviser d'autres membres
   */
  canSuperviseOthers(): boolean {
    const supervisoryRoles = [
      CareRole.PRIMARY_PHYSICIAN,
      CareRole.CONSULTING_PHYSICIAN,
      CareRole.SUPERVISOR,
    ];

    return (
      this.isCurrentlyActive() &&
      (supervisoryRoles.includes(this.careRole) || this.isPrimary)
    );
  }

  /**
   * Vérifier si peut prescrire
   */
  canPrescribe(): boolean {
    const prescribingRoles = [
      CareRole.PRIMARY_PHYSICIAN,
      CareRole.CONSULTING_PHYSICIAN,
      CareRole.SPECIALIST,
    ];

    return this.isCurrentlyActive() && prescribingRoles.includes(this.careRole);
  }

  /**
   * Vérifier si peut administrer des médicaments
   */
  canAdministerMedications(): boolean {
    const nursingRoles = [
      CareRole.PRIMARY_NURSE,
      CareRole.CARE_NURSE,
      CareRole.NIGHT_NURSE,
    ];

    return this.isCurrentlyActive() && nursingRoles.includes(this.careRole);
  }

  /**
   * Vérifier si peut accéder aux données sensibles
   */
  canAccessSensitiveData(): boolean {
    const sensitiveRoles = [
      CareRole.PRIMARY_PHYSICIAN,
      CareRole.CONSULTING_PHYSICIAN,
      CareRole.SPECIALIST,
      CareRole.SUPERVISOR,
    ];

    return (
      this.isCurrentlyActive() &&
      (sensitiveRoles.includes(this.careRole) || this.isPrimary)
    );
  }

  /**
   * Obtenir le niveau d'accès pour ce rôle
   */
  getAccessLevel(): number {
    if (!this.isCurrentlyActive()) return 0;

    const levels = {
      [CareRole.PRIMARY_PHYSICIAN]: 10,
      [CareRole.CONSULTING_PHYSICIAN]: 9,
      [CareRole.SPECIALIST]: 8,
      [CareRole.SUPERVISOR]: 7,
      [CareRole.RESIDENT_PHYSICIAN]: 6,
      [CareRole.PRIMARY_NURSE]: 5,
      [CareRole.PHARMACIST]: 5,
      [CareRole.CARE_NURSE]: 4,
      [CareRole.NIGHT_NURSE]: 4,
      [CareRole.LABORATORY_TECH]: 3,
      [CareRole.TEMPORARY]: 2,
    };

    let level = levels[this.careRole] || 0;

    // Bonus si responsable principal
    if (this.isPrimary) {
      level += 1;
    }

    return level;
  }

  /**
   * Vérifier si expire bientôt (3 jours)
   */
  isExpiringSoon(): boolean {
    if (!this.endDate || !this.isActive) return false;

    const threeDaysFromNow = new Date();
    threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);
    return this.endDate <= threeDaysFromNow;
  }

  /**
   * Obtenir la durée d'assignation
   */
  getAssignmentDuration(): number {
    const endDate = this.endDate || new Date();
    return Math.floor(
      (endDate.getTime() - this.startDate.getTime()) / (1000 * 60 * 60 * 24),
    );
  }

  /**
   * Vérifier si c'est une assignation temporaire
   */
  isTemporaryAssignment(): boolean {
    return (
      this.careRole === CareRole.TEMPORARY ||
      (this.endDate !== null && this.getAssignmentDuration() <= 7)
    );
  }

  /**
   * Export pour audit/RGPD
   */
  exportData(): Record<string, any> {
    return {
      id: this.id,
      patientId: this.patientId,
      membershipId: this.membershipId,
      careRole: this.careRole,
      isPrimary: this.isPrimary,
      startDate: this.startDate,
      endDate: this.endDate,
      isActive: this.isActive,
      assignedBy: this.assignedBy,
      assignedAt: this.assignedAt,
      assignmentReason: this.assignmentReason,
      removedBy: this.removedBy,
      removedAt: this.removedAt,
      removalReason: this.removalReason,
      specialization: this.specialization,
      lastAccessAt: this.lastAccessAt,
      accessCount: this.accessCount,
      createdAt: this.createdAt,
    };
  }
}
