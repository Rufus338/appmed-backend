# Documentation Complète des Permissions SIH

Ce document résume toutes les permissions associées aux différents rôles de staff dans l'application AppMed, incluant les contrôleurs Department et IA.

## Table des Matières

1. [Architecture RBAC](#architecture-rbac)
2. [Rôles de Staff](#rôles-de-staff)
3. [Groupes de Rôles Centralisés](#groupes-de-rôles-centralisés)
4. [Permissions par Controller](#permissions-par-controller)
   - [Staff Controller](#staff-controller)
   - [Patient Controller](#patient-controller)
   - [Consultation Controller](#consultation-controller)
   - [Department Controller](#department-controller)
   - [IA Controller](#ia-controller)
   - [Auth Controller](#auth-controller)
5. [Analyse des Permissions](#analyse-des-permissions)
6. [Améliorations Proposées](#améliorations-proposées)

## Architecture RBAC

Le système utilise une architecture RBAC (Role-Based Access Control) centralisée avec :

- **Décorateur unifié** : `@UseStaffGuards()` pour tous les contrôleurs
- **Groupes de rôles** : Définis dans `src/staff/permissions/role-groups.ts`
- **Guards appliqués** :
  1. SecureAuthGuard (authentification)
  2. MembershipGuard (membership valide)
  3. TenantIsolationGuard (isolation tenant)
  4. DepartmentScopeGuard (périmètre départemental)
  5. RoleBasedGuard (vérification des rôles)

## Rôles de Staff

Les rôles de staff sont définis dans `StaffRole` et incluent :

- `ADMIN_HOPITAL` : Administrateur hospitalier (rôle le plus élevé)
- `MEDECIN_DIRECTEUR` : Médecin directeur
- `MEDECIN_CHEF_SERVICE` : Médecin chef de service
- `MEDECIN_SUPERVISEUR` : Médecin superviseur
- `MEDECIN_SIMPLE` : Médecin simple
- `MEDECIN_STAGIAIRE` : Médecin stagiaire
- `INFIRMIER_CHEF` : Infirmier chef
- `INFIRMIER_SUPERVISEUR` : Infirmier superviseur
- `INFIRMIER_SIMPLE` : Infirmier simple
- `INFIRMIER_STAGIAIRE` : Infirmier stagiaire
- `PHARMACIEN` : Pharmacien
- `LABORANTIN` : Laborantin
- `SECRETAIRE` : Secrétaire

## Groupes de Rôles Centralisés

Les groupes de rôles sont définis dans `src/staff/permissions/role-groups.ts` :

### Groupes Principaux

- `ADMIN_ONLY_ROLES` : Administrateurs système et directeur médical
- `SUPER_ADMIN_ONLY` : Administrateur système strictement
- `MEDICAL_DIRECTION_ROLES` : Direction médicale
- `ALL_MEDICAL_ROLES` : Tous les médecins
- `SENIOR_MEDICAL_ROLES` : Médecins seniors
- `ALL_NURSING_ROLES` : Tous les infirmiers
- `SENIOR_NURSING_ROLES` : Infirmiers seniors
- `CLINICAL_READ_ROLES` : Tous les rôles avec accès lecture clinique
- `CLINICAL_WRITE_ROLES` : Rôles autorisés à créer des données cliniques
- `CLINICAL_UPDATE_ROLES` : Rôles autorisés à modifier des données cliniques
- `CLINICAL_DELETE_ROLES` : Rôles autorisés à supprimer des données cliniques

### Groupes Spécifiques

- `PATIENT_CREATE_ROLES` : Rôles autorisés à créer des patients
- `PATIENT_READ_ROLES` : Rôles autorisés à lire les patients
- `PATIENT_UPDATE_ROLES` : Rôles autorisés à modifier les patients
- `PATIENT_DELETE_ROLES` : Rôles autorisés à archiver les patients
- `DEPARTMENT_READ_ROLES` : Rôles autorisés à lire les départements
- `DEPARTMENT_MANAGE_ROLES` : Rôles autorisés à gérer les départements
- `IA_ACCESS_ROLES` : Rôles autorisés à accéder aux services IA

## Permissions par Controller

### Staff Controller

| **Endpoint**                | **Permissions Requises**             | **Description**                          |
| --------------------------- | ------------------------------------ | ---------------------------------------- |
| `POST /staff/invite`        | `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` | Inviter un membre du staff               |
| `POST /staff/register`      | `ADMIN_HOPITAL`                      | Créer un membre du staff (déprécié)      |
| `GET /staff`                | Tous les rôles sauf stagiaires       | Lister les membres du staff              |
| `GET /staff/me`             | Tous les rôles sauf stagiaires       | Obtenir son propre profil                |
| `GET /staff/:id`            | Tous les rôles sauf stagiaires       | Obtenir les détails d'un membre du staff |
| `PATCH /staff/:id`          | Self-only                            | Modifier son propre profil               |
| `DELETE /staff/:id`         | `ADMIN_HOPITAL`                      | Archiver un membre du staff              |
| `GET /staff/stats/overview` | `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` | Statistiques du staff                    |
| `PATCH /staff/:id/role`     | `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` | Changer le rôle d'un membre du staff     |
| `PATCH /staff/:id/status`   | `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` | Activer/Désactiver un membre du staff    |

### Patient Controller

| **Endpoint**                     | **Permissions Requises** | **Description**                  |
| -------------------------------- | ------------------------ | -------------------------------- |
| `POST /patients`                 | `PATIENT_CREATE_ROLES`   | Créer un patient                 |
| `GET /patients`                  | `PATIENT_READ_ROLES`     | Lister les patients              |
| `GET /patients/:id`              | `PATIENT_READ_ROLES`     | Obtenir les détails d'un patient |
| `PATCH /patients/:id`            | `PATIENT_UPDATE_ROLES`   | Modifier un patient              |
| `DELETE /patients/:id`           | `PATIENT_DELETE_ROLES`   | Archiver un patient              |
| `POST /patients/:id/transfer`    | `PATIENT_TRANSFER_ROLES` | Transférer un patient            |
| `GET /patients/export/csv`       | `DATA_EXPORT_ROLES`      | Exporter les patients en CSV     |
| `GET /patients/stats/overview`   | `PATIENT_READ_ROLES`     | Statistiques des patients        |
| `GET /patients/:id/history`      | `PATIENT_READ_ROLES`     | Historique médical d'un patient  |
| `POST /patients/search/advanced` | `PATIENT_READ_ROLES`     | Recherche avancée de patients    |

### Consultation Controller

| **Endpoint**                         | **Permissions Requises**      | **Description**                           |
| ------------------------------------ | ----------------------------- | ----------------------------------------- |
| `POST /consultations`                | `CONSULTATION_CREATE_ROLES`   | Créer une consultation                    |
| `GET /consultations`                 | `CONSULTATION_READ_ROLES`     | Lister les consultations                  |
| `GET /consultations/:id`             | `CONSULTATION_READ_ROLES`     | Obtenir les détails d'une consultation    |
| `PUT /consultations/:id`             | `CONSULTATION_UPDATE_ROLES`   | Mettre à jour une consultation            |
| `DELETE /consultations/:id`          | `CONSULTATION_DELETE_ROLES`   | Supprimer une consultation                |
| `PATCH /consultations/:id/valider`   | `CONSULTATION_VALIDATE_ROLES` | Valider une consultation                  |
| `GET /consultations/:id/examens`     | `CONSULTATION_READ_ROLES`     | Lister les examens d'une consultation     |
| `GET /consultations/:id/ordonnances` | `CONSULTATION_READ_ROLES`     | Lister les ordonnances d'une consultation |

### Department Controller

| **Endpoint**                            | **Permissions Requises**  | **Description**                                   |
| --------------------------------------- | ------------------------- | ------------------------------------------------- |
| `GET /department`                       | `DEPARTMENT_READ_ROLES`   | Obtenir tous les départements                     |
| `GET /department/stats/hospitalization` | `DEPARTMENT_READ_ROLES`   | Statistiques d'hospitalisation par département    |
| `GET /department/stats/consultations`   | `DEPARTMENT_READ_ROLES`   | Statistiques de consultations par département     |
| `GET /department/stats/waiting-queue`   | `DEPARTMENT_READ_ROLES`   | Statistiques de la file d'attente par département |
| `GET /department/:id`                   | `DEPARTMENT_READ_ROLES`   | Obtenir un département par ID                     |
| `GET /department/:id/stats`             | `DEPARTMENT_READ_ROLES`   | Statistiques complètes d'un département           |
| `GET /department/:id/consultations`     | `DEPARTMENT_READ_ROLES`   | Consultations d'un département spécifique         |
| `GET /department/consultations/all`     | `DEPARTMENT_READ_ROLES`   | Toutes les consultations par département          |
| `POST /department/seed`                 | `DEPARTMENT_MANAGE_ROLES` | Initialiser les départements par défaut           |
| `GET /department/status`                | `CLINICAL_READ_ROLES`     | Statut des départements                           |
| `DELETE /department/clear`              | `DEPARTMENT_MANAGE_ROLES` | Supprimer tous les départements                   |

### IA Controller

| **Endpoint**                                    | **Permissions Requises** | **Description**                                        |
| ----------------------------------------------- | ------------------------ | ------------------------------------------------------ |
| `GET /ia`                                       | Public                   | Statut du service IA                                   |
| `POST /ia/consultation/:id/analyse`             | `IA_ACCESS_ROLES`        | Analyser une consultation avec IA                      |
| `POST /ia/consultation/:id/analyse-complete`    | `SENIOR_MEDICAL_ROLES`   | Analyser une consultation avec IA (route alternative)  |
| `GET /ia/health`                                | Public                   | Vérifier l'état du service IA                          |
| `GET /ia/stats`                                 | `ADMIN_ONLY_ROLES`       | Obtenir les statistiques du service IA                 |
| `POST /ia/consultation/:id/analyse-automatique` | Public                   | Déclencher l'analyse automatique des données cliniques |

### Auth Controller

| **Endpoint**                         | **Permissions Requises**               | **Description**                                   |
| ------------------------------------ | -------------------------------------- | ------------------------------------------------- |
| `POST /auth/signup`                  | Public                                 | Inscription                                       |
| `POST /auth/login`                   | Public                                 | Connexion standard                                |
| `POST /auth/unified-login`           | Public                                 | Connexion unifiée (User ou Staff)                 |
| `POST /auth/refresh`                 | Public                                 | Rafraîchir les tokens                             |
| `POST /auth/unified-logout`          | Authentifié                            | Déconnexion unifiée                               |
| `POST /auth/2fa/login`               | Public                                 | Connexion avec 2FA                                |
| `POST /auth/forgot-password`         | Public                                 | Demande de réinitialisation du mot de passe       |
| `POST /auth/reset-password`          | Public                                 | Réinitialisation du mot de passe                  |
| `POST /auth/change-password`         | Authentifié                            | Changement de mot de passe                        |
| `POST /auth/logout`                  | Authentifié                            | Déconnexion                                       |
| `GET /auth/profile`                  | Authentifié                            | Obtenir le profil utilisateur                     |
| `POST /auth/test-find-email`         | `JWT`, `StaffGuard` (Admin uniquement) | Test de recherche par email (DIAGNOSTIC)          |
| `POST /auth/forgot-password-unified` | Public                                 | Mot de passe oublié (Unifié USER/STAFF)           |
| `POST /auth/select-structure`        | Public                                 | Sélectionner une structure (Étape 2 workflow SIH) |

## Analyse des Permissions

### Hiérarchie des Rôles

1. **ADMIN_HOPITAL** : Rôle le plus élevé avec accès à toutes les fonctionnalités
2. **MEDECIN_DIRECTEUR** : Accès similaire à l'admin mais limité aux aspects médicaux
3. **MEDECIN_CHEF_SERVICE** : Accès médical avancé
4. **MEDECIN_SUPERVISEUR** : Accès médical avec supervision
5. **MEDECIN_SIMPLE** : Accès médical de base
6. **MEDECIN_STAGIAIRE** : Accès médical limité (lecture uniquement)
7. **INFIRMIER_CHEF** : Accès infirmier avancé
8. **INFIRMIER_SUPERVISEUR** : Accès infirmier avec supervision
9. **INFIRMIER_SIMPLE** : Accès infirmier de base
10. **INFIRMIER_STAGIAIRE** : Accès infirmier limité (lecture uniquement)
11. **PHARMACIEN** : Accès limité aux médicaments et ordonnances
12. **LABORANTIN** : Accès limité aux examens de laboratoire
13. **SECRETAIRE** : Accès administratif limité

### Principes de Sécurité

1. **Self-only** : Les utilisateurs ne peuvent modifier que leurs propres profils
2. **Tenant Isolation** : Chaque utilisateur n'a accès qu'aux données de sa structure
3. **Role-Based Access Control (RBAC)** : Les permissions sont basées sur les rôles
4. **Department Scope** : Certaines opérations sont limitées au département de l'utilisateur
5. **Ownership** : Les utilisateurs ne peuvent modifier que les ressources qu'ils possèdent

### Groupes de Rôles Clés

- **CLINICAL_READ_ROLES** : Tous les rôles cliniques peuvent lire les données patients
- **CLINICAL_WRITE_ROLES** : Médecins, infirmiers seniors et pharmaciens peuvent créer des données cliniques
- **ADMIN_ONLY_ROLES** : Seuls les administrateurs peuvent effectuer des opérations sensibles
- **IA_ACCESS_ROLES** : Accès limité aux médecins seniors pour les services IA

## Améliorations Proposées

### 1. Standardisation des Rôles

Actuellement, il y a une mixité entre les rôles legacy et les nouveaux rôles. Il faudrait standardiser :

```typescript
// Rôles standardisés
export enum StaffRole {
  ADMIN_HOPITAL = 'ADMIN_HOPITAL',
  MEDECIN_DIRECTEUR = 'MEDECIN_DIRECTEUR',
  MEDECIN_CHEF_SERVICE = 'MEDECIN_CHEF_SERVICE',
  MEDECIN_SUPERVISEUR = 'MEDECIN_SUPERVISEUR',
  MEDECIN_SIMPLE = 'MEDECIN_SIMPLE',
  MEDECIN_STAGIAIRE = 'MEDECIN_STAGIAIRE',
  INFIRMIER_CHEF = 'INFIRMIER_CHEF',
  INFIRMIER_SUPERVISEUR = 'INFIRMIER_SUPERVISEUR',
  INFIRMIER_SIMPLE = 'INFIRMIER_SIMPLE',
  INFIRMIER_STAGIAIRE = 'INFIRMIER_STAGIAIRE',
  PHARMACIEN = 'PHARMACIEN',
  LABORANTIN = 'LABORANTIN',
  SECRETAIRE = 'SECRETAIRE',
}
```

### 2. Centralisation des Permissions

Créer un service centralisé pour gérer les permissions :

```typescript
@Injectable()
export class PermissionService {
  canAccessStaffManagement(role: StaffRole): boolean {
    return [StaffRole.ADMIN_HOPITAL, StaffRole.MEDECIN_DIRECTEUR].includes(
      role,
    );
  }

  canAccessPatientData(role: StaffRole): boolean {
    return CLINICAL_READ_ROLES.includes(role);
  }

  canAccessIAServices(role: StaffRole): boolean {
    return IA_ACCESS_ROLES.includes(role);
  }

  // Autres méthodes de permission...
}
```

### 3. Documentation des Permissions

Ajouter des décorateurs Swagger plus détaillés pour chaque endpoint :

```typescript
@ApiOperation({
  summary: 'Analyser une consultation avec IA',
  description: 'Génère une analyse IA complète d\'une consultation médicale',
  security: [
    {
      bearerAuth: ['ADMIN_HOPITAL', 'MEDECIN_DIRECTEUR', 'MEDECIN_CHEF_SERVICE', 'MEDECIN_SUPERVISEUR', 'MEDECIN_SIMPLE']
    }
  ]
})
```

### 4. Audit des Permissions

Ajouter un système d'audit pour suivre les accès :

```typescript
@UseInterceptors(AuditInterceptor)
@Post('ia/consultation/:id/analyse')
@RequiredRoles(...IA_ACCESS_ROLES)
async analyseConsultation(/* ... */) {
  // ...
}
```

### 5. Tests de Permissions

Ajouter des tests unitaires pour vérifier les permissions :

```typescript
describe('IAController', () => {
  describe('analyseConsultation', () => {
    it('should allow MEDECIN_DIRECTEUR to access IA services', () => {
      // Test pour MEDECIN_DIRECTEUR
    });

    it('should allow MEDECIN_SUPERVISEUR to access IA services', () => {
      // Test pour MEDECIN_SUPERVISEUR
    });

    it('should deny access to INFIRMIER_SIMPLE', () => {
      // Test pour INFIRMIER_SIMPLE
    });
  });
});
```

### 6. Amélioration des Messages d'Erreur

Standardiser les messages d'erreur pour les permissions :

```typescript
// Au lieu de :
throw new UnauthorizedException('Accès refusé');

// Utiliser :
throw new ForbiddenException(
  `Accès refusé. Rôle requis: ${IA_ACCESS_ROLES.join(', ')}`,
);
```

### 7. Documentation Interactive

Créer une documentation interactive avec Swagger qui montre les permissions requises pour chaque endpoint.

### 8. Validation des Rôles

Ajouter une validation des rôles dans les DTOs :

```typescript
import { IsEnum } from 'class-validator';

export class ChangeRoleDto {
  @IsEnum(StaffRole)
  role: StaffRole;
}
```

### 9. Correction des Erreurs TypeScript

Corriger les erreurs dans les contrôleurs comme IAController :

```typescript
// Avant (erreur) :
@CurrentUser() user: any

// Après (corrigé) :
@GetIdentity() identity: Identity
```

### 10. Centralisation des Services Legacy

Utiliser le LegacyCompatibilityService pour toutes les conversions :

```typescript
// Avant (dupliqué) :
const userId = await this.getUserIdFromStructureId(membership.structureId);

// Après (centralisé) :
const { userId } = await this.legacyService.resolveUserStructure(membership);
```

## Conclusion

Le système de permissions actuel est bien structuré mais pourrait bénéficier d'une standardisation et d'une centralisation des règles de permission. Les améliorations proposées visent à :

1. **Améliorer la maintenabilité** en centralisant la logique des permissions
2. **Renforcer la sécurité** avec un audit des accès
3. **Améliorer l'expérience développeur** avec une meilleure documentation
4. **Standardiser les messages d'erreur** pour une meilleure expérience utilisateur
5. **Faciliter les tests** avec des tests unitaires dédiés aux permissions
6. **Corriger les erreurs TypeScript** pour une meilleure stabilité

Ces améliorations permettraient de créer un système de permissions plus robuste, maintenable et sécurisé.

## Annexe : Corrections Appliquées

### Corrections dans IAController

1. **Ajout des imports manquants** :
   - `Logger` pour le logging
   - `StaffRole` pour les rôles
   - `GetIdentity`, `Identity` pour l'authentification
   - `InjectRepository`, `Repository`, `User` pour la base de données

2. **Ajout de la méthode manquante** :

   ```typescript
   private async getUserIdFromStructureId(structureId: string): Promise<number> {
     const user = await this.userRepository.findOne({
       where: { publicId: structureId },
     });
     if (!user) {
       throw new Error(`User not found for structureId: ${structureId}`);
     }
     return user.id;
   }
   ```

3. **Correction du décorateur** :
   - Remplacement de `@CurrentUser()` par `@GetIdentity()`

4. **Correction du type de paramètre** :
   - Conversion de `identity.id` (string) en `parseInt(identity.id)` (number)

Ces corrections ont permis de résoudre toutes les erreurs TypeScript dans le contrôleur IA.
