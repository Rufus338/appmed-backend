import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
  BeforeInsert,
  BeforeUpdate,
} from 'typeorm';
import { Identity } from '../../auth/entities/identity.entity';
import { MembershipRole } from './membership-role.entity';
import { CareTeam } from './care-team.entity';
import { IsEnum, IsOptional, IsDateString, IsUUID } from 'class-validator';

/**
 * Statuts de membership
 */
export enum MembershipStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING',
  PENDING_ACTIVATION = 'PENDING_ACTIVATION',
  TERMINATED = 'TERMINATED',
}

/**
 * Origine de l'onboarding du membership (traçabilité)
 */
export enum OnboardingSource {
  DIRECT_CREATED = 'DIRECT_CREATED',
  EMAIL_INVITED = 'EMAIL_INVITED',
  PHONE_INVITED = 'PHONE_INVITED',
  ATTACHED_EXISTING = 'ATTACHED_EXISTING',
  MIGRATED = 'MIGRATED',
}

/**
 * 🏥 StaffMembership - Appartenance d'une Identity à une Structure
 *
 * PRINCIPES:
 * - Une Identity peut avoir plusieurs Memberships (multi-hôpital)
 * - Un Membership peut avoir plusieurs rôles (MembershipRole)
 * - Temporalité gérée (dates début/fin)
 * - Statut pour gestion lifecycle
 * - Audit complet des changements
 *
 * RÈGLES CRITIQUES:
 * - Jamais de rôle direct ici (via MembershipRole)
 * - Isolation tenant stricte
 * - Traçabilité complète
 * - Validation des dates
 */
@Entity('staff_membership')
@Index('IDX_MEMBERSHIP_IDENTITY', ['identityId'])
@Index('IDX_MEMBERSHIP_STRUCTURE', ['structureId'])
@Index('IDX_MEMBERSHIP_STATUS', ['status'])
@Index('IDX_MEMBERSHIP_ACTIVE', ['status', 'startDate', 'endDate'])
@Index('IDX_MEMBERSHIP_DEPARTMENT', ['departmentId'])
// Contrainte unique: une identity ne peut avoir qu'un membership actif par structure
@Index('UQ_MEMBERSHIP_ACTIVE', ['identityId', 'structureId'], {
  unique: true,
  where: "status = 'ACTIVE'",
})
export class StaffMembership {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ✅ RELATIONS PRINCIPALES
  @Column({
    type: 'uuid',
    name: 'identity_id',
  })
  @IsUUID(4, { message: 'Identity ID invalide' })
  identityId!: string;

