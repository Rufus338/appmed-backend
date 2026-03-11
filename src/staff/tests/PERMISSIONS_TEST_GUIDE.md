/**
 * 📋 src/staff/tests/PERMISSIONS_TEST_GUIDE.md
 *
 * Guide complet pour tester les permissions de chaque controller.
 *
 * ✅ USAGE :
 * 1. Lire ce guide
 * 2. Utiliser le template
 * 3. Adapter pour chaque controller
 * 4. Exécuter les tests
 */

# 🔐 Guide de Test des Permissions

## 1. Lancer les tests globaux

```bash
npm test -- src/staff/tests/permissions-contracts.spec.ts
```

**Output attendu** :
```
📊 RÉSUMÉ DE CONFORMITÉ RBAC
================================
📁 Total controllers analysés: 25
✅ Guards conformes: 15/25 (60%)
✅ Rôles conformes: 18/25 (72%)
✅ Complètement conformes: 12/25 (48%)
🔧 Nécessitent migration: 13/25 (52%)

📈 Taux de conformité: 48%
```

---

## 2. Tester un controller individuellement

### 2.1 Utiliser le template

```bash
# Copier le template pour PatientController
cp src/staff/tests/controller-permissions-template.spec.ts \
   src/patient/patient.permissions.spec.ts
```

### 2.2 Adapter pour PatientController

```typescript
// Dans patient.permissions.spec.ts

import { PatientController } from './patient.controller';
import { 
  PATIENT_CREATE_ROLES,
  PATIENT_READ_ROLES,
  PATIENT_UPDATE_ROLES,
  PATIENT_DELETE_ROLES,
} from '../staff/permissions/role-groups';

describe('🔐 PatientController — Tests de permissions', () => {
  let controller: PatientController;

  beforeEach(async () => {
    // Setup
  });

  describe('POST / — Créer patient', () => {
    it('devrait accepter les rôles PATIENT_CREATE_ROLES', () => {
      // PATIENT_CREATE_ROLES = [ADMIN_HOPITAL, MEDECIN_DIRECTEUR, ...]
      // Vérifier que endpoint POST / utilise ces rôles
      const expectedRoles = PATIENT_CREATE_ROLES;
      expect(expectedRoles).toContain(StaffRole.MEDECIN_SIMPLE);
      expect(expectedRoles).toContain(StaffRole.SECRETAIRE);
      expect(expectedRoles).not.toContain(StaffRole.MEDECIN_STAGIAIRE);
    });
  });

  describe('GET / — Lister patients', () => {
    it('devrait accepter PATIENT_READ_ROLES', () => {
      const expectedRoles = PATIENT_READ_ROLES;
      // Vérifier que LIST devrait être plus permissif que CREATE
      expect(expectedRoles.length).toBeGreaterThan(PATIENT_CREATE_ROLES.length);
      expect(expectedRoles).toContain(StaffRole.PHARMACIEN);
      expect(expectedRoles).toContain(StaffRole.LABORANTIN);
    });
  });

  // Ajouter pour chaque endpoint...
});
```

### 2.3 Lancer le test

```bash
npm test -- src/patient/patient.permissions.spec.ts
```

---

## 3. Checklist par controller

### 3.1 CRITIQUE (à tester en priorité)

- [ ] **patient.controller.ts**
  - [ ] POST / utilise `...PATIENT_CREATE_ROLES`
  - [ ] GET / utilise `...PATIENT_READ_ROLES`
  - [ ] PATCH /:id utilise `...PATIENT_UPDATE_ROLES`
  - [ ] DELETE /:id utilise `...PATIENT_DELETE_ROLES`
  - [ ] @UseStaffGuards() sur la classe
  - [ ] Pas de getUserIdFromStructureId() en privé
  - [ ] Utilise LegacyCompatibilityService

- [ ] **consultation.controller.ts**
  - [ ] POST / utilise `...CONSULTATION_CREATE_ROLES`
  - [ ] GET / utilise `...CONSULTATION_READ_ROLES`
  - [ ] PATCH /:id/valider utilise `...CONSULTATION_VALIDATE_ROLES`
  - [ ] DELETE /:id utilise `...CONSULTATION_DELETE_ROLES`
  - [ ] @UseStaffGuards() appliqué

- [ ] **ordonnance.controller.ts**
  - [ ] POST / utilise `...PRESCRIPTION_CREATE_ROLES`
  - [ ] GET / utilise `...PRESCRIPTION_READ_ROLES`
  - [ ] DELETE /:id utilise `...PRESCRIPTION_DELETE_ROLES`
  - [ ] @UseStaffGuards() appliqué

### 3.2 HAUTE (à tester après CRITIQUE)

- [ ] **pharmacie.controller.ts** — STOCK_MANAGEMENT_ROLES, MEDICATION_*_ROLES
- [ ] **hospitalization.controller.ts** — HOSPITALIZATION_*_ROLES
- [ ] **examens.controller.ts** — EXAM_*_ROLES
- [ ] **facturation.controller.ts** — BILLING_*_ROLES

### 3.3 MOYENNE

- [ ] **schedule.controller.ts** — SCHEDULE_*_ROLES
- [ ] **staff.controller.ts** — STAFF_MANAGEMENT_ROLES

### 3.4 BASSE

- [ ] **queue.controller.ts** — QUEUE_MANAGEMENT_ROLES
- [ ] **notification.controller.ts** — NOTIFICATION_READ_ROLES
- [ ] Autres controllers support

---

## 4. Commandes utiles

### 4.1 Tester un seul controller

```bash
npm test -- src/patient/patient.permissions.spec.ts
```

### 4.2 Tester tous les tests de permissions

