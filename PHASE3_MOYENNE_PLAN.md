# 🔥 PHASE 3 PRIORITÉ MOYENNE — PLAN RAPIDE

## 7 Controllers à Refactoriser (20-25 min chacun)

### 1. Schedule Controller
**Status:** À faire  
**Pattern:** `@UseStaffGuards()` + `SCHEDULE_*_ROLES` + `LegacyCompatibilityService`  
**Imports à remplacer:**
- `SecureAuthGuard, MembershipGuard, TenantIsolationGuard, RoleBasedGuard` → `@UseStaffGuards()`
- `UserRepository` → `LegacyCompatibilityService`

---

### 2. Auth.Controller (Login/Logout)
**Status:** À faire  
**Pattern:** Partiellement public (login/logout), reste protégé  
**Notes:** Webhooks et endpoints non-auth doivent rester publics

---

### 3. Auth.Controller.Unified  
**Status:** À faire  
**Pattern:** Même que Auth.Controller

---

### 4. Appointment Controller
**Status:** À faire  
**Pattern:** `@UseStaffGuards()` + `APPOINTMENT_*_ROLES` + `LegacyCompatibilityService`

---

### 5. FollowUp Controller
**Status:** À faire  
**Pattern:** `@UseStaffGuards()` + `FOLLOWUP_*_ROLES` + `LegacyCompatibilityService`

---

### 6. DossierMedical Controller
**Status:** À faire  
**Pattern:** `@UseStaffGuards()` + `DOSSIER_*_ROLES` + `LegacyCompatibilityService`

---

### 7. Department Controller
**Status:** À faire  
**Pattern:** `@UseStaffGuards()` + `DEPARTMENT_*_ROLES` + `LegacyCompatibilityService`

---

## ⚡ Template Ultra-Rapide (Copier-Coller)

```typescript
// ÉTAPE 1: Replace imports
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { DOMAIN_*_ROLES } from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

// ÉTAPE 2: Replace decorator
@UseStaffGuards()

// ÉTAPE 3: Replace injections
constructor(private legacyService: LegacyCompatibilityService) {}

// ÉTAPE 4: Replace @RequiredRoles
@RequiredRoles(...DOMAIN_*_ROLES)

// ÉTAPE 5: Remove private methods
// (supprimer getUserIdFromStructureId, etc.)
```

---

## 📋 Checkl ist Rapide

Pour chaque controller:

- [ ] Lire le fichier (tête + queues)
- [ ] Identifier les `@RequiredRoles` patterns
- [ ] Remplacer imports
- [ ] Remplacer `@UseGuards(...)` → `@UseStaffGuards()`
- [ ] Remplacer `@InjectRepository(User)` → `LegacyCompatibilityService`
- [ ] Remplacer toutes les `@RequiredRoles` par rôle-groups
- [ ] Remplacer `this.getUserIdFromStructureId()` → `this.legacyService.getUserIdFromStructureId()`
- [ ] Supprimer la méthode privée `getUserIdFromStructureId()`
- [ ] Créer tests: `*.permissions.spec.ts`
- [ ] Vérifier erreurs TypeScript

---

## 🎯 Priorité dans cette Batch

1. **Schedule** — Plus volumineux, pattern standard
2. **Auth (2 controllers)** — Plus simples, moins de endpoints
3. **Appointment** — Petit-moyen
4. **FollowUp** — Petit
5. **DossierMedical** — Petit-moyen
6. **Department** — Petit

---

## Temps Estimé Total

- ~20-25 min par controller
- 7 controllers × 22.5 min = **157.5 min (~2.6 heures)**
- + Tests: +30 min
- **Total: ~3 heures max**

---

**GO! 🚀**
