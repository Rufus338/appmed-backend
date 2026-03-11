# 🏥 Critique architecturale & Refonte AppMed : Authentification multi-tenant sécurisée

> **Analyse critique par un architecte logiciel senior spécialisé en systèmes hospitaliers**

## 🚨 DÉFAUTS CRITIQUES DE L'ARCHITECTURE ACTUELLE

### 1️⃣ **ERREUR CONCEPTUELLE MAJEURE : Liaison Staff → User**

**❌ PROBLÈME IDENTIFIÉ :**

```typescript
// DÉFAUT CRITIQUE dans staff.entity.ts
@ManyToOne(() => User, (user) => user.staff, {
  onDelete: 'CASCADE',
  nullable: false,
})
user!: User; // ← UN STAFF NE PEUT APPARTENIR QU'À UNE STRUCTURE
```

**🔥 CONSÉQUENCES DÉSASTREUSES :**

- **Violation du monde réel** : Un médecin travaillant dans 3 hôpitaux doit créer 3 comptes différents
- **Fragmentation d'identité** : Même personne = 3 emails différents = cauchemar administratif
- **Faille de sécurité** : Impossible de tracer les actions d'une même personne physique
- **Non-conformité RGPD** : Duplication des données personnelles sans justification
- **Scalabilité impossible** : Croissance = explosion exponentielle des comptes

### 2️⃣ **FAILLE DE SÉCURITÉ : Email unique par structure**

**❌ PROBLÈME IDENTIFIÉ :**

```typescript
@Unique('UQ_STAFF_EMAIL_STRUCTURE', ['email', 'user'])
```

**🔥 RISQUES SÉCURITAIRES :**

- **Usurpation d'identité** : `dr.martin@gmail.com` peut exister dans 50 hôpitaux différents
- **Confusion lors du reset password** : Quel compte réinitialiser ?
- **Audit impossible** : Impossible de tracer les actions inter-hôpitaux
- **Violation de la séparation des préoccupations** : Email = identité humaine ≠ accès structure

### 3️⃣ **ARCHITECTURE D'AUTHENTIFICATION DÉFAILLANTE**

**❌ PROBLÈMES MULTIPLES :**

```typescript
// auth.service.unified.ts - LOGIQUE DANGEREUSE
async login(loginDto: LoginDto): Promise<AuthResponseDto> {
  // Tentative staff d'abord, puis user
  const staff = await this.staffRepository.findOne({
    where: { email, isActive: true, isDeleted: false },
    relations: ['user'],
  });

  if (staff && await this.hashService.compare(password, staff.password)) {
    return this.generateStaffTokens(staff); // ← QUEL HÔPITAL ?
  }
}
```

**🔥 DÉFAUTS CRITIQUES :**

- **Pas de sélection de contexte** : Le médecin se connecte... mais dans quel hôpital ?
- **Token ambigu** : Le JWT ne spécifie pas clairement le contexte de travail
- **Isolation tenant défaillante** : Le StaffGuard fait des acrobaties pour deviner le tenant
- **Escalade de privilèges** : Un USER devient magiquement ADMIN_LOCAL (ligne 140-150 du guard)

### 4️⃣ **MODÈLE DE RÔLES INADAPTÉ AUX HÔPITAUX MODERNES**

**❌ RÔLES TROP SIMPLISTES :**

```typescript
export enum StaffRole {
  MEDECIN = 'MEDECIN', // ← Médecin chef ou stagiaire ?
  INFIRMIER = 'INFIRMIER', // ← Chef de service ou simple ?
  PHARMACIEN = 'PHARMACIEN',
  LABO = 'LABO',
  SECRETAIRE = 'SECRETAIRE',
  ADMIN_LOCAL = 'ADMIN_LOCAL',
}
```

**🔥 INADÉQUATION MÉTIER :**

- **Pas de hiérarchie** : Un médecin stagiaire = médecin chef
- **Pas de spécialisation** : Cardiologue = Psychiatre
- **Pas de départements** : Urgences = Chirurgie
- **Permissions binaires** : Tout ou rien, pas de granularité

