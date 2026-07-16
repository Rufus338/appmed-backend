# 🚀 Guide de Déploiement — Validation Manuelle des Structures

**Fonctionnalité :** Workflow de validation manuelle des structures avant activation
**Date :** 16/07/2026
**Version :** 1.0.0

---

## 📋 Sommaire

1. [Résumé de la fonctionnalité](#1-résumé-de-la-fonctionnalité)
2. [Fichiers impactés](#2-fichiers-impactés)
3. [Guide de migration](#3-guide-de-migration)
4. [Plan de rollback](#4-plan-de-rollback)
5. [Stratégie de déploiement](#5-stratégie-de-déploiement)
6. [Vérifications post-déploiement](#6-vérifications-post-déploiement)
7. [Checklist de déploiement](#7-checklist-de-déploiement)

---

## 1. Résumé de la fonctionnalité

### Flux implémenté

```
Inscription → PENDING_APPROVAL (isActive=false, aucun email envoyé)
    ↓
Admin → POST /owner-control/structures/:id/approve → APPROVED + email de vérification
    ↓ (ou POST /owner-control/structures/:id/reject → REJECTED + email de rejet)
Utilisateur vérifie son email → isActive=true → trial d'abonnement démarré
    ↓
Connexion autorisée (bloquée si PENDING_APPROVAL / REJECTED / email non vérifié)
```

### États d'approbation

| Statut             | Description                      | Login autorisé ?          | Email envoyé ?        |
| ------------------ | -------------------------------- | ------------------------- | --------------------- |
| `PENDING_APPROVAL` | Nouvelle inscription, en attente | ❌ Non                    | Non                   |
| `APPROVED`         | Approuvé par l'admin             | ✅ Oui (si email vérifié) | Email de vérification |
| `REJECTED`         | Rejeté par l'admin               | ❌ Non                    | Email de rejet        |

---

## 2. Fichiers impactés

### Backend — 12 fichiers

| Fichier                                                   | Type       | Modification                                                                               |
| --------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------ |
| `src/migrations/1784000000000-AddApprovalStatusToUser.ts` | Migration  | Ajout colonnes `approval_status`, `approved_by`, `approved_at`, `rejection_reason` + index |
| `src/user/user.entity.ts`                                 | Entity     | Enum `ApprovalStatus` + 4 nouveaux champs                                                  |
| `src/user/dto/user-response.dto.ts`                       | DTO        | Exposition des nouveaux champs                                                             |
| `src/user/user.service.ts`                                | Service    | `create()` → PENDING_APPROVAL, `markEmailVerified()` → activation conditionnelle           |
| `src/user/user.service.spec.ts`                           | Test       | 7/7 tests verts                                                                            |
| `src/auth/auth.service.ts`                                | Service    | `signup()` sans email immédiat, `login()` bloque PENDING/REJECTED                          |
| `src/email/email.service.ts`                              | Service    | Import ApprovalStatus                                                                      |
| `src/modules/owner-control/owner-control.service.ts`      | Service    | `approveStructure()`, `rejectStructure()`                                                  |
| `src/modules/owner-control/owner-control.controller.ts`   | Controller | `POST /structures/:id/approve`, `POST /structures/:id/reject`                              |
| `src/notification/notification.entity.ts`                 | Entity     | `STRUCTURE_APPROVED`, `STRUCTURE_REJECTED`                                                 |
| `src/audit/audit.entity.ts`                               | Entity     | `APPROVE_STRUCTURE`, `REJECT_STRUCTURE`                                                    |
| `src/email/templates/structure-rejected.hbs`              | Template   | Email de notification de rejet                                                             |

### Frontend — 6 fichiers

| Fichier                                         | Modification                                               |
| ----------------------------------------------- | ---------------------------------------------------------- |
| `src/features/admin/adminApi.ts`                | Mutations RTK Query `approveStructure` / `rejectStructure` |
| `src/features/admin/components/StatusBadge.tsx` | Badges visuels PENDING/APPROVED/REJECTED                   |
| `src/features/admin/pages/UsersManagement.tsx`  | Boutons ✅ Approve / ❌ Reject + Dialog motif de rejet     |
| `src/features/auth/SignupPage.tsx`              | Message post-inscription "en attente de validation"        |
| `src/features/auth/LoginPage.tsx`               | Gestion erreurs PENDING_APPROVAL / REJECTED                |
| `src/features/user/UserProfilePage.tsx`         | Affichage du statut d'approbation                          |

---

## 3. Guide de migration

### 3.1 Prérequis

- **Base de données :** PostgreSQL (l'application cible PostgreSQL)
- **Node.js :** ≥ 18.x
- **TypeORM :** version utilisée dans le projet
- **Environnement :** Staging d'abord, puis Production

### 3.2 Étapes de migration

#### Étape 1 : Sauvegarde de la base de données

```bash
# Sauvegarde complète de la base de production
pg_dump -h $DB_HOST -U $DB_USER -d $DB_NAME -F c -f backup_$(date +%Y%m%d_%H%M%S).dump

# Sauvegarde de la table user uniquement (sécurité supplémentaire)
pg_dump -h $DB_HOST -U $DB_USER -d $DB_NAME -t "user" -F c -f backup_user_$(date +%Y%m%d_%H%M%S).dump
```

#### Étape 2 : Déploiement du backend

```bash
# Pull des dernières modifications
git pull origin main

# Installation des dépendances (si nouvelles)
npm install

# Build du projet
npm run build

# Exécution des migrations (automatique via TypeORM)
npm run migration:run
```

#### Étape 3 : Vérification de la migration

```sql
-- Vérifier que la colonne approval_status existe
SELECT column_name, data_type, column_default, is_nullable
FROM information_schema.columns
WHERE table_name = 'user' AND column_name = 'approval_status';

-- Vérifier que tous les utilisateurs existants sont APPROVED
SELECT approval_status, COUNT(*) FROM "user" GROUP BY approval_status;
-- Attendu : tous les utilisateurs existants = 'APPROVED'

-- Vérifier les index créés
SELECT indexname FROM pg_indexes WHERE tablename = 'user' AND indexname LIKE '%approval%';
-- Attendu : IDX_user_approval_status, IDX_user_approval_status_created_at
```

#### Étape 4 : Déploiement du frontend

```bash
cd ../Mediqora-frontend
git pull origin main
npm install
npm run build
# Déployer le dossier dist/ sur le CDN/serveur
```

#### Étape 5 : Redémarrage des services

```bash
# Redémarrer le serveur backend (selon la configuration)
pm2 restart mediqora-backend
# ou
systemctl restart mediqora-backend
# ou redéploiement Railway/Vercel
```

### 3.3 Compatibilité ascendante

- **Tous les utilisateurs existants** sont automatiquement migrés avec `approval_status = 'APPROVED'` et `approved_at = NOW()`
- **Aucune interruption de service** pour les utilisateurs déjà actifs
- **Les nouvelles inscriptions** passent par le nouveau workflow PENDING_APPROVAL
- **Les anciens emails de vérification** déjà envoyés restent valides

---

## 4. Plan de rollback

### 4.1 Scénarios de rollback

#### Scénario A : Rollback immédiat (< 1h après déploiement)

Si le déploiement échoue ou produit des erreurs critiques :

```bash
# 1. Rollback du code backend
git revert HEAD --no-edit
git push origin main
npm run build
pm2 restart mediqora-backend

# 2. Rollback de la migration (TypeORM)
npm run migration:revert
# Ceci exécute la méthode down() de la migration qui :
# - Supprime les index IDX_user_approval_status et IDX_user_approval_status_created_at
# - Supprime la contrainte FK_user_approved_by
# - Supprime les colonnes rejection_reason, approved_at, approved_by, approval_status
# - Supprime le type enum user_approval_status_enum
```

#### Scénario B : Rollback différé (> 1h, nouvelles inscriptions existantes)

Si de nouvelles structures se sont inscrites entre-temps :

```sql
-- 1. Lister les structures inscrites depuis le déploiement
SELECT id, email, "approval_status", "createdAt"
FROM "user"
WHERE "createdAt" > '2026-07-16 12:00:00'  -- date de déploiement
  AND "approval_status" = 'PENDING_APPROVAL';

-- 2. Approuver manuellement toutes les structures en attente
UPDATE "user"
SET "approval_status" = 'APPROVED',
    "approved_at" = NOW(),
    "approved_by" = NULL  -- ou ID admin système
WHERE "approval_status" = 'PENDING_APPROVAL';

-- 3. Envoyer les emails de vérification manuellement (si nécessaire)
-- Via script Node.js ou via l'interface admin

-- 4. Puis exécuter le rollback de migration
npm run migration:revert
```

#### Scénario C : Rollback du frontend uniquement

```bash
cd ../Mediqora-frontend
git revert HEAD --no-edit
git push origin main
npm run build
# Redéployer le dossier dist/
```

### 4.2 Points de vigilance

- **Données perdues au rollback :** les colonnes `approval_status`, `approved_by`, `approved_at`, `rejection_reason` sont supprimées
- **Solution :** exporter ces données avant rollback :

```sql
CREATE TABLE user_approval_backup AS
SELECT id, approval_status, approved_by, approved_at, rejection_reason
FROM "user"
WHERE approval_status IS NOT NULL;
```

---

## 5. Stratégie de déploiement

### 5.1 Approche recommandée : Blue-Green ou Staging → Production

```
┌─────────────┐     ┌─────────────┐     ┌──────────────┐
│  Staging    │ --> │  Validation  │ --> │  Production  │
│  (1-2 jours)│     │  (24h)       │     │              │
└─────────────┘     └─────────────┘     └──────────────┘
```

### 5.2 Plan de déploiement

| Phase         | Action                                  | Durée     | Responsable |
| ------------- | --------------------------------------- | --------- | ----------- |
| **J-2**       | Déployer sur Staging                    | 30 min    | DevOps      |
| **J-2 à J-1** | Tests fonctionnels complets sur Staging | 1-2 jours | QA          |
| **J-1**       | Sauvegarde production                   | 10 min    | DevOps      |
| **J-0**       | Déploiement backend (migration + code)  | 15 min    | DevOps      |
| **J-0**       | Déploiement frontend                    | 10 min    | DevOps      |
| **J-0**       | Vérifications post-déploiement          | 30 min    | QA + DevOps |
| **J-0 à J+2** | Monitoring renforcé                     | 48h       | DevOps      |

### 5.3 Environnements cibles

| Environnement | Backend URL | Frontend URL | Base de données       |
| ------------- | ----------- | ------------ | --------------------- |
| Staging       | À confirmer | À confirmer  | PostgreSQL staging    |
| Production    | À confirmer | À confirmer  | PostgreSQL production |

### 5.4 Tests de validation sur Staging

1. **Inscription** : nouvelle structure → PENDING_APPROVAL, pas d'email, login bloqué
2. **Approbation admin** : POST `/owner-control/structures/:id/approve` → APPROVED, email de vérification envoyé
3. **Rejet admin** : POST `/owner-control/structures/:id/reject` → REJECTED, email de rejet envoyé
4. **Vérification email** : lien cliqué → `markEmailVerified()` → isActive=true, trial démarré
5. **Login** : utilisateur existant (APPROVED) peut se connecter normalement
6. **Audit** : toutes les actions sont correctement loguées

### 5.5 Fenêtre de maintenance

- **Durée estimée :** 30-45 minutes
- **Impact utilisateur :** Aucun (déploiement sans interruption)
- **Créneau recommandé :** Heures creuses (ex: dimanche 2h-4h UTC)

### 5.6 Communication

- **Aucune communication utilisateur nécessaire** (les utilisateurs existants ne sont pas affectés)
- **Communication interne** : informer l'équipe support du nouveau workflow de validation
- **Documentation admin** : guide d'utilisation des nouveaux boutons Approve/Reject

---

## 6. Vérifications post-déploiement

### 6.1 Vérifications backend

```bash
# 1. Vérifier que le serveur répond
curl -s https://api.mediqora.com/health

# 2. Vérifier les endpoints approve/reject (avec token admin)
curl -X POST https://api.mediqora.com/owner-control/structures/1/approve \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json"

# 3. Vérifier les logs
pm2 logs mediqora-backend --lines 50
```

### 6.2 Vérifications base de données

```sql
-- Vérifier la migration
SELECT * FROM migrations WHERE name LIKE '%AddApprovalStatus%';

-- Vérifier les index
SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'user' AND indexname LIKE '%approval%';

-- Vérifier la contrainte FK
SELECT constraint_name FROM information_schema.table_constraints
WHERE table_name = 'user' AND constraint_name = 'FK_user_approved_by';

-- Vérifier un échantillon d'utilisateurs existants
SELECT id, email, "approval_status", "isActive", "emailVerified" FROM "user" LIMIT 5;
```

### 6.3 Vérifications frontend

- Page `/admin/users` : les badges PENDING/APPROVED/REJECTED s'affichent correctement
- Page `/admin/users` : les boutons ✅ Approve / ❌ Reject fonctionnent
- Page `/signup` : message "en attente de validation" après inscription
- Page `/login` : messages d'erreur appropriés selon le statut
- Page `/profile` : statut d'approbation visible

---

## 7. Checklist de déploiement

### Pré-déploiement

- [ ] Sauvegarde complète de la base de données production
- [ ] Tests passés sur staging (user.service.spec.ts 7/7 ✅)
- [ ] Build backend OK (`npm run build`)
- [ ] Build frontend OK
- [ ] Revue de code terminée
- [ ] Fenêtre de maintenance planifiée

### Déploiement

- [ ] Pull du code backend (`git pull`)
- [ ] `npm install` (si nouvelles dépendances)
- [ ] `npm run build` backend
- [ ] Exécution migration (`npm run migration:run`)
- [ ] Vérification migration (colonnes + index)
- [ ] Redémarrage serveur backend
- [ ] Déploiement frontend
- [ ] Vérification health endpoint

### Post-déploiement

- [ ] Test inscription nouvelle structure → PENDING_APPROVAL
- [ ] Test approbation admin → APPROVED + email
- [ ] Test rejet admin → REJECTED + email
- [ ] Test vérification email → activation + trial
- [ ] Test login utilisateur existant → OK
- [ ] Test login PENDING → bloqué
- [ ] Test login REJECTED → bloqué
- [ ] Vérification logs (aucune erreur)
- [ ] Vérification audit trail
- [ ] Monitoring activé pour 48h

---

## 📞 Contacts

| Rôle          | Nom | Contact |
| ------------- | --- | ------- |
| Lead Dev      | -   | -       |
| DevOps        | -   | -       |
| QA            | -   | -       |
| Product Owner | -   | -       |

---

## 📝 Notes

- **Migration idempotente** : utilise `IF NOT EXISTS` / `IF EXISTS`, peut être relancée sans risque
- **Backward compatible** : tous les utilisateurs existants migrés en `APPROVED`
- **Tests validés** : `user.service.spec.ts` → 7/7 passes ✅
- **Build validé** : `npm run build` → OK ✅
