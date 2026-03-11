# 🏥 MODÈLE MÉTIER FINAL - Système de Planning CHU

## 🎯 Vision Architecturale

**Principe fondamental** : UN SEUL PROGRAMME OFFICIEL (hebdomadaire ou mensuel) créé par ADMIN_LOCAL. Les jours ne sont JAMAIS autonomes. Les vues "Aujourd'hui", "Semaine", "Mois" sont des filtres de lecture.

---

## 📐 ENTITÉS DÉFINITIVES

### 1. `PeriodicSchedule` (Programme officiel)
**Rôle** : Programme hebdomadaire ou mensuel, source de vérité unique.

**Propriétés** :
- `periodType`: WEEKLY | MONTHLY
- `startDate`, `endDate`
- `type`: PERMANENCE | GARDE | BLOC_OPERATOIRE
- `status`: DRAFT → CONFIRMED → ACTIVE → COMPLETED
- `departmentId`
- `createdByStaffId` (ADMIN_LOCAL obligatoire)

**Règles** :
- Un seul programme ACTIF par département/type à la fois
- Modification uniquement en DRAFT
- Activation = devient référence officielle

---

### 2. `PeriodicDailyAssignment` (Conteneur du jour)
**Rôle** : Conteneur pour un jour spécifique dans le programme.

**Propriétés** :
- `periodicScheduleId`
- `date`
- `slots: ScheduleSlot[]` (pour PERMANENCE/GARDE)
- `blocAssignments: BlocAssignment[]` (pour BLOC_OPERATOIRE)

**Règles** :
- Un seul DailyAssignment par jour/programme
- Le staff n'est JAMAIS assigné directement ici

---

### 3. `ScheduleSlot` (Créneau horaire)
**Rôle** : Créneau standard CHU (A, B, C, AB).

**Propriétés** :
- `code`: A | B | C | AB
- `supervisorId` (obligatoire)
- `staffAssignments: SlotStaffAssignment[]` (collaborateurs)

**Codes standards** :
- **A** = Matin
- **B** = Midi
- **C** = Garde
- **AB** = Journée complète

**Règles** :
- Un créneau = un code unique par jour
- Superviseur obligatoire
- Collaborateurs optionnels

---

### 4. `SlotStaffAssignment` (Staff → Créneau)
**Rôle** : Assignation d'un collaborateur à un créneau.

**Propriétés** :
- `slotId`
- `staffId`

**Règles** :
- Un staff = une assignation par créneau
- Le superviseur ne peut pas être collaborateur

---

### 5. `BlocAssignment` (Bloc opératoire)
**Rôle** : Bloc opératoire (Bloc 1, 2, 3, 4, 5).

**Propriétés** :
- `blocNumber`: BLOC_1 | BLOC_2 | BLOC_3 | BLOC_4 | BLOC_5
- `supervisorId` (obligatoire)
- `staffAssignments: BlocStaffAssignment[]` (collaborateurs)

**Règles** :
- Un bloc = un numéro unique par jour
- Superviseur obligatoire
- Pas d'horaires

---

### 6. `BlocStaffAssignment` (Staff → Bloc)
**Rôle** : Assignation d'un collaborateur à un bloc.

**Propriétés** :
- `blocAssignmentId`
- `staffId`
- `scheduleRole`: CHIRURGIEN | ANESTHESISTE | INSTRUMENTISTE | etc.

---

### 7. `RotationPattern` (NOUVEAU - Roulement)
**Rôle** : Modèle de roulement pour programmation rapide.

**Propriétés** :
- `periodicScheduleId`
- `name`: "Équipe A", "Rotation standard", etc.
- `patternType`: WEEKLY | CUSTOM
- `slots`: Array<{ dayOfWeek: number, slotCode: ScheduleSlotCode, supervisorId: number, collaboratorIds: number[] }>
- `blocs`: Array<{ dayOfWeek: number, blocNumber: BlocNumber, supervisorId: number, collaborators: Array<{ staffId: number, role: ScheduleRole }> }>

**Usage** :
- Permet de créer un modèle de semaine
- Appliquer le modèle à toute la période
- Ajuster manuellement après application

---

## ⚠️ RÈGLES MÉTIER STRICTES (À IMPLÉMENTER)

### 1. Conflits Interdits

#### ❌ Conflit AB + A/B/C
Un staff ne peut pas être :
- En AB (Journée) ET en A/B/C le même jour