---

## ✅ ARCHITECTURE SÉCURISÉE RECOMMANDÉE

### 🏗️ **MODÈLE DE DONNÉES CORRIGÉ**

```typescript
// 1. IDENTITÉ HUMAINE GLOBALE
@Entity('human_identity')
export class HumanIdentity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true }) // EMAIL GLOBALEMENT UNIQUE
  email!: string;

  @Column()
  firstName!: string;

  @Column()
  lastName!: string;

  @Column({ unique: true })
  nationalId!: string; // Numéro national d'identification

  @Column()
  hashedPassword!: string; // UN SEUL MOT DE PASSE GLOBAL

  @Column()
  phoneNumber!: string;

  @Column({ type: 'date' })
  dateOfBirth!: Date;

  // Données professionnelles globales
  @Column({ nullable: true })
  medicalLicenseNumber?: string; // Ordre des médecins

  @Column({ nullable: true })
  nursingLicenseNumber?: string; // Ordre des infirmiers

  @OneToMany(
    () => StructureMembership,
    (membership) => membership.humanIdentity,
  )
  memberships!: StructureMembership[];

  @CreateDateColumn()
  createdAt!: Date;
}

// 2. STRUCTURE DE SANTÉ (ex-User)
@Entity('healthcare_structure')
export class HealthcareStructure {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ unique: true })
  legalName!: string;

  @Column({ unique: true })
  registrationNumber!: string; // Autorisation ministérielle

  @Column({ type: 'enum', enum: StructureType })
  type!: StructureType;

  @Column()
  address!: string;

  @Column()
  phone!: string;

  @OneToMany(() => StructureMembership, (membership) => membership.structure)
  memberships!: StructureMembership[];

  @OneToMany(() => Department, (dept) => dept.structure)
  departments!: Department[];
}

// 3. APPARTENANCE STRUCTURE (PIVOT SÉCURISÉ)
@Entity('structure_membership')
export class StructureMembership {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => HumanIdentity, (identity) => identity.memberships)
  humanIdentity!: HumanIdentity;

  @ManyToOne(() => HealthcareStructure, (structure) => structure.memberships)
  structure!: HealthcareStructure;

  @ManyToOne(() => Department, { nullable: true })
  department?: Department;

  // RÔLES HIÉRARCHIQUES MÉTIER
  @Column({ type: 'enum', enum: ProfessionalRole })
  professionalRole!: ProfessionalRole;

  @Column({ type: 'enum', enum: HierarchyLevel })
  hierarchyLevel!: HierarchyLevel;

  @Column({ type: 'enum', enum: ResponsibilityScope })
  responsibilityScope!: ResponsibilityScope;

  // Métadonnées d'appartenance
  @Column()
  startDate!: Date;

  @Column({ nullable: true })
  endDate?: Date;

  @Column({ default: true })
  isActive!: boolean;

  @Column({ type: 'json', nullable: true })
  specificPermissions?: Permission[]; // Permissions spécifiques

  // Audit trail
  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}

// 4. RÔLES MÉTIER RÉALISTES
export enum ProfessionalRole {
  // Médecins
  PHYSICIAN = 'PHYSICIAN',
  SURGEON = 'SURGEON',
  ANESTHESIOLOGIST = 'ANESTHESIOLOGIST',
  RADIOLOGIST = 'RADIOLOGIST',
  PATHOLOGIST = 'PATHOLOGIST',
  PSYCHIATRIST = 'PSYCHIATRIST',
  PEDIATRICIAN = 'PEDIATRICIAN',
  CARDIOLOGIST = 'CARDIOLOGIST',
  NEUROLOGIST = 'NEUROLOGIST',
  EMERGENCY_PHYSICIAN = 'EMERGENCY_PHYSICIAN',

  // Personnel soignant
  REGISTERED_NURSE = 'REGISTERED_NURSE',
  NURSE_PRACTITIONER = 'NURSE_PRACTITIONER',
  MIDWIFE = 'MIDWIFE',
  PHYSIOTHERAPIST = 'PHYSIOTHERAPIST',

  // Personnel technique
  PHARMACIST = 'PHARMACIST',
  LABORATORY_TECHNICIAN = 'LABORATORY_TECHNICIAN',
  RADIOLOGIC_TECHNOLOGIST = 'RADIOLOGIC_TECHNOLOGIST',

  // Personnel administratif
  MEDICAL_SECRETARY = 'MEDICAL_SECRETARY',
  HOSPITAL_ADMINISTRATOR = 'HOSPITAL_ADMINISTRATOR',
  MEDICAL_RECORDS_CLERK = 'MEDICAL_RECORDS_CLERK',
}

export enum HierarchyLevel {
  TRAINEE = 'TRAINEE', // Stagiaire
  JUNIOR = 'JUNIOR', // Junior
  SENIOR = 'SENIOR', // Senior
  SUPERVISOR = 'SUPERVISOR', // Superviseur
  HEAD_OF_UNIT = 'HEAD_OF_UNIT', // Chef d'unité
  HEAD_OF_DEPARTMENT = 'HEAD_OF_DEPARTMENT', // Chef de service
  MEDICAL_DIRECTOR = 'MEDICAL_DIRECTOR', // Directeur médical
  CEO = 'CEO', // Directeur général
}

export enum ResponsibilityScope {
  PATIENT_CARE = 'PATIENT_CARE',
  DEPARTMENT_MANAGEMENT = 'DEPARTMENT_MANAGEMENT',
  HOSPITAL_ADMINISTRATION = 'HOSPITAL_ADMINISTRATION',
  MEDICAL_SUPERVISION = 'MEDICAL_SUPERVISION',
  QUALITY_ASSURANCE = 'QUALITY_ASSURANCE',
  RESEARCH = 'RESEARCH',
  TEACHING = 'TEACHING',
}
```