```bash
npm test -- --testPathPattern="permissions"
```

### 4.3 Tester avec couverture

```bash
npm test -- --coverage src/staff/tests/
```

### 4.4 Watch mode pour développement

```bash
npm test -- --watch src/patient/patient.permissions.spec.ts
```

---

## 5. Pattern de test à valider

### 5.1 Role-groups utilisés

✅ **BON** :
```typescript
@RequiredRoles(...PATIENT_CREATE_ROLES)
```

❌ **MAUVAIS** :
```typescript
@RequiredRoles(StaffRole.ADMIN_HOPITAL, StaffRole.MEDECIN_DIRECTEUR, ...)
```

### 5.2 Décorateur unifié

✅ **BON** :
```typescript
@Controller('patients')
@UseStaffGuards()
export class PatientController { ... }
```

❌ **MAUVAIS** :
```typescript
@Controller('patients')
@UseGuards(SecureAuthGuard, MembershipGuard, TenantIsolationGuard, ...)
export class PatientController { ... }
```

### 5.3 Service legacy centralisé

✅ **BON** :
```typescript
constructor(
  private readonly legacyService: LegacyCompatibilityService,
) {}

async create(@GetMembership() membership: StaffMembership) {
  const staff = await this.legacyService.convertMembershipToLegacyStaff(membership);
}
```

❌ **MAUVAIS** :
```typescript
private async convertMembershipToStaff(membership: StaffMembership) {
  const mapping = await this.mappingRepository.findOne(...);
  // 6 lignes de code dupliqué...
}
```

---

## 6. Résultats attendus

### Avant refactor (patient.permissions.spec.ts)

```
PASS  src/patient/patient.permissions.spec.ts
  🔐 PatientController — Tests de permissions
    ✅ STRUCTURE — Décorateurs globaux
      ✓ devrait avoir @UseStaffGuards() sur la classe controller (1ms)
      ✓ devrait avoir @ApiBearerAuth() pour la documentation Swagger (0ms)
      ✓ devrait avoir @ApiTags() pour grouper les endpoints (0ms)
    ✅ ENDPOINTS — Vérifier @RequiredRoles() sur chaque route
      POST / — Créer ressource
        ✓ devrait avoir @RequiredRoles(...PATIENT_CREATE_ROLES) (1ms)
        ✓ devrait utiliser role-groups et non rôles en dur (1ms)
        ✓ devrait avoir @RequireDepartmentScope() si applicable (0ms)
      GET / — Lister ressources
        ✓ devrait avoir @RequiredRoles(...PATIENT_READ_ROLES) (0ms)
      ... etc ...
    ✅ SÉCURITÉ — Vérifications critiques
      ✓ ne devrait pas mélanger rôles en dur et role-groups (1ms)
      ✓ devrait valider que stagiaires ne peuvent rien modifier/supprimer (0ms)

Test Suites: 1 passed, 1 total
Tests:       12 passed, 12 total
```

---

## 7. Métriques de succès

✅ **Objectifs** :

| Métrique | Cible | Frequency |
|----------|-------|-----------|
| Tests passants | 100% | À chaque commit |
| Couverture | ≥90% | Avant merge |
| Conformité RBAC | 100% controllers | End of migration |
| Stagiaires restreints | ✅ | Vérification manuelle |
| Role-groups utilisés | 100% | Audit final |

---

## 8. Troubleshooting

### Q: Le test indique "devrait avoir @UseStaffGuards()" mais j'utilise @UseGuards() manuel

**A:** Utiliser le décorateur unifié :
```typescript
@UseStaffGuards()
```

Au lieu de :
```typescript
@UseGuards(SecureAuthGuard, MembershipGuard, TenantIsolationGuard, RoleBasedGuard)
```

### Q: Comment tester les rôles sans refactoriser tout le controller?

**A:** Écrire des tests d'abord :
```typescript
it('devrait utiliser PATIENT_CREATE_ROLES', () => {
  // Le test fail tant que le controller n'utilise pas role-groups
  expect(controller).toUse(...PATIENT_CREATE_ROLES);
});
```

Puis refactoriser le controller pour passer le test.

### Q: Les tests sont lents?

**A:** Utiliser le watch mode et tester un seul controller :
```bash
npm test -- --watch src/patient/patient.permissions.spec.ts
```

---

## 9. Timeline de migration testée

| Phase | Controllers | Tests | Temps estimé |
|-------|-------------|-------|--------------|
| Phase 1 | 3 CRITIQUE | 3 spec files | 1.5h |
| Phase 2 | 4 HAUTE | 4 spec files | 2h |
| Phase 3 | 2 MOYENNE | 2 spec files | 1h |
| Phase 4 | 16 BASSE | 16 spec files | 4h |
| **Total** | **25** | **25 spec files** | **~8-10h** |

---

## 10. Automations disponibles

### Script de génération de tests

```bash
#!/bin/bash
# Générer les tests pour tous les controllers

CONTROLLERS=(
  "patient"
  "consultation"
  "ordonnance"
  "pharmacie"
  # ... etc
)

for controller in "${CONTROLLERS[@]}"; do
  cp src/staff/tests/controller-permissions-template.spec.ts \
     src/$controller/${controller}.permissions.spec.ts
     
  # Adapter le nom du controller automatiquement (TODO)
done
```

### CI/CD Integration

```yaml
# .github/workflows/test-permissions.yml
name: Test Permissions

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
      - run: npm install
      - run: npm test -- --testPathPattern="permissions"
        # Fail si conformité < 90%
```

---

**Prochaine étape** : Adapter et lancer les tests pour le premier controller critique (patient)

