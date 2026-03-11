# 📋 REFACTORING COMPLET - Système de Créneaux CHU

## 🎯 Objectif

Refactoring complet du système de planification hospitalière pour introduire les **créneaux horaires standards CHU** (A, B, C, AB) et les **blocs opératoires** (Bloc 1, Bloc 2, etc.), aligné avec les pratiques réelles des CHU.

## ✅ Changements Effectués

### 1. Backend - Nouvelles Entités

#### ✅ `ScheduleSlot` (Créneaux horaires)

- **Fichier** : `src/schedule/periodic/entities/schedule-slot.entity.ts`
- **Codes** : A (Matin), B (Midi), C (Garde), AB (Journée)
- **Structure** :
  - `code: ScheduleSlotCode` (A, B, C, AB)
  - `supervisor: Staff` (médecin superviseur obligatoire)
  - `staffAssignments: SlotStaffAssignment[]` (collaborateurs optionnels)
- **Contrainte** : Un créneau = un code unique par jour

#### ✅ `SlotStaffAssignment` (Assignation staff → créneau)

- **Fichier** : `src/schedule/periodic/entities/slot-staff-assignment.entity.ts`
- **Structure** :
  - `slot: ScheduleSlot`
  - `staff: Staff` (collaborateur)
- **Contrainte** : Un staff = une assignation par créneau

#### ✅ `BlocAssignment` (Blocs opératoires)

- **Fichier** : `src/schedule/periodic/entities/bloc-assignment.entity.ts`
- **Numéros** : BLOC_1, BLOC_2, BLOC_3, BLOC_4, BLOC_5
- **Structure** :
  - `blocNumber: BlocNumber`
  - `supervisor: Staff` (médecin superviseur obligatoire)
  - `staffAssignments: BlocStaffAssignment[]` (collaborateurs optionnels)
- **Contrainte** : Un bloc = un numéro unique par jour

#### ✅ `BlocStaffAssignment` (Assignation staff → bloc)

- **Fichier** : `src/schedule/periodic/entities/bloc-staff-assignment.entity.ts`
- **Structure** :
  - `blocAssignment: BlocAssignment`
  - `staff: Staff` (collaborateur)
  - `scheduleRole: ScheduleRole` (CHIRURGIEN, ANESTHESISTE, etc.)
- **Contrainte** : Un staff = une assignation par bloc

### 2. Backend - Entités Refactorées

#### ✅ `PeriodicDailyAssignment`

- **Fichier** : `src/schedule/periodic/entities/periodic-daily-assignment.entity.ts`
- **Changements** :
  - ❌ Supprimé : `medecinChef`, `medecinChefId`
  - ❌ Supprimé : `staffAssignments` (ancienne relation)
  - ❌ Supprimé : `blocStaffAssignments` (ancienne relation)
  - ✅ Ajouté : `slots: ScheduleSlot[]` (pour PERMANENCE/GARDE)
  - ✅ Ajouté : `blocAssignments: BlocAssignment[]` (pour BLOC_OPERATOIRE)

**Règle métier** : Le staff n'est JAMAIS assigné directement au jour. Tout passe par les créneaux (PERMANENCE/GARDE) ou les blocs (BLOC_OPERATOIRE).

### 3. Backend - DTOs

#### ✅ `AddSlotDto`

- **Fichier** : `src/schedule/periodic/dto/add-slot.dto.ts`
- **Structure** :
  ```typescript
  {
    code: ScheduleSlotCode, // A, B, C, AB
    supervisorId: number, // Obligatoire
    collaborators?: AddSlotStaffDto[], // Optionnels
    notes?: string
  }
  ```

#### ✅ `AddBlocDto`

- **Fichier** : `src/schedule/periodic/dto/add-bloc.dto.ts`
- **Structure** :
  ```typescript
  {
    blocNumber: BlocNumber, // BLOC_1, BLOC_2, etc.
    supervisorId: number, // Obligatoire
    collaborators?: AddBlocStaffDto[], // Optionnels
    notes?: string
  }
  ```

#### ✅ `AddDailyAssignmentDto` (Refactoré)

- **Fichier** : `src/schedule/periodic/dto/add-daily-assignment.dto.ts`
- **Changements** :
  - ❌ Supprimé : `medecinChefPublicId`, `permanents`, `gardiens`, `blocStaffAssignments`
  - ✅ Ajouté : `slots?: AddSlotDto[]` (pour PERMANENCE/GARDE)
  - ✅ Ajouté : `blocs?: AddBlocDto[]` (pour BLOC_OPERATOIRE)