### 🔐 **AUTHENTIFICATION SÉCURISÉE MULTI-CONTEXTE**

```typescript
@Injectable()
export class SecureAuthService {
  /**
   * ÉTAPE 1 : Authentification de l'identité humaine
   */
  async authenticateIdentity(
    email: string,
    password: string,
  ): Promise<HumanIdentity> {
    const identity = await this.identityRepository.findOne({
      where: { email, isActive: true },
      relations: [
        'memberships',
        'memberships.structure',
        'memberships.department',
      ],
    });

    if (
      !identity ||
      !(await this.hashService.compare(password, identity.hashedPassword))
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return identity;
  }

  /**
   * ÉTAPE 2 : Sélection du contexte de travail
   */
  async getAvailableContexts(identityId: string): Promise<WorkContext[]> {
    const memberships = await this.membershipRepository.find({
      where: {
        humanIdentity: { id: identityId },
        isActive: true,
        startDate: LessThanOrEqual(new Date()),
        endDate: Or(IsNull(), MoreThan(new Date())),
      },
      relations: ['structure', 'department'],
    });

    return memberships.map((membership) => ({
      membershipId: membership.id,
      structureName: membership.structure.legalName,
      departmentName: membership.department?.name,
      role: membership.professionalRole,
      hierarchyLevel: membership.hierarchyLevel,
      permissions: this.calculatePermissions(membership),
    }));
  }

  /**
   * ÉTAPE 3 : Génération du token contextualisé
   */
  async generateContextualToken(
    identityId: string,
    membershipId: string,
  ): Promise<AuthResponse> {
    const membership = await this.validateMembership(identityId, membershipId);

    const payload: SecureJwtPayload = {
      sub: identityId, // Identité humaine
      membershipId: membershipId, // Contexte de travail
      structureId: membership.structure.id,
      departmentId: membership.department?.id,
      role: membership.professionalRole,
      hierarchyLevel: membership.hierarchyLevel,
      scope: membership.responsibilityScope,
      permissions: this.calculatePermissions(membership),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600, // 1h
    };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.generateRefreshToken(identityId, membershipId);

    // Audit de connexion
    await this.auditService.logAuthentication({
      identityId,
      structureId: membership.structure.id,
      membershipId,
      ipAddress: this.getClientIp(),
      userAgent: this.getUserAgent(),
      success: true,
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: 3600,
      context: {
        structureName: membership.structure.legalName,
        role: membership.professionalRole,
        permissions: payload.permissions,
      },
    };
  }
}
```

