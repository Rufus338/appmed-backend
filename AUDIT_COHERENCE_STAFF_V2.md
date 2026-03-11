# 🔍 AUDIT COMPLET COHÉRENCE - Staff V2 Model

**Date:** 26 Février 2026  
**Statut:** ⚠️ CRITIQUE - Plusieurs incohérences identifiées avant implémentation  
**Action requise:** Corrections obligatoires avant déploiement

---

## 📋 RÉSUMÉ EXÉCUTIF

Le modèle Staff V2 est **architecturalement solide** avec bonne séparation Identity/Membership/Role. Cependant, **6 points critiques** nécessitent corrections avant production :

| Point                              | Statut          | Sévérité   | Impact                                                 |
| ---------------------------------- | --------------- | ---------- | ------------------------------------------------------ |
| 1️⃣ Formation vs Speciality         | ❌ NON CONFORME | 🔴 HAUTE   | Données incohérentes si médecin a formation=INFIRMIER  |
| 2️⃣ Création Identity non contrôlée | ⚠️ RISQUE RGPD  | 🔴 HAUTE   | Structures peuvent créer Identities sans validation    |
| 3️⃣ Statut Membership               | ✅ IMPLÉMENTÉ   | 🟡 BASSE   | OK (PENDING/ACTIVE/SUSPENDED/TERMINATED)               |
| 4️⃣ Multi-rôles non empêché         | ❌ VIOLATION    | 🔴 HAUTE   | Confusion avec MembershipRole qui interdit multi-rôles |
| 5️⃣ Soft delete Identity            | ❌ MANQUANT     | 🟡 MOYENNE | Violations RGPD si hard delete d'Identities            |
| 6️⃣ JWT contextualisé structureId   | ⚠️ PARTIEL      | 🔴 HAUTE   | Ancienne stratégie inclut structureId, nouvelle non    |

---

## ✅ CE QUI EST CONFORME

### 1. Séparation Identity / Membership / Role ✔

```
✓ Identity (global) → indépendant des structures
✓ StaffMembership (structure) → appartenance unique
✓ MembershipRole (permissions) → par rôle/scope
✓ Pas de donnée structure dans Identity ✔
✓ Pas de donnée Identity dans Membership ✔
```

### 2. Validation des dates & temporalité ✔

```typescript
// StaffMembership
startDate: Date (obligatoire)
endDate: Date (nullable, auto-termination si dépassée)
lastActivityAt: Date (tracking actif)

// MembershipRole
validFrom: Date (obligatoire)
validTo: Date (nullable, auto-révocation si expiré)

// Hook BeforeInsert/Update: ✔ Valide cohérence dates
```

### 3. Vérification email avant invitation ✔

```typescript
// InvitationService.createInvitation()
1. Vérifier si Identity existe par email
2. Vérifier si Membership existe (actif/en attente)
3. Sinon créer invitation
// ✔ CONFORME
```

### 4. Distinction cas Identity existante vs nouvelle ✔

```typescript
if (existingIdentity) {
  // CAS A: Créer juste le Membership PENDING
  // ✔ Email d'invitation simple
} else {
  // CAS B: Créer complete (Identity + AuthAccount + Membership)
  // ✔ Email avec mot de passe temporaire
}
// ✔ CONFORME
```

### 5. Statut Membership gestion lifecycle ✔

```typescript
enum MembershipStatus {
  PENDING = 'PENDING', // En attente d'acceptation
  ACTIVE = 'ACTIVE', // Actif dans la structure
  SUSPENDED = 'SUSPENDED', // Suspendu temporaire
  TERMINATED = 'TERMINATED', // Fin définitive
}

// ✔ Gestion automatique des expirations ✔
```

### 6. Audit & Traçabilité ✔

```
Identity:
  - createdBy, updatedBy, createdAt, updatedAt ✔
  - verifiedBy, verifiedAt ✔

StaffMembership:
  - createdBy, updatedBy ✔
  - lastActivityAt ✔

MembershipRole:
  - assignedBy, assignedAt ✔
  - revokedBy, revokedAt ✔
  - isRevoked (soft delete) ✔
```

---

## ❌ INCOHÉRENCES CRITIQUES À CORRIGER

### 1️⃣ FORMATION vs SPECIALITY - NON CONFORME

**Problème identifié:**

```typescript
// Identity.entity.ts (ACTUEL)
@Column({ enum: StaffProfession })
profession?: StaffProfession  // "MEDECIN", "INFIRMIER", etc.

@Column({ type: 'simple-array' })
specialities?: string[]  // ["Neurochirurgie", "Chirurgie générale"]
```

**Risque majeur:**

