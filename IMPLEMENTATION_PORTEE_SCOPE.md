# 📋 Implémentation de la Vérification de Portée (Scope)

## ✅ Ce qui a été fait

### 1. Création du Guard `DepartmentScopeGuard`
- **Fichier**: `src/staff/guards/department-scope.guard.ts`
- **Fonctionnalités**:
  - Vérifie l'accès départemental basé sur la portée des rôles
  - Support ancien système (Staff.departmentId)
  - Support nouveau système (MembershipRole avec scope)
  - Autorise accès global pour rôles hiérarchiques (ADMIN_HOPITAL, MEDECIN_DIRECTEUR)
  - Extraction automatique du departmentId depuis params/query/body

### 2. Décorator `@RequireDepartmentScope()`
- Permet d'activer la vérification de portée sur un endpoint spécifique
- Usage: `@RequireDepartmentScope()` avant la méthode du contrôleur

### 3. Contrôleurs mis à jour
- ✅ `consultation.controller.ts` - Guard ajouté + @RequireDepartmentScope() sur GET et POST
- ✅ `patient.controller.ts` - Guard ajouté
- ✅ `hospitalization.controller.ts` - Guard ajouté + @RequireDepartmentScope() sur GET et POST

### 4. Module mis à jour
- ✅ `staff.module.ts` - DepartmentScopeGuard et RolesInternesGuard ajoutés aux providers et exports

## 🔄 Contrôleurs à mettre à jour

Les contrôleurs suivants devraient également avoir le guard appliqué si ils manipulent des ressources avec département:

1. **appointment.controller.ts** - Rendez-vous liés aux départements
2. **examens.controller.ts** - Examens liés aux départements
3. **ordonnance.controller.ts** - Ordonnances liées aux départements
4. **facturation.controller.ts** - Facturation par département
5. **dashboard.controller.ts** - Statistiques par département
6. **stats.controller.ts** - Statistiques par département
7. **waiting-queue.controller.ts** - Files d'attente par département
8. **nurse-action.controller.ts** - Actions infirmières par département
9. **nurse-care-sheet.controller.ts** - Fiches de soins par département
10. **nurse-medication-administration.controller.ts** - Administrations médicamenteuses par département
11. **acte-chirurgical.controller.ts** - Actes chirurgicaux par département
12. **followup.controller.ts** - Suivis par département
13. **pharmacie.controller.ts** - Pharmacie (peut avoir des départements)
14. **department.controller.ts** - Gestion des départements (accès global requis)
15. **staff.controller.ts** - Gestion du staff (accès global requis)
16. **user.controller.ts** - Gestion des utilisateurs (accès global requis)

## 📝 Comment appliquer le guard

### Étape 1: Importer le guard et le décorator
```typescript
import { DepartmentScopeGuard, RequireDepartmentScope } from '../staff/guards/department-scope.guard';
```

### Étape 2: Ajouter le guard au niveau du contrôleur
```typescript
@UseGuards(StaffGuard, TenantIsolationGuard, DepartmentScopeGuard)
@Controller('resource')
```

### Étape 3: Ajouter le décorator sur les méthodes qui nécessitent la vérification
```typescript
@Get()
@RequireDepartmentScope()
@RolesInternes(...)
async findAll(@Query('departmentId') departmentId?: number) {
  // ...
}
```

## 🔍 Logique de vérification

Le guard vérifie l'accès dans cet ordre:

1. **USER (propriétaire)** → Accès global automatique
2. **Nouveau système (MembershipRole)**:
   - Rôles hiérarchiques (ADMIN_HOPITAL, MEDECIN_DIRECTEUR) → Accès global
   - Scope GLOBAL → Accès global
   - Scope DEPARTMENT → Vérifie si departmentId correspond
   - Scope TEMPORARY/PROJECT → Vérifie si departmentId correspond
3. **Ancien système (Staff.departmentId)**:
   - Rôles ADMIN_GLOBAL, ADMIN_LOCAL → Accès global
   - Pas de departmentId → Accès global
   - departmentId correspond → Accès autorisé

## ⚠️ Notes importantes

1. **Pas de departmentId dans la requête**: Si aucun departmentId n'est fourni, l'accès est autorisé (pas de restriction)
2. **Rôles hiérarchiques**: ADMIN_HOPITAL et MEDECIN_DIRECTEUR ont toujours accès global
3. **Compatibilité**: Le guard fonctionne avec les deux systèmes (ancien et nouveau)
4. **Performance**: Le guard ne fait des requêtes DB que si nécessaire (nouveau système)

## 🧪 Tests recommandés

1. Tester avec un staff ayant scope DEPARTMENT sur un département spécifique
2. Tester avec un staff ayant scope GLOBAL
3. Tester avec un staff ADMIN_HOPITAL (accès global)
4. Tester avec un staff sans département (ancien système)
5. Tester le refus d'accès pour un département non autorisé