### 🛡️ **GUARD SÉCURISÉ MULTI-TENANT**

```typescript
@Injectable()
export class SecureContextGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const token = this.extractToken(request);

    if (!token) {
      throw new UnauthorizedException('Token required');
    }

    try {
      const payload =
        await this.jwtService.verifyAsync<SecureJwtPayload>(token);

      // Validation stricte du contexte
      const membership = await this.validateActiveMembership(
        payload.sub,
        payload.membershipId,
        payload.structureId,
      );

      if (!membership) {
        throw new UnauthorizedException('Invalid or expired membership');
      }

      // Injection du contexte sécurisé
      request.securityContext = {
        identityId: payload.sub,
        membershipId: payload.membershipId,
        structureId: payload.structureId,
        departmentId: payload.departmentId,
        role: payload.role,
        hierarchyLevel: payload.hierarchyLevel,
        permissions: payload.permissions,
        membership: membership,
      };

      // Vérification des permissions requises
      const requiredPermissions = this.reflector.get<Permission[]>(
        'permissions',
        context.getHandler(),
      );
      if (requiredPermissions?.length > 0) {
        const hasPermission = requiredPermissions.every((permission) =>
          payload.permissions.includes(permission),
        );

        if (!hasPermission) {
          throw new ForbiddenException('Insufficient permissions');
        }
      }

      return true;
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      throw new UnauthorizedException('Invalid token');
    }
  }

  private async validateActiveMembership(
    identityId: string,
    membershipId: string,
    structureId: string,
  ): Promise<StructureMembership | null> {
    return this.membershipRepository.findOne({
      where: {
        id: membershipId,
        humanIdentity: { id: identityId },
        structure: { id: structureId },
        isActive: true,
        startDate: LessThanOrEqual(new Date()),
        endDate: Or(IsNull(), MoreThan(new Date())),
      },
      relations: ['humanIdentity', 'structure', 'department'],
    });
  }
}
```

---

## 🎯 **MATRICE RBAC/ABAC POUR HÔPITAL MODERNE**

### 📊 **Permissions granulaires par domaine**