```typescript
// Cas INVALIDE mais actuellement autorisé
const identity = {
  profession: StaffProfession.INFIRMIER, // 🔴 Formation infirmier
  specialities: ['Cardiologie'], // 🔴 Mais spécialité médicale!
  // ➜ INCOHÉRENCE : Infirmier ne peut pas avoir spécialité médicale
};
```

**Impact:**

- 🔴 Données corrompues à la source
- 🔴 Permissions incorrectes dérivées de spécialité
- 🔴 Rapports et audits faussés

**CORRECTION RECOMMANDÉE:**

```typescript
// Option 1 (RECOMMANDÉE): Validation stricte
@Column({ enum: StaffProfession })
profession!: StaffProfession;  // Obligatoire

@Column({ type: 'simple-array', nullable: true })
@BeforeInsert()
@BeforeUpdate()
validateSpecialities() {
  // ✅ UNIQUEMENT pour médecins + pharmaciens + laboratins
  const professionsWithSpecialities = [
    StaffProfession.MEDECIN,
    StaffProfession.PHARMACIEN,
    StaffProfession.TECHNICIEN
  ];

  if (!professionsWithSpecialities.includes(this.profession)) {
    if (this.specialities?.length > 0) {
      throw new Error(
        `La profession ${this.profession} ne peut pas avoir de spécialités`
      );
    }
    this.specialities = []; // Force vide
  }

  if (this.profession === StaffProfession.MEDECIN && !this.specialities?.length) {
    throw new Error('Un médecin doit avoir au moins une spécialité');
  }
}

// Utilisation sécurisée:
const medecin = {
  profession: StaffProfession.MEDECIN,     // ✅ OK
  specialities: ["Cardiologie", "Urgences"] // ✅ OK
};

const infirmier = {
  profession: StaffProfession.INFIRMIER,   // ✅ OK
  specialities: [],                         // ✅ Forcé vide
  // ou ne pas inclure le champ du tout
};
```

**Implémentation:**

- 📝 Ajouter validation `validateSpecialities()` dans Identity.beforeInsert/Update hooks
- 📝 Rendre `specialities` nullable plutôt que simple-array
- 📝 Créer enum ou constante `PROFESSIONS_AVEC_SPECIALITES`
- 📝 Tests: Tester rejet d'infractions (INFIRMIER+spécialité, etc.)

**Fichier à modifier:**
`src/auth/entities/identity.entity.ts` (ligne ~140)

---

### 2️⃣ CRÉATION IDENTITY - RISQUE RGPD MAJEUR

**Problème identifié:**

```typescript
// InvitationService.createInvitation() - ACTUEL
if (!existingIdentity) {
  // CAS B: Identity n'existe pas
  // ➜ Le service crée une Identity directement!
  membershipId = 'pending-' + invitationId;
  // Identity créée lors de l'acceptation
}

// ➜ PROBLÈME: Qui peut créer une Identity?
// ➜ RISQUE: Une structure crée Identity pour quelqu'un d'autre
```

**Risque RGPD / Conformité:**

1. 🔴 Une structure crée Identity sans validation nationale
2. 🔴 Données personnelles (email, nom, téléphone) enregistrées sans consentement explicite
3. 🔴 Pas de vérification de droits avant création
4. 🔴 Violation du principe de "minimisation"

**Question stratégique:**

```
Scénario: Dr Jean Martin travaille dans 2 hôpitaux
- Hôpital A invite: crée Identity pour "Jean Martin"
- Hôpital B invite même personne: ??? Crée dupliquer ou réutilise?

Réponse actuelle: Email unique, donc réutilise ✔
Mais: Vérification insuffisante
```

**CORRECTION RECOMMANDÉE:**

