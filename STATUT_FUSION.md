# ✅ STATUT DE LA FUSION - UN SEUL SYSTÈME

## 🎯 Objectif

**UN SEUL PROGRAMME** = `PeriodicSchedule` (hebdo/mensuel)
- Tous les jours dans `PeriodicDailyAssignment`
- Les vues "aujourd'hui" / "semaine" = filtres de lecture
- **DailySchedule disparaît progressivement**

---

## ✅ CE QUI A ÉTÉ FAIT

### 1. Relations adaptées (Phase 1)

#### ✅ SurgicalBlockSchedule
- ✅ Ajout de la relation vers `PeriodicDailyAssignment` (nouveau système)
- ✅ Conservation temporaire de la relation vers `DailySchedule` (ancien système)
- ✅ Index mis à jour

#### ✅ ScheduleChangeLog
- ✅ Ajout de la relation vers `PeriodicSchedule` (nouveau système)
- ✅ Conservation temporaire de la relation vers `DailySchedule` (ancien système)
- ✅ Index mis à jour

#### ✅ PeriodicDailyAssignment
- ✅ Ajout de la relation `OneToMany` vers `SurgicalBlockSchedule`

#### ✅ PeriodicSchedule
- ✅ Ajout de la relation `OneToMany` vers `ScheduleChangeLog`

---

## ⚠️ CE QUI RESTE À FAIRE

### Phase 2 : Supprimer DailySchedule progressivement

#### 1. Adapter les services
- [ ] Adapter `PeriodicScheduleService` pour être le seul service
- [ ] Supprimer `ScheduleService` (ancien)
- [ ] Adapter toutes les méthodes pour utiliser `PeriodicSchedule`

#### 2. Adapter les controllers
- [ ] `PeriodicScheduleController` devient le seul controller
- [ ] Supprimer `ScheduleController` (ancien)
- [ ] Routes : `/schedules` pour tout

#### 3. Décision sur ScheduleAssignment
- [ ] Option A : Supprimer complètement (recommandé)
- [ ] Option B : Adapter pour pointer vers `PeriodicDailyAssignment`
- [ ] Option C : Fusionner dans `PeriodicStaffAssignment` (meilleure option)
  - Ajouter check-in/check-out dans `PeriodicStaffAssignment`
  - Ajouter remplacements dans `PeriodicStaffAssignment`

#### 4. Supprimer les références à DailySchedule
- [ ] Supprimer `DailySchedule` entity
- [ ] Supprimer les imports
- [ ] Supprimer les DTOs liés
- [ ] Supprimer les migrations liées

#### 5. Migrations de base de données
- [ ] Créer migration pour ajouter `dailyAssignmentId` dans `surgical_block_schedules`
- [ ] Créer migration pour ajouter `scheduleId` dans `schedule_change_logs`
- [ ] Migration des données existantes (si DailySchedule contient des données)
- [ ] Supprimer les colonnes `dailyScheduleId` après migration

### Phase 3 : Frontend

#### 1. Une seule page `/schedules`
- [ ] Supprimer `DailySchedulePage`
- [ ] Adapter `PeriodicSchedulePage` pour devenir `SchedulePage`
- [ ] Vues filtrées : Aujourd'hui, Cette semaine, Ce mois

#### 2. API unifiée
- [ ] Supprimer `scheduleApi.ts` (ancien)
- [ ] Adapter `periodicScheduleApi.ts` pour devenir `scheduleApi.ts`
- [ ] Routes backend : `/schedules` pour tout

---

## 📊 Structure actuelle (après Phase 1)

```
PeriodicSchedule (système principal)
  ├── dailyAssignments: PeriodicDailyAssignment[]
  │   ├── staffAssignments: PeriodicStaffAssignment[]
  │   ├── blocStaffAssignments: PeriodicBlocStaffAssignment[]
  │   └── surgicalBlocks: SurgicalBlockSchedule[] ← NOUVEAU
  └── changeLogs: ScheduleChangeLog[] ← NOUVEAU

DailySchedule (ancien système - à supprimer)
  ├── assignments: ScheduleAssignment[] ← À décider
  ├── surgicalBlocks: SurgicalBlockSchedule[] ← Déjà migré
  └── changeLogs: ScheduleChangeLog[] ← Déjà migré
```

---

## 🔄 Migration progressive

**Stratégie** : Migration progressive avec compatibilité temporaire
1. ✅ Ajouter les nouvelles relations (FAIT)
2. ⏳ Migrer les données (À FAIRE)
3. ⏳ Supprimer les anciennes relations (À FAIRE)
4. ⏳ Supprimer DailySchedule (À FAIRE)

---

## 🚨 Points d'attention

1. **ScheduleAssignment** : Besoin de décider si on le supprime ou on l'adapte
2. **Données existantes** : Si DailySchedule contient des données, il faut une migration
3. **Services/Controllers** : Fusionner les deux systèmes progressivement
4. **Tests** : Adapter tous les tests après la fusion

---

**Dernière mise à jour** : Phase 1 terminée - Relations adaptées
**Prochaine étape** : Phase 2 - Adapter les services

