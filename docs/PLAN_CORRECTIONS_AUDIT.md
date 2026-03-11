# 📋 PLAN DÉTAILLÉ DE CORRECTIONS - AUDIT COMPLET

## Vue d'Ensemble
Ce document détaille toutes les corrections à appliquer selon le rapport d'audit complet.

**Total de problèmes identifiés:** 37  
**Temps estimé total:** ~159 heures  
**Phases:** 4 (Critique → Élevé → Moyen → Optimisations)

---

## ✅ CHECKLIST DE CORRECTIONS

### 🔴 PHASE 1: CRITIQUE (7 problèmes - 29h)

#### 1. CRITIQUE #1: Secrets JWT Faibles
- [ ] Modifier `src/config/security.config.ts`
- [ ] Ajouter génération aléatoire en dev
- [ ] Validation longueur minimale 32 caractères
- [ ] Supprimer fallback faibles

#### 2. CRITIQUE #2: Rotation Automatique JWT
- [ ] Créer `src/security/jwt-rotation.service.ts`
- [ ] Implémenter rotation automatique
- [ ] Ajouter champ `tokenRotatedAt` à User entity
- [ ] Migration pour ajouter le champ

#### 3. CRITIQUE #7: N+1 Queries
- [ ] Modifier `src/patient/patient.entity.ts` (retirer lazy)
- [ ] Modifier `src/patient/patient.service.ts` (eager loading)
- [ ] Vérifier autres services pour N+1

#### 4. CRITIQUE #13: Isolation Multi-Tenant ConsultationService
- [ ] Modifier `src/consultation/consultation.service.ts`
- [ ] Ajouter vérification userId partout
- [ ] Vérifier patient et médecin appartiennent au tenant

#### 5. CRITIQUE #14: TenantMiddleware
- [ ] Créer `src/common/middleware/tenant.middleware.ts`
- [ ] Ajouter dans `src/app.module.ts`
- [ ] Tester injection tenantId

#### 6. CRITIQUE #22: Injection SQL
- [ ] Créer `src/common/utils/sql-validator.ts`
- [ ] Vérifier toutes les requêtes raw
- [ ] S'assurer paramètres liés partout

#### 7. CRITIQUE #26: Console.log
- [ ] Remplacer tous console.log par logger
- [ ] Fichiers: consultation.service.ts, patient.service.ts, etc.
- [ ] Vérifier aucun console.log restant

#### 8. CRITIQUE #34: Staff Cross-Tenant
- [ ] Modifier `src/staff/staff.service.ts` (create)
- [ ] Forcer userId du staff authentifié
- [ ] Ajouter vérification permissions

#### 9. CRITIQUE #35: StaffGuard Isolation
- [ ] Modifier `src/staff/staff.guard.ts`
- [ ] Vérifier staff.user.id === jwtPayload.userId
- [ ] Logger tentatives cross-tenant

---

### 🟠 PHASE 2: ÉLEVÉ (16 problèmes - 70h)

#### 10. ÉLEVÉ #3: Validation Email
- [ ] Modifier `src/staff/staff.entity.ts`
- [ ] Améliorer contrainte CHECK email
- [ ] Migration pour mettre à jour contrainte

#### 11. ÉLEVÉ #4: Rate Limiting
- [ ] Modifier `src/auth/auth.controller.ts`
- [ ] Ajouter @Throttle sur login, forgot-password, reset-password
- [ ] Configurer limites strictes

#### 12. ÉLEVÉ #5: CORS Stricte
- [ ] Modifier `src/main.ts`
- [ ] Validation stricte même en dev
- [ ] Refuser requêtes sans origine en prod

#### 13. ÉLEVÉ #8: Index Manquants
- [ ] Créer migration `AddConsultationIndexes.ts`
- [ ] Ajouter index sur userId, medecinId, patientId, createdAt
- [ ] Index composite user_created

#### 14. ÉLEVÉ #9: Cursor Pagination
- [ ] Modifier `src/patient/patient.service.ts`
- [ ] Remplacer offset/limit par cursor
- [ ] Utiliser CursorPaginationService

#### 15. ÉLEVÉ #15: StaffGuard Admin
- [ ] Modifier `src/staff/staff.guard.ts`
- [ ] Vérifier userId pour admins
- [ ] Logger accès admin

#### 16. ÉLEVÉ #16: Validation Mots de Passe
- [ ] Modifier `src/staff/dto/create-staff.dto.ts`
- [ ] Modifier `src/user/dto/create-user.dto.ts`
- [ ] Ajouter @MinLength, @Matches

#### 17. ÉLEVÉ #17: Validation Numéro d'Ordre
- [ ] Modifier `src/staff/dto/create-staff.dto.ts`
- [ ] Ajouter @Length, @Matches
- [ ] Validation format strict

#### 18. ÉLEVÉ #19: Relations Cascade
- [ ] Modifier `src/patient/patient.entity.ts`
- [ ] Définir cascade: false, onDelete: 'RESTRICT'
- [ ] Vérifier autres entités

#### 19. ÉLEVÉ #20: Index Foreign Keys
- [ ] Migration pour index FK
- [ ] Index sur toutes les FK fréquemment utilisées

#### 20. ÉLEVÉ #23: Limites Requêtes
- [ ] Modifier `src/staff/staff.service.ts` (findAllByUser)
- [ ] Ajouter limite par défaut 1000
- [ ] Vérifier autres services