```typescript
/**
 * Flux sécurisé de création Identity
 */

// OPTION 1 (RECOMMANDÉE POUR PRODUCTION):
// Vérification email obligatoire AVANT création

async createInvitation(dto: CreateInvitationDto) {
  const { email, structureId, roles, invitedBy } = dto;

  // 1. Vérifier si Identity existe
  let identity = await this.identityRepository.findOne({
    where: { email: email.toLowerCase() }
  });

  if (!identity) {
    // 🔴 Cas Identity n'existe pas: demander CONFIRMATION

    // ✅ NOUVEAU WORKFLOW:
    // - Envoyer email TEMPORAIRE de vérification
    // - Attendre réponse avant créer Identity
    // - Confirmer consentement RGPD volontairement

    const pendingVerificationToken = this.generateVerificationToken();

    // Stocker en temporaire (Redis, pas DB)
    await this.tempInvitationStore.set(
      `pending-verify:${pendingVerificationToken}`,
      {
        email,
        structureId,
        roles,
        invitedBy,
        expiresAt: Date.now() + 24*60*60*1000, // 24h
        status: 'AWAITING_EMAIL_VERIFICATION'
      }
    );

    // Envoyer email demandant confirmation
    await this.emailService.sendVerificationEmail({
      email,
      verificationLink: `${FRONTEND_URL}/verify-invitation/${pendingVerificationToken}`,
      structureName: await this.getStructureName(structureId),
      invitedByName: await this.getInviterName(invitedBy)
    });

    return {
      invitationId: pendingVerificationToken,
      status: 'AWAITING_EMAIL_VERIFICATION',
      message: 'Email de vérification envoyé. Confirmez pour créer votre compte.'
    };
  }

  // 2. Identity existe → workflow normal
  return await this.inviteExistingIdentity(identity, dto);
}

// Nouvelle endpoint
async verifyAndCreateIdentity(verificationToken: string, confirmationData: {
  acceptTerms: boolean;
  consentGDPR: boolean;
  phone?: string;
}) {
  // 1. Vérifier token
  const pendingInvite = await this.tempInvitationStore.get(
    `pending-verify:${verificationToken}`
  );

  if (!pendingInvite) throw new NotFoundException('Lien expiré ou invalide');

  // 2. Valider consentement RGPD
  if (!confirmationData.acceptTerms || !confirmationData.consentGDPR) {
    throw new BadRequestException('Vous devez accepter les conditions');
  }

  // 3. CRÉER Identity avec consentement explicite
  const identity = this.identityRepository.create({
    email: pendingInvite.email,
    phone: confirmationData.phone,
    fullName: '???', // À remplir ultérieurement ou dans formulaire

    // ✅ RGPD conformité
    dataProcessingConsent: true,
    consentGivenAt: new Date()
  });

  const savedIdentity = await this.identityRepository.save(identity);

  // 4. Créer les autres objets
  const membership = await this.createMembershipFromPending(
    savedIdentity,
    pendingInvite
  );

  // 5. Nettoyer temporaire
  await this.tempInvitationStore.delete(`pending-verify:${verificationToken}`);

  return { identityId: savedIdentity.id, membershipId: membership.id };
}
```

**Impact de cette correction:**

- ✅ Consentement explicite avant création Identity
- ✅ Vérification email volontaire
- ✅ RGPD compliant (minimisation + consentement)
- ✅ Prévient les doublons involontaires

**Fichiers à modifier:**

- `src/staff/services/invitation.service.ts` (complètement refactorisé)
- `src/email/templates/verify-invitation.hbs` (nouveau template)
- Ajouter Redis pour stockage temporaire (ou in-memory en dev)

**Nouvelle entités / DTOs:**

```typescript
// Nouvelle DTO
export interface VerifyInvitationDto {
  verificationToken: string;
  acceptTerms: boolean;
  consentGDPR: boolean;
  phone?: string;
}

// Nouvel endpoint:
POST /api/staff/verify-invitation
POST /api/staff/accept-verified-invitation/:token
```

---

### 3️⃣ CONFUSION MULTI-RÔLES - VIOLATION ARCHITECTURALE

**Problème identifié:**

MembershipRole a une documentation critique :

```typescript
/**
 * ⚠️ RÈGLE CRITIQUE:
 * - Un membership ne peut avoir QU'UN SEUL rôle valide à la fois
 * - INTERDIT: MEDECIN_CHEF_SERVICE + MEDECIN_SUPERVISEUR simultanément
 */
```

**MAIS:** Le code permet plusieurs rôles :

```typescript
// StaffMembership
@OneToMany(() => MembershipRole, role => role.membership)
roles!: MembershipRole[];  // 🔴 TABLEAU = mehrere möglich

// Utilisation actuelle
const membership = {
  id: '123',
  roles: [
    { role: 'MEDECIN_CHEF_SERVICE', validFrom, validTo },
    { role: 'MEDECIN_SUPERVISEUR', validFrom, validTo }  // 🔴 2ème rôle!
  ]
};
```

**Incohérence documentée:**

```typescript
// MembershipRole.entity.ts dit:
// "UN membership = UN rôle"
// "throw 409 si conflit"

// Mais StaffMembership.entity.ts permet:
@OneToMany(() => MembershipRole)
roles!: MembershipRole[];  // Pas de contrainte unique
```

**Cas réels du domaine hospitalier:**

