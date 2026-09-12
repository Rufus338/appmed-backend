# Audit RBAC / Sécurité — Contrôleurs

> Portée : 67 contrôleurs (`src/**/*.controller.ts`).
> Référence : `RBAC_ABAC_REFONTE.md` (§2-§11) + `src/staff/permissions/role-groups.ts`.
> Date d'audit : 2026-09-11.

---

## 1. Méthode

1. Inventaire de tous les contrôleurs.
2. Extraction de chaque `@RequiredRoles(...)` et des guards (`@UseStaffGuards`, `@UseGuards`, `@AllowPublic`).
3. Détection des rôles **codés en dur** dans les contrôleurs.
4. Détection des `@RequiredRoles` **inertes** (aucun guard de rôle dans le fichier).
5. Vérification des endpoints **publics** et des guards **minimaux**.
6. Revue des fuites financières (CA, marges, tarifs) par rapport aux groupes cibles.

Commandes de contrôle :

```powershell
# Tous les @RequiredRoles
Select-String -Path src/**/*.controller.ts -Pattern '@RequiredRoles\('
# Rôles codés en dur
Select-String -Path src/**/*.controller.ts -Pattern 'StaffRole\.[A-Z_]+'
# Contrôleurs sans @RequiredRoles
Get-ChildItem src -Recurse -Filter *.controller.ts | Where-Object { (Get-Content $_.FullName -Raw) -notmatch '@RequiredRoles' }
# Endpoints publics
Select-String -Path src/**/*.controller.ts -Pattern '@AllowPublic\('
```

---

## 2. Résultat global

| Indicateur | Valeur |
|---|---|
| Contrôleurs inventoriés | 67 |
| Avec `@RequiredRoles` (groupes) | 43 |
| Sans `@RequiredRoles` (analysés individuellement) | 24 |
| `@RequiredRoles` **inertes** (sans guard de rôle) | **0** ✅ |
| Guards minimaux (`UseStaffGuardsMinimal/WithoutRoles`) | **0** ✅ |
| **Rôles codés en dur** dans un décorateur | 1 → **corrigé** |
| Fuites financières détectées | 2 → **corrigées** |

---

## 3. Corrections appliquées