```typescript
export enum Permission {
  // === GESTION DES PATIENTS ===
  PATIENT_CREATE = 'patient:create',
  PATIENT_READ_BASIC = 'patient:read:basic',
  PATIENT_READ_FULL = 'patient:read:full',
  PATIENT_READ_SENSITIVE = 'patient:read:sensitive', // Psychiatrie, VIH, etc.
  PATIENT_UPDATE_BASIC = 'patient:update:basic',
  PATIENT_UPDATE_MEDICAL = 'patient:update:medical',
  PATIENT_DELETE = 'patient:delete',
  PATIENT_TRANSFER = 'patient:transfer',

  // === CONSULTATIONS ===
  CONSULTATION_CREATE = 'consultation:create',
  CONSULTATION_READ_OWN = 'consultation:read:own',
  CONSULTATION_READ_DEPARTMENT = 'consultation:read:department',
  CONSULTATION_READ_ALL = 'consultation:read:all',
  CONSULTATION_UPDATE_OWN = 'consultation:update:own',
  CONSULTATION_UPDATE_ANY = 'consultation:update:any',
  CONSULTATION_VALIDATE = 'consultation:validate',
  CONSULTATION_DELETE = 'consultation:delete',

  // === PRESCRIPTIONS ===
  PRESCRIPTION_CREATE = 'prescription:create',
  PRESCRIPTION_READ = 'prescription:read',
  PRESCRIPTION_UPDATE = 'prescription:update',
  PRESCRIPTION_VALIDATE = 'prescription:validate',
  PRESCRIPTION_DISPENSE = 'prescription:dispense',

  // === EXAMENS ===
  EXAM_ORDER = 'exam:order',
  EXAM_PERFORM = 'exam:perform',
  EXAM_READ_RESULTS = 'exam:read:results',
  EXAM_VALIDATE_RESULTS = 'exam:validate:results',
  EXAM_READ_RADIOLOGY = 'exam:read:radiology',
  EXAM_READ_LABORATORY = 'exam:read:laboratory',

  // === HOSPITALISATION ===
  HOSPITALIZATION_ADMIT = 'hospitalization:admit',
  HOSPITALIZATION_DISCHARGE = 'hospitalization:discharge',
  HOSPITALIZATION_TRANSFER = 'hospitalization:transfer',
  HOSPITALIZATION_READ_DEPARTMENT = 'hospitalization:read:department',
  HOSPITALIZATION_READ_ALL = 'hospitalization:read:all',

  // === PHARMACIE ===
  PHARMACY_DISPENSE = 'pharmacy:dispense',
  PHARMACY_MANAGE_STOCK = 'pharmacy:manage:stock',
  PHARMACY_VIEW_INVENTORY = 'pharmacy:view:inventory',
  PHARMACY_VALIDATE_PRESCRIPTION = 'pharmacy:validate:prescription',

  // === ADMINISTRATION ===
  ADMIN_MANAGE_STAFF = 'admin:manage:staff',
  ADMIN_VIEW_REPORTS = 'admin:view:reports',
  ADMIN_MANAGE_DEPARTMENTS = 'admin:manage:departments',
  ADMIN_SYSTEM_CONFIG = 'admin:system:config',

  // === AUDIT & SÉCURITÉ ===
  AUDIT_VIEW_LOGS = 'audit:view:logs',
  AUDIT_EXPORT_DATA = 'audit:export:data',
  SECURITY_MANAGE_ROLES = 'security:manage:roles',
}
```

### 🏥 **Matrice de permissions par rôle hospitalier**

