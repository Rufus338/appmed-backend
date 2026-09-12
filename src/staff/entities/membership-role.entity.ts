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
import { IsEnum, IsInt, IsOptional, IsUUID, Min } from 'class-validator';

/**
 * Rôles staff hospitaliers (hiérarchie réaliste)
 */
export enum StaffRole {
  // Super-administrateur (tout)
  SUPER_ADMIN = 'SUPER_ADMIN',

  // Direction & Administration
  ADMIN_HOPITAL = 'ADMIN_HOPITAL',
  MEDECIN_DIRECTEUR = 'MEDECIN_DIRECTEUR',

  // Médecins (hiérarchie)
  MEDECIN_CHEF_SERVICE = 'MEDECIN_CHEF_SERVICE',
  MEDECIN_SUPERVISEUR = 'MEDECIN_SUPERVISEUR',
  MEDECIN_SIMPLE = 'MEDECIN_SIMPLE',
  MEDECIN_STAGIAIRE = 'MEDECIN_STAGIAIRE',

  // Infirmiers (hiérarchie)
  INFIRMIER_CHEF = 'INFIRMIER_CHEF',
  INFIRMIER_SUPERVISEUR = 'INFIRMIER_SUPERVISEUR',
  INFIRMIER_SIMPLE = 'INFIRMIER_SIMPLE',
  INFIRMIER_STAGIAIRE = 'INFIRMIER_STAGIAIRE',

  // Laboratoire & Pharmacie
  PHARMACIEN = 'PHARMACIEN',
  LABORANTIN = 'LABORANTIN',
  TECHNICIEN_LABO = 'TECHNICIEN_LABO',
  TECHNICIEN_IMAGERIE = 'TECHNICIEN_IMAGERIE',

  // ✅ Gestionnaires de pôle (non cliniques) — RBAC/ABAC refonte v2
  ADMIN_PHARMACIE = 'ADMIN_PHARMACIE',
  ADMIN_LABO_IMAGERIE = 'ADMIN_LABO_IMAGERIE',
  ADMIN_ACTES_CHIRURGICAUX = 'ADMIN_ACTES_CHIRURGICAUX',

  // ✅ Informatique / support technique (logs, monitoring, provisioning borné)
  INFORMATICIEN = 'INFORMATICIEN',

  // Administratif & Accueil
  SECRETAIRE = 'SECRETAIRE',
  RECEPTIONNISTE = 'RECEPTIONNISTE',
  CAISSIER = 'CAISSIER',
  COMPTABLE = 'COMPTABLE',

  // Soins
  AIDE_SOIGNANT = 'AIDE_SOIGNANT',
}

/**
 * Portée d'un rôle
 */
export enum RoleScope {
  GLOBAL = 'GLOBAL', // Toute la structure
  DEPARTMENT = 'DEPARTMENT', // Département spécifique
  TEMPORARY = 'TEMPORARY', // Temporaire (garde, remplacement)
  PROJECT = 'PROJECT', // Projet spécifique
}

/**
 * 👔 MembershipRole - UN SEUL rôle actif par membership
 *
 * ⚠️ RÈGLE CRITIQUE (Principes de Conformité):
 * - Un membership ne peut avoir QU'UN SEUL rôle à la fois
 * - Rôle remplaçable à volonté (ancien supprimé en base)
 * - Chaque rôle a une portée (scope) et temporalité
 * - Traçabilité complète (qui a assigné, quand, suppression en audit)
 * - Gestion automatique des expirations (validFrom → validTo)
 * - Suppression physique en base (pas de soft delete pour les rôles)
 *
 * ❌ INTERDIT:
 * - NE PAS créer 2 rôles actifs pour le même membership
 * - NE PAS avoir rôles conflictuels simultanément
 * - Exemple INTERDIT: Dr Martin: MEDECIN_CHEF_SERVICE + MEDECIN_SUPERVISEUR
 *
 * ✅ CONFORME:
 * - Remplacer rôle: Révoquer ancien, puis assigner nouveau
 * - Rôles temporaires: Utiliser validFrom/validTo auto-expiration
 * - Cas réels: Rôle + scope + dates précises (pas multi-rôles)
 *
 * RÈGLES D'IMPLÉMENTATION:
 * - `assignRoleToMembership()`: Supprime anciens rôles puis crée nouveau (DELETE + CREATE)
 * - `revokeRoleFromMembership()`: Suppression physique du rôle en base
 * - `getMembershipRoles()`: Retourne rôle actuel (max 1 après suppression physique)
 * - Audit: Enregistre DELETE et CREATE pour traçabilité complète
 */