### 4. Backend - Service

#### ✅ `PeriodicScheduleService.addDailyAssignment()`

- **Fichier** : `src/schedule/periodic/services/periodic-schedule.service.ts`
- **Refactoring complet** :
  - Pour PERMANENCE/GARDE : Crée des `ScheduleSlot` avec superviseur + collaborateurs
  - Pour BLOC_OPERATOIRE : Crée des `BlocAssignment` avec superviseur + collaborateurs
  - Validation : Superviseur obligatoire par créneau/bloc

#### ✅ `PeriodicScheduleService.getTodaySchedule()`

- **Adapté** : Charge les relations `slots` et `blocAssignments` au lieu des anciennes relations

#### ✅ `PeriodicScheduleService.getWeekSchedule()`

- **Adapté** : Charge les relations `slots` et `blocAssignments` au lieu des anciennes relations

### 5. Backend - Cron & Events

#### ✅ `ScheduleCronService.sendDailyReminders()`

- **Fichier** : `src/schedule/schedule.cron.ts`
- **Adapté** : Parcourt les créneaux et blocs pour notifier les superviseurs et collaborateurs

#### ✅ `ScheduleEventListener`

- **Fichier** : `src/schedule/schedule.events.ts`
- **Adapté** : Collecte les staffs assignés via les créneaux et blocs

### 6. Backend - Module

#### ✅ `PeriodicModule`

- **Fichier** : `src/schedule/periodic/periodic.module.ts`
- **Changements** :
  - ✅ Ajouté : `ScheduleSlot`, `SlotStaffAssignment`, `BlocAssignment`, `BlocStaffAssignment`
  - ⚠️ Conservé temporairement : `PeriodicStaffAssignment`, `PeriodicBlocStaffAssignment` (à supprimer après migration)

### 7. Backend - Migration

#### ✅ `AddScheduleSlotsAndBlocs1767338340934`

- **Fichier** : `src/migrations/1767338340934-AddScheduleSlotsAndBlocs.ts`
- **Tables créées** :
  - `schedule_slots`
  - `slot_staff_assignments`
  - `bloc_assignments`
  - `bloc_staff_assignments`
- **Contraintes** :
  - Foreign keys vers `periodic_daily_assignments` et `staff`
  - Indexes pour performance
  - Uniques constraints (un créneau/bloc = un code/numéro unique par jour)

### 8. Frontend - Types

#### ✅ Types TypeScript mis à jour

- **Fichier** : `src/features/schedule/types.ts`
- **Ajouté** :
  - `ScheduleSlotCode` enum (A, B, C, AB)
  - `BlocNumber` enum (BLOC_1, BLOC_2, etc.)
  - `ScheduleSlot` interface
  - `SlotStaffAssignment` interface
  - `BlocAssignment` interface
  - `BlocStaffAssignment` interface
- **Refactoré** :
  - `PeriodicDailyAssignment` : Utilise `slots` et `blocAssignments`
  - `AddDailyAssignmentDto` : Utilise `slots` et `blocs`

## 🎯 Règles Métier Respectées

### ✅ 1. Le staff n'est JAMAIS assigné directement au jour

- **Avant** : `dailyAssignment.staffAssignments` (assignation directe)
- **Maintenant** : `dailyAssignment.slots[].staffAssignments` ou `dailyAssignment.blocAssignments[].staffAssignments`

### ✅ 2. Superviseur obligatoire par créneau/bloc

- Chaque `ScheduleSlot` a un `supervisor` obligatoire
- Chaque `BlocAssignment` a un `supervisor` obligatoire

### ✅ 3. Collaborateurs optionnels

- Chaque créneau/bloc peut avoir 0 ou plusieurs collaborateurs

### ✅ 4. Codes de créneaux standards CHU

- **A** = Matin
- **B** = Midi
- **C** = Garde
- **AB** = Journée complète

### ✅ 5. Blocs opératoires sans horaires

- Organisation par numéro de bloc (Bloc 1, Bloc 2, etc.)
- Pas de notion d'horaires pour les blocs

## 📊 Structure de Données

### PERMANENCE / GARDE

