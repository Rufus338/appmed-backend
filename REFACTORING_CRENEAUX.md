# 🔄 Refactoring Système de Créneaux CHU

## 📋 Vue d'ensemble

Refactoring complet du système de planification pour introduire les **créneaux horaires standards CHU** (A, B, C, AB) et les **blocs opératoires** (Bloc 1, Bloc 2, etc.).

## ✅ Changements effectués

### 1. Nouvelles entités créées

- ✅ `ScheduleSlot` : Créneaux horaires (A=Matin, B=Midi, C=Garde, AB=Journée)
- ✅ `SlotStaffAssignment` : Assignation staff → créneau
- ✅ `BlocAssignment` : Blocs opératoires (Bloc 1, Bloc 2, etc.)
- ✅ `BlocStaffAssignment` : Assignation staff → bloc

### 2. Entités refactorées

- ✅ `PeriodicDailyAssignment` : Utilise maintenant `slots` et `blocAssignments` au lieu d'assignations directes
- ⚠️ `PeriodicStaffAssignment` et `PeriodicBlocStaffAssignment` : À supprimer après migration

### 3. DTOs créés

- ✅ `AddSlotDto` : Pour ajouter un créneau avec superviseur + collaborateurs
- ✅ `AddBlocDto` : Pour ajouter un bloc opératoire avec superviseur + collaborateurs
- ✅ `AddDailyAssignmentDto` : Refactoré pour utiliser `slots` et `blocs`

### 4. Module mis à jour

- ✅ `PeriodicModule` : Imports des nouvelles entités

## 🔨 Changements à effectuer

### 1. Service `PeriodicScheduleService`

**À refactorer :**

- `addDailyAssignment()` : Utiliser les créneaux/blocs au lieu des assignations directes
- `getTodaySchedule()` : Charger les relations `slots` et `blocAssignments`
- `getWeekSchedule()` : Idem
- Toutes les méthodes qui utilisent `medecinChef`, `staffAssignments`, `blocStaffAssignments`

**Nouvelle logique :**

```typescript
// Pour PERMANENCE/GARDE
// Au lieu de : dailyAssignment.medecinChef + staffAssignments
// Maintenant : dailyAssignment.slots[] (chaque slot a supervisor + collaborators)

// Pour BLOC_OPERATOIRE
// Au lieu de : blocStaffAssignments
// Maintenant : dailyAssignment.blocAssignments[] (chaque bloc a supervisor + collaborators)
```

### 2. Migration de base de données

**À créer :**

- Créer les tables `schedule_slots`, `slot_staff_assignments`, `bloc_assignments`, `bloc_staff_assignments`
- Migrer les données existantes (si nécessaire)
- Supprimer les anciennes tables après migration

### 3. Controller

**À adapter :**

- Endpoints qui retournent `PeriodicDailyAssignment` doivent inclure les relations `slots` et `blocAssignments`

### 4. Frontend

**À créer :**

- UI type CHU avec tableau staff × jours × créneaux
- Composants pour gérer les créneaux (A, B, C, AB)
- Composants pour gérer les blocs opératoires

## 🎯 Règles métier à respecter

1. **Le staff n'est JAMAIS assigné directement au jour**
   - Tout passe par les créneaux (PERMANENCE/GARDE) ou blocs (BLOC_OPERATOIRE)

2. **Superviseur obligatoire par créneau/bloc**
   - Chaque créneau a 1 médecin superviseur obligatoire
   - Chaque bloc a 1 médecin superviseur obligatoire

3. **Collaborateurs optionnels**
   - Chaque créneau/bloc peut avoir 0 ou plusieurs collaborateurs

4. **Codes de créneaux standards**
   - A = Matin
   - B = Midi
   - C = Garde
   - AB = Journée complète

## 📝 Prochaines étapes

1. ✅ Créer les entités (FAIT)
2. ✅ Créer les DTOs (FAIT)
3. ⏳ Refactorer le service
4. ⏳ Créer la migration
5. ⏳ Adapter le controller
6. ⏳ Créer l'UI frontend