#### 21. ÉLEVÉ #24: Transactions
- [ ] Modifier `src/patient/patient.service.ts` (update, create)
- [ ] Modifier `src/consultation/consultation.service.ts`
- [ ] Wrapper opérations multi-étapes dans transactions

#### 22. ÉLEVÉ #27: Gestion Erreurs
- [ ] Standardiser exceptions dans tous les services
- [ ] Remplacer Error générique par exceptions NestJS
- [ ] Ajouter logging approprié

#### 23. ÉLEVÉ #28: Validation Relations
- [ ] Modifier `src/consultation/consultation.service.ts`
- [ ] Vérifier patient non archivé
- [ ] Vérifier staff actif et non supprimé

#### 24. ÉLEVÉ #31: Rollback Migrations
- [ ] Modifier `src/migrations/1763629000000-AddPerformanceIndexes.ts`
- [ ] Vérifier existence avant suppression
- [ ] Améliorer down() method

#### 25. ÉLEVÉ #32: État Initial Migrations
- [ ] Modifier toutes les migrations
- [ ] Vérifier état avant application
- [ ] Rendre idempotentes

#### 26. ÉLEVÉ #36: Service Permissions
- [ ] Créer `src/common/permissions/staff-permissions.service.ts`
- [ ] Implémenter toutes les méthodes de permissions
- [ ] Utiliser dans les services

---

### 🟡 PHASE 3: MOYEN (11 problèmes - 60h)

#### 27. MOYEN #6: Validation Force Mots de Passe
- [ ] Créer custom validator si nécessaire
- [ ] Appliquer sur tous les DTOs password

#### 28. MOYEN #10: Cache
- [ ] Modifier `src/patient/patient.service.ts` (getStatistics)
- [ ] Ajouter cache avec TTL 5min
- [ ] Invalider cache sur modifications

#### 29. MOYEN #11: DDD Domain Layer
- [ ] Créer `src/patient/domain/patient.domain.ts`
- [ ] Déplacer logique métier
- [ ] Utiliser dans services

#### 30. MOYEN #12: Repository Pattern
- [ ] Créer interfaces repository
- [ ] Implémenter repositories TypeORM
- [ ] Refactoriser services

#### 31. MOYEN #18: Transform Pipes
- [ ] Créer `src/common/pipes/trim.pipe.ts`
- [ ] Créer `src/common/pipes/lowercase-email.pipe.ts`
- [ ] Ajouter dans `src/main.ts`

#### 32. MOYEN #21: Contraintes UNIQUE
- [ ] Migration pour numeroOrdre global (si requis)
- [ ] Ou documenter pourquoi pas nécessaire

#### 33. MOYEN #25: SELECT Optimisé
- [ ] Optimiser requêtes avec select() explicite
- [ ] Ne charger que colonnes nécessaires

#### 34. MOYEN #29: Refactoriser Services
- [ ] Séparer PatientService en plusieurs services
- [ ] PatientExportService, PatientStatisticsService, etc.

#### 35. MOYEN #30: Validation DTOs
- [ ] Vérifier tous les controllers
- [ ] S'assurer DTOs utilisés partout

#### 36. MOYEN #33: Seeders
- [ ] Créer seeders pour données de test
- [ ] Migration ou script séparé

#### 37. MOYEN #37: Logging Actions Sensibles
- [ ] Ajouter audit logs dans staff.service.ts
- [ ] Logger création, modification, suppression staff

---

## 📦 FICHIERS À CRÉER

### Nouveaux Fichiers
1. `src/security/jwt-rotation.service.ts`
2. `src/common/middleware/tenant.middleware.ts`
3. `src/common/utils/sql-validator.ts`
4. `src/common/pipes/trim.pipe.ts`
5. `src/common/pipes/lowercase-email.pipe.ts`
6. `src/patient/domain/patient.domain.ts`
7. `src/common/permissions/staff-permissions.service.ts`
8. `src/migrations/XXXXXX-AddConsultationIndexes.ts`
9. `src/migrations/XXXXXX-AddTokenRotatedAt.ts`
10. `src/migrations/XXXXXX-UpdateEmailConstraint.ts`

---

## 📝 FICHIERS À MODIFIER

### Configuration
- `src/config/security.config.ts`
- `src/app.module.ts`
- `src/main.ts`

### Services
- `src/auth/auth.service.ts`
- `src/auth/auth.controller.ts`
- `src/patient/patient.service.ts`
- `src/patient/patient.entity.ts`
- `src/consultation/consultation.service.ts`
- `src/staff/staff.service.ts`
- `src/staff/staff.entity.ts`
- `src/staff/staff.guard.ts`

### DTOs
- `src/staff/dto/create-staff.dto.ts`
- `src/user/dto/create-user.dto.ts`

### Migrations
- `src/migrations/1763629000000-AddPerformanceIndexes.ts`

---

## 🧪 TESTS À AJOUTER

1. Tests sécurité multi-tenant
2. Tests validation DTOs
3. Tests rôles et permissions
4. Tests accès interdits
5. Tests pagination
6. Tests rate limiting
7. Tests transactions

---

## ⚠️ ORDRE D'APPLICATION

1. **D'abord:** Phase 1 CRITIQUE (sécurité)
2. **Ensuite:** Phase 2 ÉLEVÉ (performance + sécurité)
3. **Puis:** Phase 3 MOYEN (architecture)
4. **Enfin:** Tests et optimisations

---

## ✅ VALIDATION

Après chaque phase:
- [ ] Tests unitaires passent
- [ ] Tests d'intégration passent
- [ ] Aucune régression
- [ ] Code review effectué
- [ ] Documentation mise à jour