```
PeriodicSchedule
  └── PeriodicDailyAssignment (jour)
      └── ScheduleSlot[] (créneaux)
          ├── supervisor (médecin obligatoire)
          └── SlotStaffAssignment[] (collaborateurs optionnels)
```

### BLOC_OPERATOIRE

```
PeriodicSchedule
  └── PeriodicDailyAssignment (jour)
      └── BlocAssignment[] (blocs)
          ├── supervisor (médecin obligatoire)
          └── BlocStaffAssignment[] (collaborateurs optionnels)
              └── scheduleRole (CHIRURGIEN, ANESTHESISTE, etc.)
```

## 🔄 Migration de Données

### ⚠️ Anciennes Entités (à supprimer après migration)

- `PeriodicStaffAssignment` : Remplacée par `SlotStaffAssignment`
- `PeriodicBlocStaffAssignment` : Remplacée par `BlocStaffAssignment`

### 📝 Script de Migration (à créer si données existantes)

Si des données existent dans les anciennes tables, créer un script pour :

1. Convertir `medecinChef` → créer un `ScheduleSlot` avec ce superviseur
2. Convertir `staffAssignments` → créer des `SlotStaffAssignment` dans le créneau
3. Convertir `blocStaffAssignments` → créer des `BlocStaffAssignment` dans un bloc

## 🚀 Prochaines Étapes

### Frontend

1. ⏳ Adapter `CreatePeriodicScheduleDialog` pour utiliser les créneaux/blocs
2. ⏳ Adapter `DayAssignmentDialog` pour gérer les créneaux (A, B, C, AB)
3. ⏳ Créer l'UI type CHU avec tableau staff × jours × créneaux
4. ⏳ Adapter `SchedulePage` pour afficher les créneaux

### Backend

1. ✅ Entités créées
2. ✅ DTOs créés
3. ✅ Service refactoré
4. ✅ Migration créée
5. ⏳ Tests unitaires à adapter
6. ⏳ Documentation API à mettre à jour

## 📝 Notes Importantes

### ⚠️ Breaking Changes

- Les anciennes propriétés (`medecinChef`, `staffAssignments`, `blocStaffAssignments`) n'existent plus
- Les DTOs ont changé de structure
- Les endpoints retournent maintenant `slots` et `blocAssignments` au lieu des anciennes relations

### ✅ Compatibilité

- Les anciennes entités sont temporairement conservées pour éviter les erreurs de compilation
- À supprimer après migration complète des données

### 🎯 Validation

- Le backend compile sans erreur ✅
- La migration est prête à être exécutée ✅
- Le frontend nécessite des adaptations pour utiliser les nouveaux types ✅

## 📚 Fichiers Modifiés

### Backend

- `src/schedule/periodic/entities/schedule-slot.entity.ts` (NOUVEAU)
- `src/schedule/periodic/entities/slot-staff-assignment.entity.ts` (NOUVEAU)
- `src/schedule/periodic/entities/bloc-assignment.entity.ts` (NOUVEAU)
- `src/schedule/periodic/entities/bloc-staff-assignment.entity.ts` (NOUVEAU)
- `src/schedule/periodic/entities/periodic-daily-assignment.entity.ts` (REFACTORÉ)
- `src/schedule/periodic/dto/add-slot.dto.ts` (NOUVEAU)
- `src/schedule/periodic/dto/add-bloc.dto.ts` (NOUVEAU)
- `src/schedule/periodic/dto/add-daily-assignment.dto.ts` (REFACTORÉ)
- `src/schedule/periodic/services/periodic-schedule.service.ts` (REFACTORÉ)
- `src/schedule/schedule.cron.ts` (ADAPTÉ)
- `src/schedule/schedule.events.ts` (ADAPTÉ)
- `src/schedule/periodic/periodic.module.ts` (MIS À JOUR)
- `src/migrations/1767338340934-AddScheduleSlotsAndBlocs.ts` (NOUVEAU)

### Frontend

- `src/features/schedule/types.ts` (MIS À JOUR)

## ✅ Statut Final

- ✅ **Backend** : Refactoring complet terminé, compile sans erreur
- ✅ **Migration** : Créée et prête à être exécutée
- ⏳ **Frontend** : Types mis à jour, UI à adapter
- ⏳ **Tests** : À adapter pour les nouvelles structures

---

**Date de création** : 2024
**Dernière mise à jour** : 2024
**Statut** : ✅ Backend terminé, Frontend en cours
