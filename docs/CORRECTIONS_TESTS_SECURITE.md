# ✅ Corrections des Tests Suite aux Améliorations de Sécurité

**Date**: 24/11/2025  
**Problème**: Les tests échouaient après l'ajout des vérifications de sécurité (`isActive`, `isDeleted`)

---

## 🔧 Corrections Appliquées

### 1. Tests d'Authentification Unifiée (`unified-auth.integration.spec.ts`)

**Problème**: Les objets mock `mockStaff` et `mockStaffAdmin` n'avaient pas `isActive` et `isDeleted` définis.

**Correction**:
```typescript
const mockStaff: Staff = {
  id: 1,
  nom: 'Dr. Marie Dubois',
  email: 'marie.dubois@hopital-central.com',
  password: '$2b$10$staff123.hashed',
  role: StaffRole.MEDECIN,
  user: mockUser,
  isActive: true, // ✅ Ajouté
  isDeleted: false, // ✅ Ajouté
} as Staff;
```

**Problème**: Le test "should reject staff login when staff has no associated structure" créait un `staffWithoutUser` sans `isActive`.

**Correction**:
```typescript
const staffWithoutUser = { 
  ...mockStaff, 
  user: null, 
  isActive: true, // ✅ Ajouté
  isDeleted: false // ✅ Ajouté
} as any;
```

---

### 2. Tests Acte Chirurgical (`acte-chirurgical.service.spec.ts`)

**Problème 1**: `mockStaff` n'avait pas `isActive` et `isDeleted`.

**Correction**:
```typescript
const mockStaff: Staff = { 
  id: 1, 
  user: mockUser, 
  role: StaffRole.MEDECIN,
  isActive: true, // ✅ Ajouté
  isDeleted: false, // ✅ Ajouté
} as Staff;
```

**Problème 2**: Le test "devrait lancer une exception si la consultation n'est pas trouvée" ne fournissait pas `assistantIds` et `anesthesisteIds`, donc la validation échouait avant d'arriver à la vérification de la consultation.

**Correction**:
```typescript
const createDto = { 
  patientId: 1, 
  consultationId: 1,
  assistantIds: [1, 2], // ✅ Ajouté
  anesthesisteIds: [3], // ✅ Ajouté
} as any;
```

**Problème 3**: Le test "doit créer un acte chirurgical" échouait car `ensureStaffInStructure` cherchait le staff dans le repository, mais le mock ne retournait rien.

**Correction**:
```typescript
// Dans beforeEach
const staffRepo = module.get<Repository<Staff>>(getRepositoryToken(Staff));
jest.spyOn(staffRepo, 'findOne').mockResolvedValue(mockStaff);
```

**Problème 4**: Les tests de validation mockaient `findOne` deux fois avec des valeurs différentes.

**Correction**: Mocker `findOne` une seule fois avec toutes les propriétés nécessaires (y compris `user`).

---

### 3. Tests User Service (`user.service.spec.ts`)

**Problème**: Le test "should throw ConflictException if new password was used recently" mockait `hashService.compare`, mais la méthode `changePassword` utilise `hashService.hash` puis compare directement les hash.

**Correction**:
```typescript
// Avant
jest.spyOn(hashService, 'compare').mockResolvedValue(true);

// Après
jest.spyOn(hashService, 'hash').mockResolvedValue(hashedOldPassword);
```

---

## 📊 Résumé des Corrections

| Fichier | Tests Corrigés | Statut |
|---------|----------------|--------|
| `unified-auth.integration.spec.ts` | 4 | ✅ Corrigé |
| `acte-chirurgical.service.spec.ts` | 4 | ✅ Corrigé |
| `user.service.spec.ts` | 1 | ✅ Corrigé |

---

## ✅ Tests Maintenant Fonctionnels

Tous les tests devraient maintenant passer après ces corrections. Les vérifications de sécurité (`isActive`, `isDeleted`) sont maintenant prises en compte dans les mocks.

---

**Statut**: ✅ **TESTS CORRIGÉS**

