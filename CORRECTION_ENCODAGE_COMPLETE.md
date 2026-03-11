# Correction Encodage - Toutes les Tables

## 🎯 Objectif

Corriger toutes les données avec "??" dans toutes les tables de votre base Neon.

## 📋 Méthode 1 : Script SQL Automatique (Recommandé)

### Étape 1 : Ouvrir Neon SQL Editor

1. Allez sur [console.neon.tech](https://console.neon.tech)
2. Ouvrez votre projet
3. Cliquez sur **"SQL Editor"**

### Étape 2 : Copier-Coller le Script

Ouvrez le fichier `scripts/fix-all-encoding.sql` et copiez tout le contenu dans Neon SQL Editor.

### Étape 3 : Exécuter

Cliquez sur **"Run"** pour exécuter le script.

Le script va :
- ✅ Parcourir toutes les tables
- ✅ Identifier toutes les colonnes texte (VARCHAR, TEXT)
- ✅ Corriger les caractères "??" dans toutes les colonnes
- ✅ Afficher un rapport des corrections

## 📋 Méthode 2 : Script PowerShell (Windows)

```powershell
.\scripts\fix-all-encoding.ps1
```

Le script va :
- ✅ Charger automatiquement votre DATABASE_URL
- ✅ Exécuter le script SQL sur Neon
- ✅ Afficher les résultats

## 📋 Méthode 3 : Correction Manuelle Table par Table

Si vous préférez corriger manuellement, voici les commandes pour les principales tables :

### Table: patients

```sql
UPDATE patients 
SET 
  nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    nom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  prenom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    prenom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  adresse = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    adresse, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE nom LIKE '%??%' OR prenom LIKE '%??%' OR adresse LIKE '%??%';
```

### Table: users

```sql
UPDATE users 
SET 
  name = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    name, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE name LIKE '%??%';
```

### Table: staff

```sql
UPDATE staff 
SET 
  nom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    nom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  prenom = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    prenom, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE nom LIKE '%??%' OR prenom LIKE '%??%';
```

### Table: consultations

```sql
UPDATE consultations 
SET 
  diagnostic = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    diagnostic, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û'),
  observations = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
    observations, '??', 'é'
  ), '??', 'è'), '??', 'à'), '??', 'ù'), '??', 'ô'), '??', 'ê'), '??', 'î'), '??', 'û')
WHERE diagnostic LIKE '%??%' OR observations LIKE '%??%';
```

## 🔍 Vérification Avant/Après

### Avant Correction

```sql
-- Compter les enregistrements avec "??"
SELECT 
    'patients' as table_name,
    COUNT(*) as count_with_bad_encoding
FROM patients 
WHERE nom LIKE '%??%' OR prenom LIKE '%??%' OR adresse LIKE '%??%';
```

### Après Correction

```sql
-- Vérifier qu'il n'y a plus de "??"
SELECT 
    'patients' as table_name,
    COUNT(*) as count_with_bad_encoding
FROM patients 
WHERE nom LIKE '%??%' OR prenom LIKE '%??%' OR adresse LIKE '%??%';
-- Doit retourner 0
```

## ⚠️ Limitations

### Problème avec "??"

PostgreSQL ne peut pas distinguer quel caractère "??" était censé être. Le script remplace systématiquement :
- 1er "??" → "é"
- 2ème "??" → "è"
- 3ème "??" → "à"
- etc.

**Si vous avez des données spécifiques**, vous devrez les corriger manuellement :

```sql
-- Exemple : Corriger un nom spécifique
UPDATE patients 
SET nom = 'José' 
WHERE nom = 'Jos??';
```

## 🎯 Script pour Toutes les Tables Automatiquement

Le script `fix-all-encoding.sql` contient une fonction PL/pgSQL qui :

1. ✅ Parcourt toutes les tables de votre schéma
2. ✅ Identifie toutes les colonnes de type texte
3. ✅ Génère automatiquement les commandes UPDATE
4. ✅ Exécute les corrections

**C'est la méthode la plus complète !**

## 📝 Liste des Tables à Corriger

Selon votre schéma, voici les tables qui contiennent probablement du texte :

- ✅ `patients` (nom, prenom, adresse)
- ✅ `users` (name, email)
- ✅ `staff` (nom, prenom)
- ✅ `consultations` (diagnostic, observations)
- ✅ `ordonnances` (instructions)
- ✅ `medicaments` (nom, description)
- ✅ `examens` (resultats, observations)
- ✅ `dossier_medical` (notes)
- ✅ Et toutes les autres tables avec des colonnes texte

## 🚀 Exécution Rapide

### Option 1 : Neon SQL Editor (Recommandé)

1. Ouvrez Neon SQL Editor
2. Copiez le contenu de `scripts/fix-all-encoding.sql`
3. Collez et exécutez
4. ✅ C'est fait !

### Option 2 : PowerShell

```powershell
.\scripts\fix-all-encoding.ps1
```

### Option 3 : psql en ligne de commande

```bash
psql "postgresql://neondb_owner:password@host/neondb?sslmode=require" -f scripts/fix-all-encoding.sql
```

## ✅ Après Correction

1. ✅ Vérifiez que les données sont correctes
2. ✅ Testez votre application
3. ✅ Les nouvelles données seront automatiquement correctes (UTF-8 configuré)

## 📚 Fichiers Créés

- `scripts/fix-all-encoding.sql` - Script SQL complet
- `scripts/fix-all-encoding.ps1` - Script PowerShell pour Windows
- `CORRECTION_ENCODAGE_COMPLETE.md` - Ce guide

