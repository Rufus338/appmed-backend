# 🎯 PLAN DE FUSION - UN SEUL SYSTÈME DE PROGRAMMES

## 📋 Vision finale

**UN SEUL PROGRAMME** = `PeriodicSchedule` (hebdomadaire ou mensuel)

- Contient tous les jours via `PeriodicDailyAssignment`
- Les vues "aujourd'hui" / "semaine" = filtres de lecture
- **DailySchedule doit disparaître**

---

## 🔄 Stratégie de migration

### Phase 1 : Renommer et unifier les entités

#### Option A : Renommer PeriodicSchedule → Schedule (RECOMMANDÉ)

- `PeriodicSchedule` → `Schedule` (entité principale)
- `PeriodicDailyAssignment` → `DailyAssignment` (jours dans le programme)
- Garder `PeriodicStaffAssignment` et `PeriodicBlocStaffAssignment`

#### Option B : Garder les noms mais supprimer DailySchedule

- Garder `PeriodicSchedule` comme nom
- Supprimer complètement `DailySchedule`

**Recommandation : Option A** pour plus de simplicité

---

## 🗂️ Changements backend à effectuer

### 1. Entités à SUPPRIMER

- ❌ `DailySchedule` → Supprimer
- ❌ Toutes les références à `DailySchedule`

### 2. Entités à RENOMMER/ADAPTER

- ✅ `PeriodicSchedule` → `Schedule` (ou garder le nom)
- ✅ `PeriodicDailyAssignment` → `DailyAssignment`
- ✅ `PeriodicStaffAssignment` → `StaffAssignment` (ou garder)
- ✅ `PeriodicBlocStaffAssignment` → `BlocStaffAssignment` (ou garder)

### 3. Relations à MODIFIER

- `ScheduleAssignment` → Doit pointer vers `DailyAssignment` au lieu de `DailySchedule`
- `SurgicalBlockSchedule` → Doit pointer vers `DailyAssignment` au lieu de `DailySchedule`
- `ScheduleChangeLog` → Doit pointer vers `Schedule` au lieu de `DailySchedule`

### 4. Services à FUSIONNER

- `ScheduleService` (ancien) → Supprimer ou fusionner dans `PeriodicScheduleService`
- `PeriodicScheduleService` → Devenir `ScheduleService` (le seul service)
- Supprimer toutes les méthodes liées à `DailySchedule`

### 5. Controllers à UNIFIER

- `ScheduleController` (ancien) → Supprimer ou adapter
- `PeriodicScheduleController` → Devenir `ScheduleController`
- Routes : `/schedules` pour tout

### 6. DTOs à UNIFIER

- Supprimer `CreateScheduleDto` (journalier)
- Utiliser `CreatePeriodicScheduleDto` comme base
- Adapter `AddDailyAssignmentDto` pour être le seul système

---

## 📊 Structure finale des entités

```typescript
// Schedule (ancien PeriodicSchedule)
Schedule {
  id
  publicId
  periodType: WEEKLY | MONTHLY
  startDate
  endDate
  type: PERMANENCE | GARDE | BLOC_OPERATOIRE
  department
  status: DRAFT → CONFIRMED → ACTIVE
  createdByStaff (ADMIN_LOCAL)
  dailyAssignments: DailyAssignment[]  // Tous les jours
}

// DailyAssignment (ancien PeriodicDailyAssignment)
DailyAssignment {
  id
  schedule: Schedule
  date
  medecinChef? (si PERMANENCE/GARDE)
  staffAssignments: StaffAssignment[]  // Permanents/Gardiens
  blocStaffAssignments: BlocStaffAssignment[]  // Staff bloc
  surgicalBlocks: SurgicalBlock[]  // Blocs opératoires
}
```

---

## 🔧 Endpoints finaux

**Route unique** : `/schedules`

### CRUD Programme

- `POST /schedules` - Créer un programme (hebdo/mensuel)
- `GET /schedules` - Lister avec filtres (date, département, type)
- `GET /schedules/:id` - Détails d'un programme
- `GET /schedules/today` - Programmes actifs aujourd'hui (filtre)
- `GET /schedules/week` - Programmes de la semaine (filtre)
- `PATCH /schedules/:id/status` - Changer statut
- `DELETE /schedules/:id` - Supprimer (si DRAFT)

### Gestion des jours

- `POST /schedules/:id/days` - Ajouter/modifier assignations d'un jour
- `GET /schedules/:id/days/:date` - Assignations d'un jour spécifique

### Blocs opératoires

- `POST /schedules/:id/days/:date/blocks` - Ajouter un bloc
- `PUT /schedules/:id/days/:date/blocks/:blockId` - Modifier
- `DELETE /schedules/:id/days/:date/blocks/:blockId` - Supprimer

---

## 📱 Frontend - Une seule page

### Route unique : `/schedules`

**Onglets (vues filtrées)** :

1. **Aujourd'hui** - Filtre : date = aujourd'hui
2. **Cette semaine** - Filtre : période de la semaine
3. **Mois** - Filtre : période du mois

**Actions (ADMIN_LOCAL uniquement)** :

- Créer un programme (hebdo/mensuel)
- Organiser les jours
- Activer le programme

**Lecture (tous)** :

- Consulter son planning
- Voir les programmes actifs

---

## ⚠️ Migration des données (si DailySchedule existe)

Si des données `DailySchedule` existent :

1. Créer un script de migration
2. Convertir chaque `DailySchedule` en `DailyAssignment` dans un `Schedule` approprié
3. Regrouper par semaine/mois

---

## ✅ Ordre d'implémentation

1. ✅ Renommer entités (ou garder noms actuels)
2. ✅ Adapter relations (ScheduleAssignment, SurgicalBlockSchedule, ScheduleChangeLog)
3. ✅ Fusionner services
4. ✅ Unifier controllers
5. ✅ Adapter DTOs
6. ✅ Créer migrations
7. ✅ Adapter frontend (une seule page avec vues)
8. ✅ Tests

---

**Objectif** : Un seul système, plusieurs vues filtrées.