| # | Contrôleur | Avant | Après | Motif |
|---|---|---|---|---|
| 1 | `subscription/controllers/admin.controller.ts` | `@RequiredRoles(StaffRole.ADMIN_HOPITAL)` (en dur) | `@RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)` | Règle « aucun rôle en dur » |
| 2 | `clinical-context/controllers/clinical-context-admin.controller.ts` | Contrôle manuel `if (!membership.hasAdminRoles?.() && !membership.hasAdminRoles)` → **n'échoue jamais** | `@RequiredRoles(...ADMIN_ONLY_ROLES)` via `@UseStaffGuards()` | Faille d'autorisation (n'importe quel staff pouvait relancer le retraitement) |
| 3 | `common/currency/currency.controller.ts` | `@RequiredRoles(...BILLING_UPDATE_ROLES)` sur `POST /currency/rates/update` | `@RequiredRoles(...GLOBAL_FINANCE_ROLES)` | `BILLING_UPDATE_ROLES` incluait accueil/secrétariat/caissier → modification des taux de change par du personnel non financier |
| 4 | `dashboard/dashboard.controller.ts` | Bloc `financial` (CA, impayés) renvoyé à `DASHBOARD_READ_ROLES` (cliniques + secrétaires) | Masquage serveur du bloc `financial` si rôle hors `GLOBAL_FINANCE_ROLES` | Fuite de données financières |
| 5 | `waiting-queue/waiting-queue.controller.ts` | Contrôle en dur `role.role === ADMIN_HOPITAL \|\| MEDECIN_DIRECTEUR` | `ADMIN_ONLY_ROLES.includes(role.role)` | Centralisation des groupes |

> Rappel : les regroupements financiers avaient déjà été resserrés au tour précédent
> (`PHARMACIEN` retiré de `BILLING_*`, `STATS_GLOBAL_ROLES` limité à `GLOBAL_FINANCE_ROLES`,
> endpoints catalogue examens/actes/tarifs recadrés).

---

## 4. Contrôleurs sans `@RequiredRoles` — revue individuelle

| Contrôleur | Protection en place | Verdict |
|---|---|---|
| `app.controller.ts` | racine applicative | OK (non sensible) |
| `auth/auth.controller.ts` | `@UseGuards(JwtAuthGuard)` route par route ; login/register/forgot publics par conception | OK (self-service) |
| `auth/2fa/2fa.controller.ts` | `JwtAuthGuard` | OK (self-service 2FA) |
| `break-glass/break-glass.controller.ts` | `JwtAuthGuard` uniquement ; **TODO rôle** dans le code | ⚠️ **HIGH** — voir §5 |
| `clinical-context/.../clinical-context-admin.controller.ts` | ✅ corrigé (`ADMIN_ONLY_ROLES`) | OK |
| `clinical-context/.../feature-flags.controller.ts` | `JwtAuthGuard` ; endpoints **lecture seule** | OK (à restreindre si toggle admin ajouté) |
| `country/country.controller.ts` | public | ⚠️ LOW — donnée de référence, auth recommandée |
| `email/email.controller.ts` | `JwtAuthGuard` | OK |
| `health/health.controller.ts` | `JwtAuthGuard, RolesGuard` mais **sans `@Roles`** (`RolesGuard` no-op) | OK (non sensible) — nettoyer le guard inutile |
| `message-interstructure/message-interstructure.controller.ts` | `SecureAuthGuard, MembershipGuard, TenantIsolationGuard, DepartmentScopeGuard, TransferPermissionGuard` + `@RequireTransferPermission(...)` | ✅ OK — modèle fin de permissions |
| `modules/developer/*` (7) | `JwtAuthGuard, DeveloperOwnerGuard` | ✅ OK si `DeveloperOwnerGuard` restreint bien au propriétaire (à confirmer) |
| `modules/developer/controllers/oauth.controller.ts` | public (client credentials OAuth) | OK par conception — vérifier `authorize` |
| `modules/owner-control/owner-control.controller.ts` | `JwtAuthGuard` + `service.assertOwnerAccess(req.user)` | OK — préférer un guard dédié |
| `pharmacie/controllers/health.controller.ts` | health | OK |
| `print/print-token.controller.ts` | (token signé) | OK si signature vérifiée |
| `protected/protected.controller.ts` | `JwtAuthGuard` | ⚠️ LOW — contrôleur de test à retirer |
| `subscription/controllers/admin.controller.ts` | ✅ corrigé (`SUBSCRIPTION_MANAGE_ROLES`) | OK |
| `subscription/controllers/payment-webhook.controller.ts` | public + **vérification signature Stripe** | ✅ OK |

---

## 5. Constats restants (recommandations)

| Sévérité | Constat | Recommandation |
|---|---|---|
| **HIGH** | `break-glass` : approbation/rejet/révocation accessibles à tout compte `JwtAuthGuard` (le code indique « TODO: role guard ») | Ajouter `@UseStaffGuards()` + `@RequiredRoles(...ADMIN_ONLY_ROLES)` sur les endpoints d'approbation/révocation/statistiques ; garder la création pour les rôles cliniques. Vérifier que la stratégie JWT fournit `membership`. |
| MEDIUM | `owner-control` : autorisation dans le service (`assertOwnerAccess`) plutôt qu'un guard | Créer un `OwnerGuard` réutilisable et l'appliquer au contrôleur. |
| MEDIUM | `developer/*` : `DeveloperOwnerGuard` à confirmer | Vérifier qu'il refuse tout compte non propriétaire de l'application. |
| LOW | `health.controller` : `RolesGuard` sans `@Roles` (inutile) | Retirer le `RolesGuard` ou ajouter `@Roles`. |
| LOW | `country.controller` public | Protéger par `JwtAuthGuard` (référence lue après login). |
| LOW | `protected.controller` (test) | Supprimer. |
| LOW | `feature-flags` (lecture) | Si des toggles admin sont ajoutés → `ADMIN_ONLY_ROLES`. |
| LOW | `facturation.controller.ts:151,172` : rôles par défaut dans la logique | Sortir ces valeurs dans des constantes (`StaffRole.SECRETAIRE`/`ADMIN_HOPITAL`) pour éviter la dérive. |

---

## 6. Règles d'alignement (à appliquer à tout nouveau contrôleur)

1. **Jamais de rôle en dur** : toujours un groupe `*_ROLES` de `role-groups.ts`.
2. Un contrôleur staff expose `@UseStaffGuards()` **et** `@RequiredRoles(...GRP)` (le guard doit être présent, sinon `@RequiredRoles` est inerte).
3. Prix / tarifs :
   - `PHARMACY_CATALOG_MANAGE_ROLES`, `EXAM_CATALOG_MANAGE_ROLES`, `SURGERY_CATALOG_MANAGE_ROLES`, `PRICE_MANAGE_ROLES`.
   - Jamais `BILLING_*` pour la modification de prix.
4. Finances globales (CA, marges, revenus, statistiques globales) : `GLOBAL_FINANCE_ROLES` / `GLOBAL_FINANCE_EXPORT_ROLES` uniquement.
5. Finances de pôle (factures d'un pôle) : `PHARMACY_FINANCE_ROLES`, `LAB_IMAGING_FINANCE_ROLES`, `SURGERY_FINANCE_ROLES`.
6. Visibilité des prix : `PRICE_VIEW_ROLES` (masquage sinon).
7. Endpoints publics : `@AllowPublic()` **réservé** aux flux d'invitation/activation/OTP/webhook signé, et **throttlés**.
8. Nouveaux rôles gestionnaires : `ADMIN_PHARMACIE`, `ADMIN_LABO_IMAGERIE`, `ADMIN_ACTES_CHIRURGICAUX`, `TECHNICIEN_IMAGERIE`.

---

## 7. État des vérifications

- `tsc --noEmit` : **0 erreur** après corrections.
- Aucun `@RequiredRoles` inerte ; aucun guard minimal.
- Corrections 1-5 appliquées et typées.