- ❌ INVALIDE: Dr. Martin = MEDECIN_CHEF + SUPERVISEUR simultanément
- ✅ VALIDE: Dr. Martin = MEDECIN_CHEF (puis MEDECIN_SUPERVISEUR de nuit)
- ✅ VALIDE: Dr. Martin = MEDECIN temporaire REMPLACEMENT + MEDECIN_SIMPLE

**CORRECTION OBLIGATOIRE:**

**Option A (RECOMMANDÉE): Contrainte DB + Logique service**

```typescript
// 1. Ajouter index unique partiel dans migration
// database/migrations/xxx-enforce-single-role.ts
CREATE UNIQUE INDEX IDX_SINGLE_ACTIVE_ROLE
  ON membership_role(membership_id, role)
  WHERE is_revoked = false
    AND valid_from <= NOW()
    AND (valid_to IS NULL OR valid_to > NOW());

// 2. Ajouter validation service
// src/staff/services/membership-role.service.ts
async assignRoleToMembership(
  membershipId: string,
  newRole: StaffRole,
  validFrom: Date,
  validTo?: Date
) {
  // Chercher rôle actif existant
  const existingActiveRole = await this.roleRepository.findOne({
    where: {
      membershipId,
      isRevoked: false,
      validFrom: LessThanOrEqual(new Date()),
      validTo: Or([IsNull(), MoreThan(new Date())])
    }
  });

  if (existingActiveRole && existingActiveRole.role !== newRole) {
    throw new ConflictException(
      `Membership a déjà un rôle actif: ${existingActiveRole.role}. ` +
      `Révoquez-le avant d'assigner ${newRole}`
    );
  }

  // Créer nouveau rôle
  const role = this.roleRepository.create({
    membershipId,
    role: newRole,
    validFrom,
    validTo,
    assignedBy: currentUserId,
    assignedAt: new Date()
  });

  return await this.roleRepository.save(role);
}

// 3. Service pour rôles temporaires (replacements)
async assignTemporaryRole(
  membershipId: string,
  temporaryRole: StaffRole,
  startDate: Date,
  endDate: Date,
  reason: string
) {
  // ✅ Permet rôle temporaire EN MÊME TEMPS que rôle principal
  // Utiliser validFrom/validTo pour les dates précises

  const tempRole = this.roleRepository.create({
    membershipId,
    role: temporaryRole,
    scope: RoleScope.TEMPORARY,
    validFrom: startDate,
    validTo: endDate,
    projectName: reason,
    assignedBy: currentUserId,
    assignmentReason: `Remplacement temporaire: ${reason}`
  });

  return await this.roleRepository.save(tempRole);
}
```

**Option B (Alternative): Single rôle en DB**

```typescript
// Si vraiment on veut UN SEUL rôle par membership:
// Déplacer rôle dans StaffMembership au lieu de O2M
@Column({ type: 'enum', enum: StaffRole })
currentRole!: StaffRole;

@Column({ type: 'timestamp', nullable: true })
roleValidUntil?: Date;

// ➜ MAIS: Plus compliqué pour rôles temporaires
// ➜ Recommandé de rester avec O2M + validation
```

**Implémentation:**

1. 📝 Créer `membership-role.service.ts` avec logique `assignRoleToMembership()`
2. 📝 Ajouter migration pour index unique partiel
3. 📝 Ajouter tests: Rejeter 2ème rôle actif, accepter rôle temporaire en parallèle
4. 📝 Documenter clairement dans README: "Un seul rôle actif + périodes de validité"

**Fichiers à modifier:**

- `src/staff/services/membership-role.service.ts` (nouveau)
- `database/migrations/xxx-enforce-single-active-role.ts` (nouvelle)
- `src/staff/entities/membership-role.entity.ts` (mise à jour docs)

---

### 4️⃣ SOFT DELETE IDENTITY - VIOLATION RGPD

**Problème identifié:**

```typescript
// Identity.entity.ts (ACTUEL)
@Column({ default: false })
deletionRequested!: boolean;

@Column({ nullable: true })
deletionRequestedAt?: Date;

// ✅ Droit à l'oubli implémenté
// ❌ MAIS: Pas de soft delete réel!
```

**Cas d'usage:**

```typescript
// Aujourd'hui, si on supprime Identity:
await identityRepository.delete({ id: identityId });
// ➜ 🔴 Hard DELETE = perte complète = violation RGPD + audit!
// ➜ 🔴 Pas d'audit trail de la suppression
// ➜ 🔴 Impossible de reconstruire historique
```

**CORRECTION OBLIGATOIRE:**

```typescript
// src/auth/entities/identity.entity.ts
@Entity('identity')
export class Identity {
  // ... champs existants ...

  // ✅ RGPD: Soft delete
  @Column({
    type: 'boolean',
    default: false,
    name: 'is_deleted',
  })
  isDeleted!: boolean;