  @ManyToOne(() => Identity, (identity: Identity) => identity.memberships, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'identity_id' })
  identity!: Identity;

  @Column({
    type: 'uuid',
    name: 'structure_id',
  })
  @IsUUID(4, { message: 'Structure ID invalide' })
  structureId!: string;

  // Note: Relation vers Structure sera ajoutée quand l'entité Structure sera refactorisée

  @Column({
    type: 'integer',
    nullable: true,
    name: 'department_id',
  })
  @IsOptional()
  departmentId?: number;

  // Note: Relation vers Department existante

  // ✅ MÉTADONNÉES MÉTIER DÉPENDANTES DE LA STRUCTURE

  @Column({
    type: 'varchar',
    length: 100,
    nullable: true,
    name: 'matricule',
  })
  @IsOptional()
  matricule?: string;

  @Column({
    type: 'varchar',
    length: 150,
    nullable: true,
    name: 'position_title',
  })
  @IsOptional()
  positionTitle?: string;

  // ✅ ORIGINE DE L'ONBOARDING (traçabilité RH)
  @Column({
    type: 'enum',
    enum: OnboardingSource,
    default: OnboardingSource.MIGRATED,
    name: 'onboarding_source',
  })
  @IsEnum(OnboardingSource, { message: "Origine d'onboarding invalide" })
  onboardingSource!: OnboardingSource;

  // ✅ Hash du token d'activation (OTP/code) — jamais le token en clair
  @Column({
    type: 'varchar',
    length: 255,
    nullable: true,
    name: 'activation_token_hash',
  })
  activationTokenHash?: string;

  // ✅ STATUT & TEMPORALITÉ
  @Column({
    type: 'enum',
    enum: MembershipStatus,
    default: MembershipStatus.PENDING,
  })
  @IsEnum(MembershipStatus, { message: 'Statut membership invalide' })
  status!: MembershipStatus;

  @Column({
    type: 'date',
    nullable: false,
    name: 'start_date',
  })
  @IsDateString({}, { message: 'Date de début invalide' })
  startDate!: Date;

  @Column({
    type: 'date',
    nullable: true,
    name: 'end_date',
  })
  @IsOptional()
  @IsDateString({}, { message: 'Date de fin invalide' })
  endDate?: Date;

  // ✅ RELATIONS RÔLES & CARE TEAM
  @OneToMany(() => MembershipRole, (role: MembershipRole) => role.membership, {
    cascade: true,
  })
  roles!: MembershipRole[];

  @OneToMany(() => CareTeam, (careTeam: CareTeam) => careTeam.membership)
  careTeams!: CareTeam[];

  // ✅ AUDIT & TRAÇABILITÉ
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt?: Date;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'created_by',
  })
  createdBy?: string;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'updated_by',
  })
  updatedBy?: string;

  @Column({
    type: 'text',
    nullable: true,
    name: 'termination_reason',
  })
  terminationReason?: string;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'last_activity_at',
  })
  lastActivityAt?: Date;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'last_login_at',
  })
  lastLoginAt?: Date;

  // ✅ VALIDATION HOOKS
  @BeforeInsert()
  @BeforeUpdate()
  validateMembership() {
    // Vérifier cohérence des dates
    if (this.endDate && this.startDate && this.endDate <= this.startDate) {
      throw new Error('Date de fin doit être postérieure à date de début');
    }

    // Auto-termination si date de fin dépassée
    if (
      this.endDate &&
      this.endDate < new Date() &&
      this.status === MembershipStatus.ACTIVE
    ) {
      this.status = MembershipStatus.TERMINATED;
    }

    // Mettre à jour lastActivityAt
    if (this.status === MembershipStatus.ACTIVE) {
      this.lastActivityAt = new Date();
    }
  }

  // ✅ MÉTHODES MÉTIER

  /**
   * Vérifier si le membership est actuellement actif
   */
  isCurrentlyActive(): boolean {
    const now = new Date();

    // ✅ Normaliser les dates pour comparer seulement la partie date (sans heure)
    // startDate et endDate sont de type DATE dans la DB, mais peuvent être comparés avec DateTime
    // On normalise pour éviter les problèmes de comparaison avec l'heure
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = new Date(this.startDate);
    const startDateOnly = new Date(
      start.getFullYear(),
      start.getMonth(),
      start.getDate(),
    );
    const endDateOnly = this.endDate
      ? new Date(
          new Date(this.endDate).getFullYear(),
          new Date(this.endDate).getMonth(),
          new Date(this.endDate).getDate(),
        )
      : null;

    // ✅ Vérifier le statut et les dates
    const isStatusActive = this.status === MembershipStatus.ACTIVE;
    const isStartDateValid = startDateOnly <= today;
    const isEndDateValid = !endDateOnly || endDateOnly >= today;

    return isStatusActive && isStartDateValid && isEndDateValid;
  }

  /**
   * Obtenir les rôles actifs
   */
  getActiveRoles(): MembershipRole[] {
    const now = new Date();
    if (process.env.LOG_LEVEL === 'debug') {
      // prefer AppLogger when available
      /* eslint-disable @typescript-eslint/no-var-requires */
      const { debugLog } = require('../../common/logger/global-debug');
      debugLog(
        `[DEBUG] getActiveRoles() called - total roles: ${this.roles?.length || 0}, now: ${now}`,
      );
    }

    if (!this.roles || this.roles.length === 0) {
      if (process.env.LOG_LEVEL === 'debug') {
        const { debugLog } = require('../../common/logger/global-debug');
        debugLog(`[DEBUG] getActiveRoles() - no roles array or empty`);
      }
      return [];
    }

    const filtered = this.roles.filter((role) => {
      const validFromOk = role.validFrom <= now;
      const validToOk = !role.validTo || role.validTo > now;
      const passes = validFromOk && validToOk;

      if (process.env.LOG_LEVEL === 'debug') {
        const { debugLog } = require('../../common/logger/global-debug');
        debugLog(
          `[DEBUG] Role filter: ${role.role}, validFrom=${role.validFrom?.toISOString()}, validTo=${role.validTo?.toISOString()}, validFromOk=${validFromOk}, validToOk=${validToOk}, passes=${passes}`,
        );
      }

      return passes;
    });

    if (process.env.LOG_LEVEL === 'debug') {
      const { debugLog } = require('../../common/logger/global-debug');
      debugLog(
        `[DEBUG] getActiveRoles() result: ${filtered.length} active roles`,
      );
    }
    return filtered;
  }

  /**
   * Vérifier si a un rôle spécifique
   */
  hasRole(roleName: string): boolean {
    return this.getActiveRoles().some((role) => role.role === roleName);
  }

  /**
   * Obtenir le rôle principal (priorité la plus haute)
   */
  getPrimaryRole(): MembershipRole | null {
    const activeRoles = this.getActiveRoles();
    if (activeRoles.length === 0) return null;

    // Ordre de priorité des rôles
    const rolePriority = {
      SUPER_ADMIN: 12,
      ADMIN_HOPITAL: 10,
      MEDECIN_DIRECTEUR: 11,
      ADMIN_PHARMACIE: 8,
      ADMIN_LABO_IMAGERIE: 8,
      ADMIN_ACTES_CHIRURGICAUX: 8,
      MEDECIN_CHEF_SERVICE: 8,
      MEDECIN_SUPERVISEUR: 7,
      INFIRMIER_CHEF: 6,
      INFIRMIER_SUPERVISEUR: 5,
      PHARMACIEN: 5,
      COMPTABLE: 4,
      MEDECIN_SIMPLE: 3,
      INFIRMIER_SIMPLE: 3,
      LABORANTIN: 3,
      TECHNICIEN_LABO: 3,
      TECHNICIEN_IMAGERIE: 3,
      INFORMATICIEN: 4,
      SECRETAIRE: 2,
      RECEPTIONNISTE: 2,
      CAISSIER: 2,
      AIDE_SOIGNANT: 2,
      MEDECIN_STAGIAIRE: 1,
      INFIRMIER_STAGIAIRE: 1,
    };

    return activeRoles.reduce((primary, current) => {
      const currentPriority = rolePriority[current.role] || 0;
      const primaryPriority = rolePriority[primary.role] || 0;
      return currentPriority > primaryPriority ? current : primary;
    });
  }

  /**
   * Activer le membership
   */
  activate(activatedBy: string): void {
    this.status = MembershipStatus.ACTIVE;
    this.updatedBy = activatedBy;
    this.lastActivityAt = new Date();
  }

  /**
   * Suspendre le membership
   */
  suspend(suspendedBy: string, reason?: string): void {
    this.status = MembershipStatus.SUSPENDED;
    this.updatedBy = suspendedBy;
    this.terminationReason = reason;
  }

  /**
   * Terminer le membership
   */
  terminate(terminatedBy: string, reason?: string, endDate?: Date): void {
    this.status = MembershipStatus.TERMINATED;
    this.endDate = endDate || new Date();
    this.terminationReason = reason;
    this.updatedBy = terminatedBy;
  }

  /**
   * Vérifier si peut accéder à un département
  /**
   * Vérifier si le membership peut accéder au département
   */
  canAccessDepartment(targetDepartmentId: string | number): boolean {
    // SUPER_ADMIN = accès global inconditionnel
    if (this.getActiveRoles().some((role) => role.role === 'SUPER_ADMIN')) return true;

    // Si pas de département assigné = accès global
    if (!this.departmentId) return true;

    // Sinon, doit correspondre au département assigné
    return this.departmentId === Number(targetDepartmentId);
  }

  /**
   * Vérifier si a des rôles administratifs
   */
  hasAdminRoles(): boolean {
    const adminRoles = ['ADMIN_HOPITAL', 'MEDECIN_DIRECTEUR'];
    return this.getActiveRoles().some((role) => adminRoles.includes(role.role));
  }

  /**
   * Vérifier si a des rôles médicaux
   */
  hasMedicalRoles(): boolean {
    const medicalRoles = [
      'MEDECIN_DIRECTEUR',
      'MEDECIN_CHEF_SERVICE',
      'MEDECIN_SUPERVISEUR',
      'MEDECIN_SIMPLE',
      'MEDECIN_STAGIAIRE',
    ];
    return this.getActiveRoles().some((role) =>
      medicalRoles.includes(role.role),
    );
  }

  /**
   * Vérifier si a des rôles infirmiers
   */
  hasNursingRoles(): boolean {
    const nursingRoles = [
      'INFIRMIER_CHEF',
      'INFIRMIER_SUPERVISEUR',
      'INFIRMIER_SIMPLE',
      'INFIRMIER_STAGIAIRE',
    ];
    return this.getActiveRoles().some((role) =>
      nursingRoles.includes(role.role),
    );
  }

  /**
   * Calculer le niveau d'autorisation maximal
   */
  getMaxAuthorizationLevel(): number {
    const now = new Date();

    // ✅ Debug: Show all roles
    if (process.env.LOG_LEVEL === 'debug') {
      const { debugLog } = require('../../common/logger/global-debug');
      debugLog(
        `[DEBUG] getMaxAuthorizationLevel() - membership ${this.id.substring(0, 8)}...`,
      );
      debugLog(`[DEBUG] Total roles in membership: ${this.roles?.length || 0}`);
    }
    if (this.roles && this.roles.length > 0) {
      this.roles.forEach((role, idx) => {
        const validFromCheck = role.validFrom <= now;
        const validToCheck = !role.validTo || role.validTo > now;
        const isActive = validFromCheck && validToCheck;
        if (process.env.LOG_LEVEL === 'debug') {
          const { debugLog } = require('../../common/logger/global-debug');
          debugLog(
            `[DEBUG] Role ${idx}: ${role.role}, validFrom=${role.validFrom}, validTo=${role.validTo}, now=${now}, active=${isActive} (validFromOk=${validFromCheck}, validToOk=${validToCheck})`,
          );
        }
      });
    }

    const activeRoles = this.getActiveRoles();
    if (process.env.LOG_LEVEL === 'debug') {
      const { debugLog } = require('../../common/logger/global-debug');
      debugLog(`[DEBUG] Active roles after filter: ${activeRoles.length}`);
    }

    if (activeRoles.length === 0) {
      if (process.env.LOG_LEVEL === 'debug') {
        const { debugLog } = require('../../common/logger/global-debug');
        debugLog(`[DEBUG] ⚠️ No active roles found, returning maxLevel=0`);
      }
      return 0;
    }

    const roleLevels = {
      SUPER_ADMIN: 12,
      ADMIN_HOPITAL: 10,
      MEDECIN_DIRECTEUR: 11,
      MEDECIN_CHEF_SERVICE: 8,
      MEDECIN_SUPERVISEUR: 7,
      INFIRMIER_CHEF: 6,
      INFIRMIER_SUPERVISEUR: 5,
      PHARMACIEN: 5,
      COMPTABLE: 4,
      MEDECIN_SIMPLE: 4,
      INFIRMIER_SIMPLE: 3,
      LABORANTIN: 3,
      TECHNICIEN_LABO: 3,
      TECHNICIEN_IMAGERIE: 3,
      INFORMATICIEN: 4,
      ADMIN_PHARMACIE: 8,
      ADMIN_LABO_IMAGERIE: 8,
      ADMIN_ACTES_CHIRURGICAUX: 8,
      SECRETAIRE: 2,
      RECEPTIONNISTE: 2,
      CAISSIER: 2,
      AIDE_SOIGNANT: 2,
      MEDECIN_STAGIAIRE: 1,
      INFIRMIER_STAGIAIRE: 1,
    };

    const maxLevel = Math.max(
      ...activeRoles.map((role) => roleLevels[role.role] || 0),
    );
    if (process.env.LOG_LEVEL === 'debug') {
      const { debugLog } = require('../../common/logger/global-debug');
      debugLog(`[DEBUG] Calculated maxLevel: ${maxLevel}`);
    }
    return maxLevel;
  }

  /**
   * Export pour audit/RGPD
   */
  exportData(): Record<string, any> {
    return {
      id: this.id,
      structureId: this.structureId,
      departmentId: this.departmentId,
      status: this.status,
      startDate: this.startDate,
      endDate: this.endDate,
      roles: this.roles?.map((role) => ({
        role: role.role,
        scope: role.scope,
        validFrom: role.validFrom,
        validTo: role.validTo,
      })),
      createdAt: this.createdAt,
      lastActivityAt: this.lastActivityAt,
    };
  }

  /**
   * ✅ Soft delete - conforme RGPD
   */
  softDelete(): void {
    this.deletedAt = new Date();
  }

  /**
   * ✅ Restauration après soft delete
   */
  restore(): void {
    this.deletedAt = undefined;
  }

  /**
   * ✅ Vérifier si supprimée
   */
  isDeleted(): boolean {
    return this.deletedAt !== undefined && this.deletedAt !== null;
  }
}