```typescript
export const HOSPITAL_ROLE_PERMISSIONS: Record<string, Permission[]> = {
  // === MÉDECINS ===
  'PHYSICIAN:TRAINEE': [
    Permission.PATIENT_READ_BASIC,
    Permission.CONSULTATION_CREATE,
    Permission.CONSULTATION_READ_OWN,
    Permission.EXAM_ORDER,
    Permission.EXAM_READ_RESULTS,
  ],

  'PHYSICIAN:SENIOR': [
    Permission.PATIENT_CREATE,
    Permission.PATIENT_READ_FULL,
    Permission.PATIENT_UPDATE_MEDICAL,
    Permission.CONSULTATION_CREATE,
    Permission.CONSULTATION_READ_DEPARTMENT,
    Permission.CONSULTATION_UPDATE_OWN,
    Permission.CONSULTATION_VALIDATE,
    Permission.PRESCRIPTION_CREATE,
    Permission.PRESCRIPTION_UPDATE,
    Permission.EXAM_ORDER,
    Permission.EXAM_READ_RESULTS,
    Permission.EXAM_VALIDATE_RESULTS,
    Permission.HOSPITALIZATION_ADMIT,
    Permission.HOSPITALIZATION_DISCHARGE,
  ],

  'PHYSICIAN:HEAD_OF_DEPARTMENT': [
    // Toutes les permissions SENIOR +
    Permission.PATIENT_READ_SENSITIVE,
    Permission.PATIENT_TRANSFER,
    Permission.CONSULTATION_READ_ALL,
    Permission.CONSULTATION_UPDATE_ANY,
    Permission.CONSULTATION_DELETE,
    Permission.HOSPITALIZATION_READ_ALL,
    Permission.HOSPITALIZATION_TRANSFER,
    Permission.ADMIN_VIEW_REPORTS,
  ],

  'PHYSICIAN:MEDICAL_DIRECTOR': [
    // Toutes les permissions + administration
    Permission.ADMIN_MANAGE_STAFF,
    Permission.ADMIN_MANAGE_DEPARTMENTS,
    Permission.AUDIT_VIEW_LOGS,
    Permission.SECURITY_MANAGE_ROLES,
  ],

  // === INFIRMIERS ===
  'REGISTERED_NURSE:JUNIOR': [
    Permission.PATIENT_READ_BASIC,
    Permission.CONSULTATION_READ_OWN,
    Permission.EXAM_PERFORM,
    Permission.PRESCRIPTION_READ,
  ],

  'REGISTERED_NURSE:SENIOR': [
    Permission.PATIENT_READ_FULL,
    Permission.PATIENT_UPDATE_BASIC,
    Permission.CONSULTATION_READ_DEPARTMENT,
    Permission.EXAM_PERFORM,
    Permission.EXAM_READ_RESULTS,
    Permission.PRESCRIPTION_DISPENSE,
    Permission.HOSPITALIZATION_READ_DEPARTMENT,
  ],

  'REGISTERED_NURSE:HEAD_OF_UNIT': [
    // Permissions SENIOR + gestion d'équipe
    Permission.CONSULTATION_READ_ALL,
    Permission.HOSPITALIZATION_READ_ALL,
    Permission.ADMIN_VIEW_REPORTS,
  ],

  // === PHARMACIENS ===
  'PHARMACIST:SENIOR': [
    Permission.PATIENT_READ_BASIC,
    Permission.PRESCRIPTION_READ,
    Permission.PRESCRIPTION_VALIDATE,
    Permission.PRESCRIPTION_DISPENSE,
    Permission.PHARMACY_DISPENSE,
    Permission.PHARMACY_MANAGE_STOCK,
    Permission.PHARMACY_VIEW_INVENTORY,
    Permission.PHARMACY_VALIDATE_PRESCRIPTION,
  ],

  // === LABORATOIRE ===
  'LABORATORY_TECHNICIAN:SENIOR': [
    Permission.PATIENT_READ_BASIC,
    Permission.EXAM_PERFORM,
    Permission.EXAM_READ_LABORATORY,
    Permission.EXAM_VALIDATE_RESULTS,
  ],

  // === RADIOLOGIE ===
  'RADIOLOGIC_TECHNOLOGIST:SENIOR': [
    Permission.PATIENT_READ_BASIC,
    Permission.EXAM_PERFORM,
    Permission.EXAM_READ_RADIOLOGY,
  ],

  // === ADMINISTRATION ===
  'HOSPITAL_ADMINISTRATOR:SENIOR': [
    Permission.PATIENT_READ_BASIC,
    Permission.ADMIN_VIEW_REPORTS,
    Permission.ADMIN_MANAGE_DEPARTMENTS,
    Permission.AUDIT_VIEW_LOGS,
  ],

  'MEDICAL_SECRETARY:SENIOR': [
    Permission.PATIENT_CREATE,
    Permission.PATIENT_READ_BASIC,
    Permission.PATIENT_UPDATE_BASIC,
    Permission.CONSULTATION_READ_DEPARTMENT,
  ],
};
```

### 🔒 **Contrôles ABAC contextuels**