  @Column({
    type: 'timestamp',
    nullable: true,
    name: 'deleted_at',
  })
  deletedAt?: Date;

  @Column({
    type: 'uuid',
    nullable: true,
    name: 'deleted_by',
  })
  deletedBy?: string;

  @Column({
    type: 'text',
    nullable: true,
    name: 'deletion_reason',
  })
  deletionReason?: string;

  // ✅ Méthode soft delete
  softDelete(deletedBy: string, reason: string): void {
    this.isDeleted = true;
    this.deletedAt = new Date();
    this.deletedBy = deletedBy;
    this.deletionReason = reason;
  }

  // ✅ Restauration
  restore(): void {
    this.isDeleted = false;
    this.deletedAt = undefined;
    this.deletedBy = undefined;
  }
}

// Utilisation sécurisée:
// Avant hard delete - faire soft delete
await identityRepository.softDelete({ id: identityId });

// Les queries doivent exclure les soft-deleted
const activeIdentities = await identityRepository.find({
  where: { isDeleted: false },
});

// Pour audit/conformité: garder l'historique
const allIdentities = await identityRepository.find({ withDeleted: true }); // ✅ TypeORM soft delete
```

**Impacts en cascade:**

```typescript
// StaffMembership doit aussi gérer soft delete
@Column({ default: false })
isDeleted!: boolean;

@Column({ nullable: true })
deletedAt?: Date;

// QueryBuilder doit filtrer:
WHERE identity.is_deleted = false
  AND staff_membership.is_deleted = false
```

**Implémentation TypeORM:**

```typescript
import { DeleteDateColumn } from 'typeorm';

@Entity('identity')
export class Identity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // ... autres colonnes ...

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt?: Date;
}

// Utilisation:
await repo.softDelete({ id: '123' });
await repo.restore({ id: '123' });
await repo.find(); // Exclut automatiquement soft-deleted
```

**Fichiers à modifier:**

- `src/auth/entities/identity.entity.ts` (ajouter DeleteDateColumn)
- `database/migrations/xxx-add-soft-delete-identity.ts` (nouvelle colonne)
- `src/staff/entities/staff-membership.entity.ts` (ajouter DeleteDateColumn)
- `database/migrations/xxx-add-soft-delete-membership.ts` (nouvelle colonne)

**Tests:**

- 📝 Vérifier soft delete crée audit trail
- 📝 Vérifier queries excluent identities supprimées
- 📝 Vérifier export RGPD inclut identities supprimées récentes
- 📝 Vérifier restauration fonctionne

---

### 5️⃣ JWT CONTEXTUALISÉ STRUCTUREID - SÉCURITÉ CRITIQUE

**Problème identifié:**

**Stratégie ANCIEN staff (legacy):**

```typescript
// src/staff/staff-auth.unified.strategy.ts (ACTUEL)
export interface StaffJwtPayload {
  sub: number;              // Staff ID
  staffRole: string;       // Rôle
  structureId: number;     // 🔴 INCLUS DANS TOKEN
  type: 'staff';
}

// Token décodé:
{
  sub: 123,
  staffRole: 'MEDECIN_CHEF_SERVICE',
  structureId: 789,        // 🔴 Client peut modifier!
  type: 'staff',
  iat: 1708870400
}
```

**Stratégie NOUVEAU auth (Identity):**

```typescript
// src/auth/strategies/jwt.strategy.unified.ts (NOUVEAU)
export interface JwtPayload {
  sub: string; // Identity ID
  // 🔴 structureId ABSENT!
}

// ➜ Problème: Après login multi-structure,
//    on doit choisir structure BUT pas d'indication dans JWT!
```

**Risque de sécurité:**

```typescript
// Scénario d'attaque:
1. Dr Martin se connecte avec Identity
2. Backend genère JWT pour Identity (sans structureId)
3. Dr Martin sélectionne "Hôpital A"
4. Client envoie request: GET /api/patients (pas de structureId!)
5. Backend: ??? Verifie quel hôpital? Celui du JWT (absent!)

// Attaque possible:
// - Modifier URL pour accéder "Hôpital B" patient data
// - Cross-structure data leakage
```

**CORRECTION OBLIGATOIRE:**

```typescript
/**
 * Nouveau workflow sécurisé
 */

// Phase 1: Login initial (récupère Identity)
POST /api/auth/login
{
  email: 'martin@example.com',
  password: 'xxx'
}

