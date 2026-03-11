# 🔄 GUIDE - MIGRATION FUSIONNÉE

**Date** : 2025-11-25  
**Migration** : `1764060864131-InitMigration.ts`  
**Status** : ✅ Migration fusionnée prête à être exécutée

---

## 📋 RÉSUMÉ

La migration `1764060864131-InitMigration.ts` fusionne **3 migrations** en une seule :

1. ✅ **Suppression des anciens index** (de `InitMigration.ts` générée automatiquement)
2. ✅ **Ajout de `createdByStaffId`** (de `AddCreatedByStaffId.ts`)
3. ✅ **Création de 50+ index de performance** (de `AddPerformanceIndexes.ts`)

---

## 🚀 EXÉCUTION

### 1. Exécuter la Migration

```bash
npm run migration:run
```

### 2. Vérifier le Statut

```bash
npm run typeorm -- migration:show
```

### 3. Vérifier les Colonnes Créées

```sql
-- Vérifier que createdByStaffId existe dans toutes les tables
SELECT 
  table_name, 
  column_name 
FROM information_schema.columns 
WHERE column_name = 'createdByStaffId'
ORDER BY table_name;
```

**Résultat attendu** :
```
table_name              | column_name
------------------------|------------------
acte_chirurgical        | createdByStaffId
consultation            | createdByStaffId
hospitalization_followup| createdByStaffId
ordonnance              | createdByStaffId
```

### 4. Vérifier les Index Créés

```sql
-- Vérifier tous les index créés
SELECT 
  tablename, 
  indexname 
FROM pg_indexes 
WHERE schemaname = 'public' 
AND indexname LIKE 'idx_%'
ORDER BY tablename, indexname;
```

**Résultat attendu** : **50+ index** créés

---

## 📊 CONTENU DE LA MIGRATION

### Étape 1 : Suppression des Anciens Index

Supprime les index suivants (pour les recréer optimisés) :
- `idx_consultation_patient_id`
- `idx_consultation_user_id`
- `idx_consultation_medecin_id`
- `idx_consultation_created_at`
- `idx_consultation_user_created`
- `idx_patient_user_id`
- `idx_patient_archived`
- `idx_patient_created_at`
- `idx_facture_user_date`

### Étape 2 : Ajout de `createdByStaffId`

Ajoute la colonne `createdByStaffId` aux 4 tables :
1. ✅ `consultation`
2. ✅ `ordonnance`
3. ✅ `hospitalization_followup`
4. ✅ `acte_chirurgical`

**Mise à jour des données existantes** :
- **Consultation** : `createdByStaffId = medecinId` (fallback)
- **FollowUp** : `createdByStaffId = staffId` (fallback)
- **ActeChirurgical** : `createdByStaffId = chirurgienId` ou `medecinId` (fallback)

### Étape 3 : Création des Index de Performance

Crée **50+ index** pour optimisation :

#### Consultation (7 index)
- `idx_consultation_user_id` - Isolation tenant
- `idx_consultation_created_by_staff_id` - Sécurité créateur-only
- `idx_consultation_patient_id` - Recherche par patient
- `idx_consultation_medecin_id` - Recherche par médecin
- `idx_consultation_created_at` - Tri par date
- `idx_consultation_is_validated` - Filtrage par validation
- `idx_consultation_user_created_at` - Composite (tenant + date)

#### Ordonnance (5 index)
- `idx_ordonnance_created_by_staff_id` - Sécurité créateur-only
- `idx_ordonnance_consultation_id` - Recherche par consultation
- `idx_ordonnance_hospitalization_id` - Recherche par hospitalisation
- `idx_ordonnance_created_at` - Tri par date
- `idx_ordonnance_consultation_created_at` - Composite

#### HospitalizationFollowUp (6 index)
- `idx_followup_created_by_staff_id` - Sécurité créateur-only
- `idx_followup_hospitalization_id` - Recherche par hospitalisation
- `idx_followup_staff_id` - Recherche par staff
- `idx_followup_date_time` - Tri par date
- `idx_followup_type` - Filtrage par type
- `idx_followup_hospitalization_date_time` - Composite

#### ActeChirurgical (8 index)
- `idx_acte_created_by_staff_id` - Sécurité créateur-only
- `idx_acte_user_id` - Isolation tenant
- `idx_acte_patient_id` - Recherche par patient
- `idx_acte_consultation_id` - Recherche par consultation
- `idx_acte_chirurgien_id` - Recherche par chirurgien
- `idx_acte_date_operation` - Tri par date opération
- `idx_acte_valide` - Filtrage par validation
- `idx_acte_user_date_operation` - Composite