```typescript
@Injectable()
export class ContextualPermissionService {
  /**
   * Vérification ABAC avec contexte métier
   */
  async checkPermission(
    context: SecurityContext,
    permission: Permission,
    resource?: any,
  ): Promise<boolean> {
    // 1. Vérification RBAC de base
    const roleKey = `${context.role}:${context.hierarchyLevel}`;
    const rolePermissions = HOSPITAL_ROLE_PERMISSIONS[roleKey] || [];

    if (!rolePermissions.includes(permission)) {
      return false;
    }

    // 2. Contrôles ABAC contextuels
    switch (permission) {
      case Permission.PATIENT_READ_SENSITIVE:
        // Seuls les médecins du département de psychiatrie ou chefs de service
        return (
          context.hierarchyLevel === HierarchyLevel.HEAD_OF_DEPARTMENT ||
          context.departmentId === 'PSYCHIATRY_DEPT_ID'
        );

      case Permission.CONSULTATION_READ_DEPARTMENT:
        // Lecture limitée au département
        if (
          resource?.departmentId &&
          resource.departmentId !== context.departmentId
        ) {
          return false;
        }
        break;

      case Permission.CONSULTATION_UPDATE_OWN:
        // Modification uniquement de ses propres consultations
        if (resource?.createdBy !== context.identityId) {
          return false;
        }
        break;

      case Permission.PRESCRIPTION_DISPENSE:
        // Dispensation selon les règles métier
        return this.checkDispensationRules(context, resource);

      case Permission.HOSPITALIZATION_DISCHARGE:
        // Sortie uniquement par le médecin responsable ou chef de service
        return (
          resource?.responsiblePhysicianId === context.identityId ||
          context.hierarchyLevel === HierarchyLevel.HEAD_OF_DEPARTMENT
        );
    }

    return true;
  }

  /**
   * Règles métier pour la dispensation
   */
  private checkDispensationRules(
    context: SecurityContext,
    prescription: any,
  ): boolean {
    // Vérifications métier spécifiques
    if (
      prescription.isNarcotic &&
      context.role !== ProfessionalRole.PHARMACIST
    ) {
      return false;
    }

    if (
      prescription.requiresPharmacistValidation &&
      !prescription.isValidated
    ) {
      return context.role === ProfessionalRole.PHARMACIST;
    }

    return true;
  }
}
```

---

## 🏗️ **ARCHITECTURE FINALE PRODUCTION-READY**

### 📐 **Diagramme d'architecture**

```
┌─────────────────────────────────────────────────────────────────┐
│                        FRONTEND LAYER                           │
├─────────────────────────────────────────────────────────────────┤
│  Context Selector  │  Role Dashboard  │  Permission UI         │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                      API GATEWAY LAYER                          │
├─────────────────────────────────────────────────────────────────┤
│  Rate Limiting  │  JWT Validation  │  Context Injection        │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                    AUTHENTICATION SERVICE                       │
├─────────────────────────────────────────────────────────────────┤
│  Identity Auth  │  Context Selection  │  Token Generation      │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                   AUTHORIZATION SERVICE                         │
├─────────────────────────────────────────────────────────────────┤
│  RBAC Engine   │  ABAC Rules   │  Permission Calculator        │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                     BUSINESS SERVICES                           │
├─────────────────────────────────────────────────────────────────┤
│  Patient Svc  │  Consultation Svc  │  Pharmacy Svc  │  Audit   │
└─────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌─────────────────────────────────────────────────────────────────┐
│                       DATA LAYER                                │
├─────────────────────────────────────────────────────────────────┤
│  Identity DB  │  Structure DB  │  Medical DB  │  Audit DB      │
└─────────────────────────────────────────────────────────────────┘
```

### 🔐 **Flux d'authentification sécurisé**

```typescript
// 1. LOGIN FLOW
POST /auth/login
{
  "email": "dr.martin@gmail.com",
  "password": "securePassword123"
}

// 2. CONTEXT SELECTION
GET /auth/contexts
Response: [
  {
    "membershipId": "uuid-1",
    "structureName": "Hôpital Central",
    "departmentName": "Cardiologie",
    "role": "CARDIOLOGIST",
    "hierarchyLevel": "SENIOR"
  },
  {
    "membershipId": "uuid-2",
    "structureName": "Clinique Privée",
    "departmentName": "Urgences",
    "role": "EMERGENCY_PHYSICIAN",
    "hierarchyLevel": "HEAD_OF_DEPARTMENT"
  }
]

// 3. CONTEXT ACTIVATION
POST /auth/activate-context
{
  "membershipId": "uuid-1"
}

Response: {
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "context": {
    "structureName": "Hôpital Central",
    "role": "CARDIOLOGIST",
    "permissions": ["patient:read:full", "consultation:create", ...]
  }
}
```

### 🛡️ **Sécurité multi-niveaux**