Response:
{
  // JWT principal (Identity level)
  accessToken: 'eyJub...',  // Claims: { sub: identity_id, type: 'identity' }
  refreshToken: '...',

  // Info des structures disponibles
  availableStructures: [
    { id: 'struct-A', name: 'Hôpital A', department: 1 },
    { id: 'struct-B', name: 'Hôpital B', department: 2 }
  ],

  // Message: choisir structure
  message: 'Veuillez sélectionner une structure'
}

// Phase 2: Sélection de structure
POST /api/auth/select-structure
{
  structureId: 'struct-A',
  membershionId: 'membership-A-123'  // ID du membership dans cette structure
}

Authorization: Bearer eyJub...  // JWT Identity

Response:
{
  // JWT contextualisé pour cette structure
  contextAccessToken: 'eyJzdWIiOiAi...Iiwic3RydWN0dXJlSWQiOiAic3RydWN0LUEifQ',
  // Claims: {
  //   sub: identity_id,
  //   structureId: 'struct-A',
  //   membershipId: 'membership-A-123',
  //   role: 'MEDECIN_CHEF_SERVICE',
  //   type: 'structure-context'
  // }

  structureInfo: {
    id: 'struct-A',
    name: 'Hôpital A',
    departments: [...]
  }
}

// Phase 3: Utiliser token contextualisé
GET /api/patients
Authorization: Bearer eyJzdWIiOiAi...  // contextAccessToken

// Guard valide:
// ✅ Signature valide
// ✅ structureId présent = contexte établi
// ✅ membershipId valide pour cette structure
// ✅ Rôle actif = autorisé accéder données
```

**Implémentation côté backend:**

```typescript
// src/auth/strategies/context-jwt.strategy.ts (NOUVEAU)
@Injectable()
export class ContextJwtStrategy extends PassportStrategy(
  Strategy,
  'context-jwt',
) {
  constructor(
    private readonly authService: AuthService,
    private readonly membershipService: StaffMembershipService,
    private readonly configService: ConfigService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET'),
    });
  }

  async validate(payload: ContextJwtPayload) {
    // Valider Identity
    const identity = await this.authService.validateIdentity(payload.sub);
    if (!identity) throw new UnauthorizedException('Identity invalide');

    // Valider Membership pour cette structure
    const membership = await this.membershipService.findById(
      payload.membershipId,
    );
    if (!membership) throw new UnauthorizedException('Membership invalide');

    // Vérifier correspondance structureId
    if (membership.structureId !== payload.structureId) {
      throw new UnauthorizedException('Structure non correspondante');
    }

    // Vérifier membership actif
    if (membership.status !== MembershipStatus.ACTIVE) {
      throw new UnauthorizedException('Membership inactif');
    }

    // Charger rôles actifs
    const roles = membership.getActiveRoles();

    return {
      identityId: identity.id,
      membershipId: membership.id,
      structureId: payload.structureId,
      roles: roles.map((r) => r.role),
      scope: membership.canAccessDepartment(payload.departmentId)
        ? payload.departmentId
        : null,
    };
  }
}

// Interfaces
export interface ContextJwtPayload {
  sub: string; // Identity ID
  structureId: string; // Structure séléctionnée
  membershipId: string; // Membership dans cette structure
  departmentId?: number; // Optional department scope
  type: 'structure-context';
}

// Service d'authentification
@Injectable()
export class AuthContextService {
  constructor(
    private jwtService: JwtService,
    private membershipService: StaffMembershipService,
  ) {}

  async selectStructure(
    identityId: string,
    structureId: string,
    membershipId: string,
    departmentId?: number,
  ): Promise<{
    contextAccessToken: string;
    expiresIn: number;
    structureInfo: {
      id: string;
      name: string;
      departments?: any[];
    };
  }> {
    // Valider membership existe et appartient à identity
    const membership = await this.membershipService.findById(membershipId);
    if (!membership || membership.identityId !== identityId) {
      throw new BadRequestException('Membership invalide');
    }

    // Générer token contextualisé
    const payload: ContextJwtPayload = {
      sub: identityId,
      structureId,
      membershipId,
      departmentId,
      type: 'structure-context',
    };

    const accessToken = this.jwtService.sign(payload, {
      expiresIn: '8h', // Expiration pour ce contexte
    });

    return {
      contextAccessToken: accessToken,
      expiresIn: 28800,
      structureInfo: {
        id: membership.structureId,
        name: await this.getStructureName(structureId),
        departments: await this.getDepartments(structureId),
      },
    };
  }

  private async getStructureName(structureId: string): Promise<string> {
    // Récupérer depuis DB
    return 'Hôpital A'; // placeholder
  }