#### Examen (6 index)
- `idx_examen_user_id` - Isolation tenant
- `idx_examen_consultation_id` - Recherche par consultation
- `idx_examen_patient_id` - Recherche par patient
- `idx_examen_type` - Filtrage par type
- `idx_examen_status` - Filtrage par statut
- `idx_examen_created_at` - Tri par date

#### Patient (5 index)
- `idx_patient_user_id` - Isolation tenant
- `idx_patient_first_name` - Recherche par prénom
- `idx_patient_date_of_birth` - Recherche par date de naissance
- `idx_patient_created_at` - Tri par date
- `idx_patient_user_name_search` - Composite (recherche textuelle)

#### Hospitalization (5 index)
- `idx_hospitalization_user_id` - Isolation tenant
- `idx_hospitalization_patient_id` - Recherche par patient
- `idx_hospitalization_department_id` - Recherche par département
- `idx_hospitalization_status` - Filtrage par statut
- `idx_hospitalization_admission_date` - Tri par date admission

#### Facturation (5 index)
- `idx_facture_user_id` - Isolation tenant
- `idx_facture_patient_id` - Recherche par patient
- `idx_facture_statut` - Filtrage par statut
- `idx_facture_date_facture` - Tri par date
- `idx_facture_user_date_facture` - Composite (remplace l'ancien)

#### Pharmacie (5 index)
- `idx_medicament_user_id` - Isolation tenant
- `idx_stock_user_id` - Isolation tenant
- `idx_stock_medicament_id` - Recherche par médicament
- `idx_dispensation_user_id` - Isolation tenant
- `idx_dispensation_patient_id` - Recherche par patient

**Total** : **50+ index** créés

---

## 🔄 ROLLBACK

Si vous devez annuler la migration :

```bash
npm run typeorm -- migration:revert
```

**Actions du rollback** :
1. ✅ Supprime les colonnes `createdByStaffId`
2. ✅ Supprime tous les nouveaux index
3. ✅ Recrée les anciens index (pour compatibilité)

---

## ✅ VÉRIFICATIONS POST-MIGRATION

### 1. Vérifier les Colonnes

```sql
SELECT 
  table_name, 
  column_name,
  data_type,
  is_nullable
FROM information_schema.columns 
WHERE column_name = 'createdByStaffId'
ORDER BY table_name;
```

### 2. Vérifier les Index

```sql
SELECT 
  COUNT(*) as total_indexes
FROM pg_indexes 
WHERE schemaname = 'public' 
AND indexname LIKE 'idx_%';
```

**Résultat attendu** : `total_indexes >= 50`

### 3. Vérifier les Données Migrées

```sql
-- Vérifier que les consultations existantes ont createdByStaffId
SELECT 
  COUNT(*) as total,
  COUNT("createdByStaffId") as avec_created_by,
  COUNT(*) - COUNT("createdByStaffId") as sans_created_by
FROM consultation;
```

**Résultat attendu** : `sans_created_by = 0` (toutes les consultations ont `createdByStaffId`)

---

## 🚨 NOTES IMPORTANTES

### Idempotence

La migration est **idempotente** :
- ✅ Vérifie si les colonnes existent avant de les créer
- ✅ Vérifie si les index existent avant de les créer
- ✅ Peut être exécutée plusieurs fois sans erreur

### Performance

- ⏱️ **Temps d'exécution estimé** : 2-5 minutes (selon la taille de la base)
- 📊 **Impact** : Aucun downtime (ajout de colonnes nullable)
- 🔄 **Rollback** : Possible et sûr

### Compatibilité

- ✅ Compatible avec les données existantes
- ✅ Les enregistrements existants sont mis à jour automatiquement
- ✅ Aucune perte de données

---

## 📝 FICHIERS SUPPRIMÉS

Les migrations suivantes ont été **fusionnées** et **supprimées** :
- ❌ `1732560000000-AddCreatedByStaffId.ts` (fusionnée)
- ❌ `1732560000001-AddPerformanceIndexes.ts` (fusionnée)

**Ne pas les exécuter séparément** - Tout est dans `1764060864131-InitMigration.ts`

---

## ✅ CHECKLIST

- [x] Migration fusionnée créée
- [x] Anciennes migrations supprimées
- [x] Vérifications idempotentes ajoutées
- [x] Mise à jour des données existantes
- [x] 50+ index créés
- [x] Rollback complet implémenté

---

## 🎯 RÉSULTAT

**Une seule migration à exécuter** : `1764060864131-InitMigration.ts`

Cette migration :
- ✅ Ajoute `createdByStaffId` aux 4 entités
- ✅ Met à jour les données existantes
- ✅ Crée 50+ index de performance
- ✅ Est idempotente et sûre

**Prêt pour la production** 🚀

---

*Guide généré automatiquement - Migration fusionnée prête à être exécutée*