```typescript
// 1. ISOLATION TENANT STRICTE
@Injectable()
export class TenantIsolationService {
  async enforceIsolation<T>(
    query: SelectQueryBuilder<T>,
    context: SecurityContext,
  ): Promise<SelectQueryBuilder<T>> {
    // Isolation automatique par structure
    return query.andWhere('entity.structureId = :structureId', {
      structureId: context.structureId,
    });
  }
}

// 2. AUDIT COMPLET
@Injectable()
export class ComprehensiveAuditService {
  async logMedicalAction(action: MedicalAuditEvent): Promise<void> {
    await this.auditRepository.save({
      identityId: action.identityId,
      membershipId: action.membershipId,
      structureId: action.structureId,
      action: action.type,
      resourceType: action.resourceType,
      resourceId: action.resourceId,
      patientId: action.patientId, // Traçabilité patient
      departmentId: action.departmentId,
      ipAddress: action.ipAddress,
      userAgent: action.userAgent,
      timestamp: new Date(),
      metadata: action.metadata,
    });
  }
}

// 3. PROTECTION CONTRE L'ESCALADE
@Injectable()
export class PrivilegeEscalationGuard {
  async validateRoleChange(
    targetMembershipId: string,
    newRole: ProfessionalRole,
    newHierarchyLevel: HierarchyLevel,
    requestorContext: SecurityContext,
  ): Promise<boolean> {
    // Seuls les niveaux supérieurs peuvent modifier les rôles
    const targetMembership = await this.getMembership(targetMembershipId);

    if (requestorContext.hierarchyLevel <= targetMembership.hierarchyLevel) {
      throw new ForbiddenException('Cannot modify peer or superior roles');
    }

    // Validation métier des changements de rôle
    return this.validateRoleTransition(
      targetMembership.professionalRole,
      newRole,
    );
  }
}
```

### 📊 **Monitoring et observabilité**

```typescript
// Métriques de sécurité
@Injectable()
export class SecurityMetricsService {
  @Cron('0 */5 * * * *') // Toutes les 5 minutes
  async collectSecurityMetrics(): Promise<void> {
    // Détection d'anomalies
    const suspiciousLogins = await this.detectSuspiciousLogins();
    const privilegeEscalations = await this.detectPrivilegeEscalations();
    const crossTenantAttempts = await this.detectCrossTenantAttempts();

    // Alertes automatiques
    if (suspiciousLogins.length > 0) {
      await this.alertingService.sendSecurityAlert({
        type: 'SUSPICIOUS_LOGIN_PATTERN',
        details: suspiciousLogins,
      });
    }
  }
}
```

---

## 🎯 **RECOMMANDATIONS FINALES**

### ✅ **ACTIONS IMMÉDIATES CRITIQUES**

1. **ARRÊTER** l'utilisation de l'architecture actuelle en production
2. **MIGRER** vers le modèle HumanIdentity + StructureMembership
3. **IMPLÉMENTER** l'authentification contextuelle obligatoire
4. **DÉPLOYER** les guards sécurisés avec isolation tenant stricte
5. **ACTIVER** l'audit complet de toutes les actions médicales

### 🚀 **ROADMAP DE MIGRATION**

**Phase 1 (Critique - 2 semaines)**

- Création des nouvelles entités
- Migration des données existantes
- Déploiement du nouveau système d'auth

**Phase 2 (Sécurité - 1 semaine)**

- Implémentation des guards sécurisés
- Tests de pénétration
- Audit de sécurité complet

**Phase 3 (Conformité - 1 semaine)**

- Validation RGPD
- Documentation de sécurité
- Formation des équipes

### 🏆 **BÉNÉFICES ATTENDUS**

- **Sécurité hospitalière** : Isolation tenant parfaite, audit complet
- **Conformité réglementaire** : RGPD, traçabilité médicale
- **Scalabilité** : Architecture multi-tenant native
- **Expérience utilisateur** : Contexte de travail clair et sécurisé
- **Maintenabilité** : Code propre, séparation des préoccupations

---

> **⚠️ AVERTISSEMENT FINAL :** L'architecture actuelle présente des failles de sécurité critiques incompatibles avec un environnement médical. Une migration immédiate vers l'architecture recommandée est **OBLIGATOIRE** avant toute mise en production.
