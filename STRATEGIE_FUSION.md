# 🔄 Stratégie de fusion - UN SEUL SYSTÈME

## 🎯 Objectif

**UN SEUL PROGRAMME** = `PeriodicSchedule` (hebdo/mensuel)
- Tous les jours sont dans `PeriodicDailyAssignment`
- Les vues "aujourd'hui" / "semaine" = filtres de lecture
- **DailySchedule disparaît**

---

## 📊 Changements d'entités

### ✅ À GARDER (et adapter)

1. **PeriodicSchedule** → Devient le système principal
   - Pas de changement de structure
   - Juste le renommer en `Schedule` (optionnel)

2. **PeriodicDailyAssignment** → Devient `DailyAssignment`
   - Point d'entrée pour tous les jours
   - Tous les autres objets pointent vers lui

3. **PeriodicStaffAssignment** → Existe déjà (PERMANENT/GARDIEN)

4. **PeriodicBlocStaffAssignment** → Existe déjà (staff bloc)

### ❌ À SUPPRIMER

1. **DailySchedule** → Supprimer complètement
   - Plus aucune référence

### 🔄 À ADAPTER (changer les relations)

1. **ScheduleAssignment** (ancien système)
   - ❌ Actuellement : `dailySchedule: DailySchedule`
   - ✅ Nouveau : `dailyAssignment: PeriodicDailyAssignment`
   - **Décision** : Adapter cette entité ou la supprimer ?
   - **Note** : Elle semble servir pour les check-in/check-out, remplacements, etc.
   - **Recommandation** : La supprimer et utiliser uniquement `PeriodicStaffAssignment` et `PeriodicBlocStaffAssignment`

2. **SurgicalBlockSchedule**
   - ❌ Actuellement : `dailySchedule: DailySchedule`
   - ✅ Nouveau : `dailyAssignment: PeriodicDailyAssignment`
   - **Décision** : Adapter la relation

3. **ScheduleChangeLog**
   - ❌ Actuellement : `dailySchedule: DailySchedule`
   - ✅ Nouveau : `schedule: PeriodicSchedule`
   - **Décision** : Adapter la relation

---

## 🤔 Questions à résoudre

### Question 1 : ScheduleAssignment

**Option A** : Supprimer complètement `ScheduleAssignment`
- Avantage : Système plus simple
- Inconvénient : Perd les fonctionnalités de check-in/check-out, remplacements

**Option B** : Adapter `ScheduleAssignment` pour pointer vers `PeriodicDailyAssignment`
- Avantage : Garde les fonctionnalités existantes
- Inconvénient : Deux systèmes d'assignation (PeriodicStaffAssignment + ScheduleAssignment)

**Option C** : Fusionner les fonctionnalités de `ScheduleAssignment` dans `PeriodicStaffAssignment`
- Avantage : Un seul système d'assignation
- Inconvénient : Plus de travail, migration des données

**👉 Recommandation : Option C** - Fusionner dans PeriodicStaffAssignment

### Question 2 : Nommage

**Option A** : Renommer tout
- `PeriodicSchedule` → `Schedule`
- `PeriodicDailyAssignment` → `DailyAssignment`
- `PeriodicStaffAssignment` → `StaffAssignment`
- `PeriodicBlocStaffAssignment` → `BlocStaffAssignment`

**Option B** : Garder les noms actuels
- `PeriodicSchedule` reste `PeriodicSchedule`
- Supprimer juste `DailySchedule`

**👉 Recommandation : Option B** - Moins de changements, moins de risques

---

## 📝 Plan d'action

### Phase 1 : Adapter les relations (sans supprimer DailySchedule pour l'instant)

1. ✅ Adapter `SurgicalBlockSchedule` pour pointer vers `PeriodicDailyAssignment`
   - Ajouter relation optionnelle vers `PeriodicDailyAssignment`
   - Garder temporairement la relation vers `DailySchedule` (pour migration)

2. ✅ Adapter `ScheduleChangeLog` pour pointer vers `PeriodicSchedule`
   - Ajouter relation optionnelle vers `PeriodicSchedule`
   - Garder temporairement la relation vers `DailySchedule`

3. ✅ Décider du sort de `ScheduleAssignment`
   - Option recommandée : Fusionner dans `PeriodicStaffAssignment`

### Phase 2 : Supprimer DailySchedule

1. ✅ Supprimer toutes les références à `DailySchedule`
2. ✅ Supprimer `ScheduleService` (ancien)
3. ✅ Supprimer `ScheduleController` (ancien)
4. ✅ Utiliser uniquement `PeriodicScheduleService` et `PeriodicScheduleController`
5. ✅ Renommer les services/controllers si nécessaire

### Phase 3 : Migration des données (si nécessaire)

1. ✅ Script de migration pour convertir `DailySchedule` → `PeriodicSchedule` + `PeriodicDailyAssignment`

### Phase 4 : Frontend

1. ✅ Une seule page `/schedules`
2. ✅ Vues filtrées : Aujourd'hui, Cette semaine, Ce mois
3. ✅ Création = créer un programme périodique

---

## 🚀 Démarrons par l'adaptation des relations

**Ordre** :
1. Adapter `SurgicalBlockSchedule` → relation vers `PeriodicDailyAssignment`
2. Adapter `ScheduleChangeLog` → relation vers `PeriodicSchedule`
3. Décider pour `ScheduleAssignment` (recommandation : fusionner dans PeriodicStaffAssignment)
4. Supprimer DailySchedule progressivement