@Entity('membership_role')
@Index('IDX_ROLE_MEMBERSHIP', ['membershipId'])
@Index('IDX_ROLE_TYPE', ['role'])
@Index('IDX_ROLE_SCOPE', ['scope'])
@Index('IDX_ROLE_VALIDITY', ['validFrom', 'validTo'])
@Index('IDX_ROLE_ACTIVE', ['membershipId', 'role', 'validFrom', 'validTo'])
export class MembershipRole {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ✅ RELATION MEMBERSHIP
  @Column({
    type: 'uuid',
    name: 'membership_id',
  })
  @IsUUID(4, { message: 'Membership ID invalide' })
  membershipId!: string;

  @ManyToOne(() => StaffMembership, (membership) => membership.roles, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'membership_id' })
  membership!: StaffMembership;

  // ✅ DÉFINITION DU RÔLE
  @Column({
    type: 'enum',
    enum: StaffRole,
    nullable: false,
  })
  @IsEnum(StaffRole, { message: 'Rôle invalide' })
  role!: StaffRole;

  @Column({
    type: 'enum',
    enum: RoleScope,
    default: RoleScope.GLOBAL,
  })
  @IsEnum(RoleScope, { message: 'Portée rôle invalide' })
  scope!: RoleScope;

  @Column({
    type: 'integer',
    nullable: true,
    name: 'department_id',
  })
  @IsOptional()
  @IsInt({ message: 'Department ID invalide' })
  @Min(1, { message: 'Department ID doit être supérieur à 0' })
  departmentId?: number; // Si scope = DEPARTMENT

  @Column({
    type: 'varchar',
    length: 200,
    nullable: true,
    name: 'project_name',
  })
  projectName?: string; // Si scope = PROJECT

  // ✅ TEMPORALITÉ
  @Column({
    type: 'timestamp',
    nullable: false,
    name: 'valid_from',
  })
  validFrom!: Date;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'valid_to',
  })
  @IsOptional()
  validTo?: Date;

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
    type: 'boolean',
    default: false,
    name: 'is_revoked',
  })
  isRevoked!: boolean;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'revoked_by',
  })
  revokedBy?: string;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'revoked_at',
  })
  revokedAt?: Date;

  @Column({
    type: 'text',
    nullable: true,
    name: 'revocation_reason',
  })
  revocationReason?: string;

  // ✅ AUDIT
  @CreateDateColumn({ name: 'created_at' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt!: Date;

  // ✅ VALIDATION HOOKS
  @BeforeInsert()
  @BeforeUpdate()
  validateRole() {
    // Vérifier cohérence des dates
    if (this.validTo && this.validFrom && this.validTo <= this.validFrom) {
      throw new Error('Date de fin doit être postérieure à date de début');
    }

    // Vérifier cohérence scope/department
    if (this.scope === RoleScope.DEPARTMENT && !this.departmentId) {
      throw new Error('Department ID requis pour scope DEPARTMENT');
    }

    if (this.scope === RoleScope.PROJECT && !this.projectName) {
      throw new Error('Nom projet requis pour scope PROJECT');
    }

    // Auto-révocation si expiré
    if (this.validTo && this.validTo < new Date() && !this.isRevoked) {
      this.isRevoked = true;
      this.revokedAt = new Date();
      this.revocationReason = 'Expiration automatique';
    }

    // Initialiser assignedAt si pas défini
    if (!this.assignedAt) {
      this.assignedAt = new Date();
    }
  }

  // ✅ MÉTHODES MÉTIER

  /**
   * Vérifier si le rôle est actuellement actif
   */
  isCurrentlyActive(): boolean {
    if (this.isRevoked) return false;

    const now = new Date();
    return this.validFrom <= now && (!this.validTo || this.validTo > now);
  }

  /**
   * Vérifier si expire bientôt (7 jours)
   */
  isExpiringSoon(): boolean {
    if (!this.validTo || this.isRevoked) return false;

    const sevenDaysFromNow = new Date();
    sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);
    return this.validTo <= sevenDaysFromNow;
  }

  /**
   * Révoquer le rôle
   */
  revoke(revokedBy: string, reason?: string): void {
    this.isRevoked = true;
    this.revokedBy = revokedBy;
    this.revokedAt = new Date();
    this.revocationReason = reason;
  }

  /**
   * Étendre la validité
   */
  extend(newValidTo: Date, extendedBy: string, reason?: string): void {
    if (this.isRevoked) {
      throw new Error("Impossible d'étendre un rôle révoqué");
    }

    this.validTo = newValidTo;
    this.assignmentReason = `${this.assignmentReason || ''} | Étendu: ${reason || 'Non spécifié'}`;
  }

  /**
   * Obtenir le niveau hiérarchique du rôle
   */
  getHierarchyLevel(): number {
    const levels = {
      [StaffRole.SUPER_ADMIN]: 12,
      [StaffRole.ADMIN_HOPITAL]: 10,
      // ✅ Le Médecin Directeur est le chef de l'administrateur (RBAC v2)
      [StaffRole.MEDECIN_DIRECTEUR]: 11,
      [StaffRole.MEDECIN_CHEF_SERVICE]: 8,
      [StaffRole.MEDECIN_SUPERVISEUR]: 7,
      [StaffRole.INFIRMIER_CHEF]: 6,
      [StaffRole.INFIRMIER_SUPERVISEUR]: 5,
      [StaffRole.PHARMACIEN]: 5,
      [StaffRole.MEDECIN_SIMPLE]: 4,
      [StaffRole.INFIRMIER_SIMPLE]: 3,
      [StaffRole.LABORANTIN]: 3,
      [StaffRole.TECHNICIEN_LABO]: 3,
      [StaffRole.TECHNICIEN_IMAGERIE]: 3,
      [StaffRole.INFORMATICIEN]: 4,
      [StaffRole.ADMIN_PHARMACIE]: 8,
      [StaffRole.ADMIN_LABO_IMAGERIE]: 8,
      [StaffRole.ADMIN_ACTES_CHIRURGICAUX]: 8,
      [StaffRole.SECRETAIRE]: 2,
      [StaffRole.RECEPTIONNISTE]: 2,
      [StaffRole.CAISSIER]: 2,
      [StaffRole.COMPTABLE]: 3,
      [StaffRole.AIDE_SOIGNANT]: 2,
      [StaffRole.MEDECIN_STAGIAIRE]: 1,
      [StaffRole.INFIRMIER_STAGIAIRE]: 1,
    };

    return levels[this.role] || 0;
  }

  /**
   * Vérifier si peut superviser un autre rôle
   */
  canSupervise(otherRole: StaffRole): boolean {
    const myLevel = this.getHierarchyLevel();
    const otherLevel = this.getHierarchyLevel();

    return myLevel > otherLevel;
  }

  /**
   * Vérifier si c'est un rôle médical
   */
  isMedicalRole(): boolean {
    const medicalRoles = [
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.MEDECIN_SUPERVISEUR,
      StaffRole.MEDECIN_SIMPLE,
      StaffRole.MEDECIN_STAGIAIRE,
    ];

    return medicalRoles.includes(this.role);
  }

  /**
   * Vérifier si c'est un rôle infirmier
   */
  isNursingRole(): boolean {
    const nursingRoles = [
      StaffRole.INFIRMIER_CHEF,
      StaffRole.INFIRMIER_SUPERVISEUR,
      StaffRole.INFIRMIER_SIMPLE,
      StaffRole.INFIRMIER_STAGIAIRE,
    ];

    return nursingRoles.includes(this.role);
  }

  /**
   * Vérifier si c'est un rôle administratif
   */
  isAdminRole(): boolean {
    return (
      this.role === StaffRole.ADMIN_HOPITAL ||
      this.role === StaffRole.MEDECIN_DIRECTEUR
    );
  }

  /**
   * Vérifier si peut accéder aux données sensibles
   */
  canAccessSensitiveData(): boolean {
    const sensitiveRoles = [
      StaffRole.ADMIN_HOPITAL,
      StaffRole.MEDECIN_DIRECTEUR,
      StaffRole.MEDECIN_CHEF_SERVICE,
      StaffRole.MEDECIN_SUPERVISEUR,
      StaffRole.MEDECIN_SIMPLE,
      StaffRole.PHARMACIEN,
    ];

    return this.isCurrentlyActive() && sensitiveRoles.includes(this.role);
  }

  /**
   * Obtenir les permissions de base pour ce rôle
   */
  getBasePermissions(): string[] {
    const permissions = {
      [StaffRole.ADMIN_HOPITAL]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_STAFF',
        'MANAGE_STRUCTURE',
        'VIEW_ALL_PATIENTS',
        'EXPORT_DATA',
        'MANAGE_PERMISSIONS',
        'AUDIT_ACCESS',
      ],
      [StaffRole.MEDECIN_DIRECTEUR]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'VIEW_ALL_PATIENTS',
        'MANAGE_MEDICAL_STAFF',
        'APPROVE_TREATMENTS',
        'ACCESS_STATISTICS',
        'BREAK_GLASS',
      ],
      [StaffRole.MEDECIN_CHEF_SERVICE]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_DEPARTMENT_PATIENTS',
        'SUPERVISE_MEDICAL_STAFF',
        'APPROVE_PRESCRIPTIONS',
        'ACCESS_DEPARTMENT_STATS',
      ],
      [StaffRole.MEDECIN_SUPERVISEUR]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'SUPERVISE_PATIENTS',
        'VALIDATE_TREATMENTS',
        'MENTOR_STAFF',
      ],
      [StaffRole.MEDECIN_SIMPLE]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_ASSIGNED_PATIENTS',
        'CREATE_PRESCRIPTIONS',
        'ORDER_EXAMS',
      ],
      [StaffRole.MEDECIN_STAGIAIRE]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'VIEW_ASSIGNED_PATIENTS',
        'DRAFT_PRESCRIPTIONS',
      ],
      [StaffRole.INFIRMIER_CHEF]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_NURSING_STAFF',
        'COORDINATE_CARE',
        'ACCESS_CARE_PLANS',
      ],
      [StaffRole.INFIRMIER_SUPERVISEUR]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'SUPERVISE_NURSING_CARE',
        'VALIDATE_CARE_PLANS',
      ],
      [StaffRole.INFIRMIER_SIMPLE]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'PROVIDE_PATIENT_CARE',
        'UPDATE_CARE_RECORDS',
        'ADMINISTER_MEDICATIONS',
      ],
      [StaffRole.INFIRMIER_STAGIAIRE]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'ASSIST_PATIENT_CARE',
        'VIEW_CARE_RECORDS',
      ],
      [StaffRole.PHARMACIEN]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_MEDICATIONS',
        'VALIDATE_PRESCRIPTIONS',
        'DISPENSE_DRUGS',
      ],
      [StaffRole.LABORANTIN]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_LAB_TESTS',
        'PROCESS_SAMPLES',
        'REPORT_RESULTS',
      ],
      [StaffRole.SECRETAIRE]: [
        'BASIC_ACCESS', // ✅ Permission de base pour tous les utilisateurs authentifiés
        'MANAGE_APPOINTMENTS',
        'UPDATE_PATIENT_INFO',
        'GENERATE_REPORTS',
      ],
      [StaffRole.SUPER_ADMIN]: [
        'BASIC_ACCESS',
        'FULL_ACCESS',
        'MANAGE_SYSTEM',
        'MANAGE_ALL_STRUCTURES',
        'BYpass_ALL_CHECKS',
      ],
      [StaffRole.TECHNICIEN_LABO]: [
        'BASIC_ACCESS',
        'PROCESS_SAMPLES',
        'ENTER_RESULTS',
        'VIEW_LAB_ORDERS',
      ],
      [StaffRole.TECHNICIEN_IMAGERIE]: [
        'BASIC_ACCESS',
        'PERFORM_IMAGING',
        'ENTER_RESULTS',
        'VIEW_IMAGING_ORDERS',
      ],
      [StaffRole.INFORMATICIEN]: [
        'BASIC_ACCESS',
        'VIEW_OBSERVABILITY',
        'VIEW_TECHNICAL_AUDIT',
        'MANAGE_SESSIONS',
        'PROVISION_STAFF',
        'MANAGE_INTEGRATIONS',
      ],
      [StaffRole.ADMIN_PHARMACIE]: [
        'BASIC_ACCESS',
        'MANAGE_MEDICATIONS',
        'MANAGE_PHARMACY_PRICES',
        'MANAGE_PHARMACY_BILLING',
        'VIEW_PHARMACY_FINANCE',
        'MANAGE_STOCK',
      ],
      [StaffRole.ADMIN_LABO_IMAGERIE]: [
        'BASIC_ACCESS',
        'MANAGE_EXAM_CATALOG',
        'MANAGE_EXAM_PRICES',
        'MANAGE_EXAM_BILLING',
        'VIEW_LAB_IMAGING_FINANCE',
      ],
      [StaffRole.ADMIN_ACTES_CHIRURGICAUX]: [
        'BASIC_ACCESS',
        'MANAGE_SURGERY_CATALOG',
        'MANAGE_SURGERY_PRICES',
      ],
      [StaffRole.RECEPTIONNISTE]: [
        'BASIC_ACCESS',
        'MANAGE_APPOINTMENTS',
        'REGISTER_PATIENTS',
        'VIEW_SCHEDULE',
      ],
      [StaffRole.CAISSIER]: [
        'BASIC_ACCESS',
        'RECEIVE_PAYMENTS',
        'VIEW_INVOICES',
        'MANAGE_DAILY_CASH',
      ],
      [StaffRole.COMPTABLE]: [
        'BASIC_ACCESS',
        'VIEW_FINANCIAL_REPORTS',
        'MANAGE_INVOICES',
        'MANAGE_BILLING',
        'PROCESS_REFUNDS',
        'VIEW_ALL_TRANSACTIONS',
      ],
      [StaffRole.AIDE_SOIGNANT]: [
        'BASIC_ACCESS',
        'PROVIDE_BASIC_CARE',
        'ASSIST_NURSING',
        'VIEW_PATIENT_RECORDS',
        'UPDATE_VITAL_SIGNS',
      ],
    };

    return permissions[this.role] || ['BASIC_ACCESS']; // ✅ Par défaut, au moins BASIC_ACCESS
  }

  /**
   * Export pour audit/RGPD
   */
  exportData(): Record<string, any> {
    return {
      id: this.id,
      role: this.role,
      scope: this.scope,
      departmentId: this.departmentId,
      projectName: this.projectName,
      validFrom: this.validFrom,
      validTo: this.validTo,
      assignedBy: this.assignedBy,
      assignedAt: this.assignedAt,
      assignmentReason: this.assignmentReason,
      isRevoked: this.isRevoked,
      revokedAt: this.revokedAt,
      revocationReason: this.revocationReason,
      createdAt: this.createdAt,
    };
  }
}