#### ❌ Conflit C + A/B
Un staff ne peut pas être :
- En C (Garde) ET en A/B le même jour

#### ❌ Conflit 2 créneaux différents
Un staff ne peut pas être :
- En A ET en B le même jour
- En A ET en C le même jour
- En B ET en C le même jour

#### ❌ Conflit Bloc opératoire
Un staff ne peut être que dans :
- UN seul bloc par jour
- Un superviseur ne peut superviser qu'un seul bloc

### 2. Supervision

#### ✅ Superviseur obligatoire
- Chaque créneau/bloc a 1 superviseur obligatoire
- Le superviseur ne peut pas être collaborateur ailleurs le même jour

### 3. Charge Humaine (Warnings)

#### ⚠️ Gardes consécutives
- Éviter 2 gardes (C) consécutives
- Warning si détecté

#### ⚠️ Garde → Matin direct
- Éviter C (garde) suivi de A (matin) le lendemain
- Warning si détecté

---

## 🖥️ UI CHU - ÉCRANS OBLIGATOIRES

### ÉCRAN 1 : Planning Global (PRINCIPAL)
**Vue tableau STAFF × JOURS**

```
┌─────────────┬─────┬─────┬─────┬─────┬─────┐
│ Staff       │ Lun │ Mar │ Mer │ Jeu │ Ven │
├─────────────┼─────┼─────┼─────┼─────┼─────┤
│ Dr A        │  A  │  B  │  C  │  -  │ AB │
│ Dr B        │  B  │  A  │  -  │  C  │  B │
│ Inf Marie   │ AB  │ AB  │ AB  │ AB  │ AB │
└─────────────┴─────┴─────┴─────┴─────┴─────┘
```

**Fonctionnalités** :
- Lettres visibles directement (A, B, C, AB)
- Couleurs par type (A=bleu, B=vert, C=rouge, AB=orange)
- Scroll horizontal si mois
- Clic sur cellule = édition du jour
- Filtres : Département, Type, Semaine/Mois

---

### ÉCRAN 2 : Édition d'un jour (Modal/Panneau)
**Pour un jour donné**

**PERMANENCE / GARDE** :
- Slots A / B / C / AB
- Pour chaque slot :
  - Superviseur (select staff)
  - Collaborateurs (multi-select)
  - Bouton "Supprimer créneau"

**BLOC_OPERATOIRE** :
- Bloc 1, Bloc 2, Bloc 3...
- Pour chaque bloc :
  - Superviseur (select staff)
  - Collaborateurs + rôle (chirurgien, anesthésiste...)
  - Bouton "Supprimer bloc"

**Validations visibles** :
- Warnings de conflits en temps réel
- Indication si superviseur déjà assigné ailleurs

---

### ÉCRAN 3 : Vue Individuelle STAFF
**Chaque staff voit son planning**

```
Semaine du 10–16 mars
Lun : A
Mar : B
Mer : Repos
Jeu : C
Ven : AB
```

**Fonctionnalités** :
- Lecture seule
- Générée automatiquement depuis le programme ACTIF
- Filtre par période (semaine/mois)

---

### ÉCRAN 4 : Création de Programme
**Workflow complet**

1. **Informations générales** :
   - Hebdomadaire ou Mensuel
   - Département
   - Type (Permanence / Bloc)

2. **Calendrier affiché IMMÉDIATEMENT** :
   - Tous les jours de la période
   - Liste du personnel visible

3. **Programmation** :
   - **Option 1** : Jour par jour (manuel)
   - **Option 2** : Par roulement (appliquer un modèle)

4. **Roulement** :
   - Créer un modèle de semaine
   - Appliquer à toute la période
   - Ajuster manuellement après

---

## 🔐 Permissions

- **ADMIN_LOCAL** :
  - Crée, modifie, active le programme
  - Accès à tous les écrans

- **STAFF** :
  - Lecture uniquement
  - Vue personnelle (ÉCRAN 3)

---

## 🎯 Prochaines Étapes d'Implémentation

1. ✅ Entités de base créées
2. ⏳ Ajouter `RotationPattern` entité
3. ⏳ Implémenter règles métier (conflits, supervision, charge)
4. ⏳ Créer UI ÉCRAN 1 (Planning Global)
5. ⏳ Créer UI ÉCRAN 2 (Édition jour)
6. ⏳ Créer UI ÉCRAN 3 (Vue individuelle)
7. ⏳ Créer UI ÉCRAN 4 (Création avec roulement)

