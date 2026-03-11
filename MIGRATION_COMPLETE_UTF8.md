# Migration complète PostgreSQL Local → Neon avec UTF-8

## 📋 Vue d'ensemble

Ce guide vous permet de **réinitialiser complètement Neon** et de **migrer vos données PostgreSQL locales** avec l'encodage UTF-8 correct dès le départ.

## ⚠️ ATTENTION

Cette opération va :
- ✅ **SUPPRIMER** toutes les données existantes dans Neon
- ✅ **Réexécuter** toutes les migrations TypeORM
- ✅ **Migrer** vos données PostgreSQL locales vers Neon
- ✅ **Configurer** l'encodage UTF-8 correctement

## 🚀 Méthode rapide (script automatique)

### Étape 1 : Exécuter le script

```powershell
.\scripts\reset-and-migrate-from-local.ps1
```

Le script va :
1. Demander confirmation
2. Supprimer toutes les tables Neon
3. Exécuter les migrations TypeORM
4. Exporter vos données PostgreSQL locales avec UTF-8
5. Importer dans Neon avec UTF-8
6. Vérifier l'encodage

### Paramètres optionnels

```powershell
.\scripts\reset-and-migrate-from-local.ps1 `
  -LocalHost "localhost" `
  -LocalPort "5432" `
  -LocalUser "postgres" `
  -LocalDatabase "appmed_db"
```

## 📝 Méthode manuelle

### Étape 1 : Supprimer toutes les tables Neon

Dans **Neon SQL Editor**, exécutez :

```sql
-- Désactiver les contraintes temporairement
SET session_replication_role = 'replica';

-- Supprimer toutes les tables
DO $$ 
DECLARE 
    r RECORD;
BEGIN
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') 
    LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
        RAISE NOTICE 'Table supprimée: %', r.tablename;
    END LOOP;
END $$;

-- Réactiver les contraintes
SET session_replication_role = 'origin';
```

### Étape 2 : Exécuter les migrations

```bash
npm run migration:run
```

### Étape 3 : Exporter depuis PostgreSQL local avec UTF-8

```powershell
# Trouver psql
$psqlPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" | Select-Object -First 1 -ExpandProperty FullName
$pgDumpPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "pg_dump.exe" | Select-Object -First 1 -ExpandProperty FullName

# Exporter avec UTF-8
$env:PGCLIENTENCODING = "UTF8"
$env:PGPASSWORD = "votre_mot_de_passe"
& $pgDumpPath -h localhost -p 5432 -U postgres -d appmed_db -F p --encoding=UTF8 --no-owner --no-privileges | Out-File -FilePath backup.sql -Encoding utf8
```

### Étape 4 : Importer dans Neon avec UTF-8

```powershell
# Ajouter SET client_encoding au début du fichier
$importScript = @"
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
"@

$importScript + "`n" + (Get-Content backup.sql -Raw) | & $psqlPath $env:DATABASE_URL
```

### Étape 5 : Vérifier l'encodage

Dans **Neon SQL Editor** :

```sql
SHOW server_encoding;
SHOW client_encoding;

-- Vérifier quelques enregistrements
SELECT * FROM consultation LIMIT 5;
SELECT * FROM department LIMIT 5;
```

## ✅ Vérifications après migration

### 1. Vérifier l'encodage

```sql
SHOW server_encoding;  -- Doit être UTF8
SHOW client_encoding;  -- Doit être UTF8
```

### 2. Tester l'insertion avec accents

```sql
-- Test dans consultation
INSERT INTO consultation ("motifEtPlaintes", "createdByStaffId") 
VALUES ('Test avec é, è, à, ç', 1);

-- Vérifier
SELECT "motifEtPlaintes" FROM consultation WHERE id = (SELECT MAX(id) FROM consultation);
```

### 3. Vérifier les données existantes

```sql
-- Chercher des caractères corrompus
SELECT * FROM consultation WHERE "motifEtPlaintes" LIKE '%?%';
SELECT * FROM department WHERE name LIKE '%?%';
```

Si vous voyez des `?`, cela signifie que les données étaient déjà corrompues dans PostgreSQL local.

## 🔧 Résolution des problèmes

### Erreur : "psql n'est pas trouvé"

Installez PostgreSQL ou ajoutez-le au PATH :

```powershell
# Ajouter au PATH (ajustez le chemin selon votre installation)
$env:Path += ";C:\Program Files\PostgreSQL\15\bin"
```

### Erreur : "role postgres does not exist" lors de l'import

C'est normal ! Neon utilise un utilisateur différent. Les données sont quand même importées.

### Données toujours corrompues après migration

Si vos données PostgreSQL locales contiennent déjà des `?` au lieu de `é`, elles étaient déjà corrompues. Vous devrez :

1. Vérifier l'encodage de votre base PostgreSQL locale :
   ```sql
   SHOW server_encoding;
   ```

2. Si ce n'est pas UTF8, corriger d'abord PostgreSQL local, puis réexporter.

## 📊 Comparaison avant/après

| Aspect | Avant | Après |
|--------|-------|-------|
| Encodage Neon | Incorrect | ✅ UTF-8 |
| Données corrompues | Oui (`??` au lieu de `é`) | ✅ Correctes |
| Structure | Migrations + données | ✅ Migrations propres + données migrées |
| Configuration | Manuelle | ✅ Automatique |

## 🎯 Avantages de cette méthode

1. ✅ **Base propre** : Aucune donnée corrompue
2. ✅ **UTF-8 garanti** : Encodage correct dès le départ
3. ✅ **Structure optimale** : Migrations exécutées proprement
4. ✅ **Automatisé** : Script PowerShell pour tout faire
5. ✅ **Sauvegarde** : Fichier de backup conservé

## 📝 Notes importantes

- ⚠️ **Toutes les données Neon seront supprimées**
- ✅ Vos données PostgreSQL locales restent intactes
- ✅ Un fichier de backup est créé avant l'import
- ✅ L'encodage UTF-8 est configuré automatiquement

## 🔗 Fichiers créés

- `scripts/reset-and-migrate-from-local.ps1` : Script automatique
- `backup_local_YYYYMMDD_HHMMSS.sql` : Sauvegarde de vos données locales