  private async getDepartments(structureId: string): Promise<any[]> {
    // Récupérer les départements de la structure
    return []; // placeholder
  }
}
```

**Fichiers à créer/modifier:**

- `src/auth/strategies/context-jwt.strategy.ts` (nouveau)
- `src/auth/services/auth-context.service.ts` (nouveau)
- `src/auth/controllers/auth.controller.ts` (nouveau endpoint select-structure)
- `src/staff/dto/select-structure.dto.ts` (nouveau)

**Endpoints:**

```typescript
POST /api/auth/select-structure
  - Input: { structureId, membershipId }
  - Output: { contextAccessToken, expiresIn, structureInfo }
  - Guard: AuthGuard('jwt-unified')

GET /api/auth/available-structures
  - Output: Liste des structures disponibles pour l'Identity
  - Guard: AuthGuard('jwt-unified')
```

**Tests essentiels:**

- 📝 Vérifier token contextualisé inclut structureId
- 📝 Vérifier accès refusé avec structureId différente
- 📝 Vérifier expiration du context token
- 📝 Vérifier membership suspendu = accès refusé

---

### 6️⃣ MULTI-RÔLES PAR STRUCTURE - CLARIFICATION (DÉJÀ OK)

**Status:** ✅ IMPLÉMENTÉ CORRECTEMENT

Le système prévoit déjà:

```typescript
// ✅ Ces cas sont OK par design:
- Dr Martin: rôle MEDECIN_SIMPLE dans Hôpital A
- Dr Martin: rôle MEDECIN_CHEF_SERVICE dans Hôpital B
  (Différent "membership" par structure)

// ✅ Index unique prévient conflits:
@Index('UQ_MEMBERSHIP_ACTIVE', ['identityId', 'structureId'], {
  unique: true,
  where: "status = 'ACTIVE'"
})
// ➜ Une identity = un membership actif par structure
```

**Pas de correction nécessaire pour ce point.**

---

## 📊 TABLEAU RÉCAPITULATIF DES CORRECTIONS

| #   | Point                      | Sévérité    | Correction                        | Fichiers                                  | Estimation |
| --- | -------------------------- | ----------- | --------------------------------- | ----------------------------------------- | ---------- |
| 1   | Formation/Speciality       | 🔴 CRITIQUE | Validation form/spec cohérence    | `identity.entity.ts`                      | 2h         |
| 2   | Création Identity RGPD     | 🔴 CRITIQUE | Vérification email + consentement | `invitation.service.ts` + nouveau service | 6h         |
| 3   | Multi-rôles enforcement    | 🔴 CRITIQUE | Index unique + service validation | `membership-role.service.ts` + migration  | 4h         |
| 4   | Soft delete Identity       | 🟡 HAUTE    | DeleteDateColumn + TypeORM        | `identity.entity.ts` + migration          | 2h         |
| 5   | JWT contextualisé          | 🔴 CRITIQUE | Nouvelle stratégie + endpoint     | `context-jwt.strategy.ts` + controller    | 6h         |
| 6   | Multi-rôles (multi-struct) | ✅ OK       | Rien                              | -                                         | 0h         |

**Total estimation:** ~20 heures de développement  
**Ordre recommandé:** 2 → 1 → 5 → 3 → 4 → 6

---

## 🎯 PLAN D'ACTION DÉTAILLÉ

### Phase 1: Correctifs RGPD/Sécurité critiques (12h)

1. **J+1:** Corriger création Identity avec vérification email (6h)
2. **J+1:** Implémenter JWT contextualisé structureId (6h)

### Phase 2: Intégrité données (8h)

3. **J+2:** Validation formation vs speciality (2h)
4. **J+2:** Enforce single active role + migration (4h)
5. **J+3:** Ajouter soft delete Identity (2h)

### Phase 3: Tests & Documentation (4h)

6. **J+4:** Tests E2E workflow invitation complet
7. **J+4:** Documentation sécurité & RGPD

---

## 🎨 CHANGEMENTS FRONTEND REQUIS

### Vue d'ensemble

Le frontend doit être mis à jour pour supporter les 5 corrections majeure du backend.

**Document complet:** 📄 `appmed-frontend/FRONTEND_IMPLEMENTATION_STAFF_V2.md`

| #   | Correction                      | Composants Affectés               | Priorité | Effort |
| --- | ------------------------------- | --------------------------------- | -------- | ------ |
| 1   | Formation/Specialité validation | CreateStaffForm, EditIdentityForm | P1       | 2h     |
| 2   | Invitation RGPD 3-step          | Form workflow refactor            | P1 🔴    | 6h     |
| 3   | JWT + Sélection structure       | LoginPage, new page               | P1 🔴    | 3h     |
| 4   | Single Role enforcement UI      | EditMembershipForm                | P2       | 2h     |
| 5   | Soft Delete affichage           | Tables, filters                   | P3       | 1h     |

**Estimation totale frontend:** ~14 heures

### Fichiers Frontend à Créer (NOUVEAUX)

```
src/features/staff/
├── constants/professions.ts
├── forms/CreateStaffFormRGPD.tsx
├── hooks/useValidationFormation.ts
└── pages/
    ├── InvitationVerificationPage.tsx
    └── AcceptInvitationPage.tsx

src/features/auth/
└── StructureSelectionPage.tsx
```

### Fichiers Frontend à Modifier (EXISTANTS)

```
src/features/staff/
├── CreateStaffForm.tsx (🔴 MAJEURE refactorisation)
├── EditIdentityForm.tsx (➕ validation formation)
├── EditMembershipForm.tsx (➕ UI single role)
├── staffApi.ts (➕ 3 nouveaux endpoints)
└── types.ts (➕ 3 nouveaux DTOs RGPD)

src/features/auth/
├── LoginPage.tsx (↔️ workflow 2-step structure selection)
└── (authApi.ts déjà OK - support exists)
```

### Résumé Changements Frontend par Correction

#### 1️⃣ Formation vs Specialité

- Créer `hooks/useValidationFormation.ts` - logique validation
- Ajouter validation dans `CreateStaffForm` + `EditIdentityForm`
- Masquer/afficher champ specialité conditionnellement selon profession
- ✅ Frontend: affiche erreur si INFIRMIER + specialité

#### 2️⃣ Invitation RGPD 3-Step (MAJEURE)

- **Ancien workflow:** 1 appel POST /staff/invite → crée tout
- **Nouveau workflow:**
  1. POST /staff/verify-invitation (envoie lien email)
  2. Utilisateur clique email → page VerificationPage
  3. POST /staff/verify-and-consent (confirme RGPD)
  4. POST /staff/accept-verified-invitation (crée account)
- Créer 2 pages composants + refactoriser CreateStaffForm
- Supporter ANCIEN workflow pour compatibilité (workflowType prop)

#### 3️⃣ JWT + Sélection Structure (MAJEURE)

- **Ancien:** Login retourne accessToken direct
- **Nouveau:**
  - Login retourne tempToken + listStructures
  - Nouvelle page StructureSelectionPage
  - User choisit structure → POST /auth/select-structure
  - Retourne contextAccessToken (inclut structureId!)
- Single structure auto-select (skip selection page)
- Modifier LoginPage pour conditionnellement afficher SelectionPage

#### 4️⃣ Single Role Enforcement

- `EditMembershipForm` doit vérifier si rôle actif existe
- Si oui → proposer dialog: "Révoquer ancien et assigner nouveau?"
- Gérer erreur 409 CONFLICT du backend
- Afficher dans UI que "Un seul rôle actif autorisé"

#### 5️⃣ Soft Delete Affichage

- Ajouter colonne `deletedAt` dans `StaffTable`
- Afficher badge "Supprimé" si deletedAt !== null
- Ajouter toggle filter "Afficher supprimés"
- Affaire cosmétique uniquement (backend handle logique)

---

## ⚠️ RISQUES SI NON CORRIGÉS

| Risque                                  | Probabilité | Impact                  |
| --------------------------------------- | ----------- | ----------------------- |
| Données personnelles incohérentes       | 🔴 HAUTE    | Corruption systématique |
| Violation RGPD (création non consentie) | 🔴 HAUTE    | Amendes CNIL            |
| Escalade de privilèges entre structures | 🔴 CRITIQUE | Data breach             |
| Hard delete Identity sans audit         | 🔴 HAUTE    | Non-conformité légale   |
| Multi-rôles créant permissions ambigües | 🟡 MOYENNE  | Bugs imprévisibles      |

---

## ✅ RECOMMANDATIONS FINALES

```
🎯 AVANT TOUTE IMPLÉMENTATION:

1. ✅ Corriger validation formation/speciality
2. ✅ Implémenter vérification email RGPD
3. ✅ Contextualiser JWT avec structureId
4. ✅ Enforcer single active role
5. ✅ Ajouter soft delete

⚠️ NE PAS DÉPLOYER tant que ces points ne sont pas résolus

🔐 Production checklist:
  [ ] Vérification email fonctionne
  [ ] JWT contextualisé validé
  [ ] Soft delete en place
  [ ] Index unique enforcing single role
  [ ] Tests E2E invitation workflow
  [ ] Audit trail complet pour toutes operations
```

---

**Document préparé pour validation/discussion avant implémentation.**
