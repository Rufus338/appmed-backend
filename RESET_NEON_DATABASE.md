# Réinitialiser la Base de Données Neon

## 🎯 Objectif

Effacer complètement la base de données Neon et réexécuter toutes les migrations avec l'encodage UTF-8 correct.

## ⚠️ ATTENTION

**Cette opération va SUPPRIMER TOUTES LES DONNÉES !**

Assurez-vous d'avoir :
- ✅ Sauvegardé vos données importantes
- ✅ Compris que tout sera perdu
- ✅ L'encodage UTF-8 configuré dans votre code

## 📋 Étapes

### Étape 1 : Sauvegarder les Données Importantes (Optionnel)

Si vous avez des données que vous voulez garder :

```bash
# Exporter les données importantes
pg_dump -h ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech \
  -U neondb_owner \
  -d neondb \
  --data-only \
  --table=users \
  --table=staff \
  > backup_important_data.sql
```

### Étape 2 : Supprimer Toutes les Tables dans Neon

**Option A : Via Neon Dashboard (Recommandé)**

1. Allez sur [console.neon.tech](https://console.neon.tech)
2. Ouvrez votre projet
3. Allez dans **SQL Editor**
4. Exécutez ce script :

```sql
-- Supprimer toutes les tables (ATTENTION : supprime TOUT)
DO $$ 
DECLARE 
    r RECORD;
BEGIN
    -- Désactiver les contraintes de clés étrangères temporairement
    SET session_replication_role = 'replica';
    
    -- Supprimer toutes les tables
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') 
    LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
    END LOOP;
    
    -- Réactiver les contraintes
    SET session_replication_role = 'origin';
END $$;

-- Vérifier qu'il ne reste plus de tables
SELECT tablename FROM pg_tables WHERE schemaname = 'public';
-- Doit retourner 0 lignes
```

**Option B : Supprimer la Base et la Recréer**

1. Dans Neon Dashboard, allez dans **Settings**
2. Cliquez sur **Delete Database**
3. Créez une nouvelle base de données avec le même nom

### Étape 3 : Vérifier la Configuration UTF-8

Assurez-vous que votre `.env` contient :

```env
DATABASE_URL=postgresql://neondb_owner:npg_qgLzWJxsD25P@ep-bold-butterfly-ag4124bz-pooler.c-2.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require&client_encoding=UTF8
```

Et que `src/app.module.ts` et `src/data-source.ts` ont la configuration UTF-8.

### Étape 4 : Réexécuter les Migrations

```bash
# Exécuter toutes les migrations
npm run migration:run
```

Cela va :
- ✅ Créer toutes les tables avec le bon encodage UTF-8
- ✅ Appliquer toutes les migrations dans l'ordre
- ✅ Garantir que l'encodage est correct dès le départ

### Étape 5 : Vérifier l'Encodage

Dans Neon SQL Editor :

```sql
-- Vérifier l'encodage de la base
SHOW server_encoding;
-- Doit retourner : UTF8

-- Vérifier l'encodage de la connexion
SHOW client_encoding;
-- Doit retourner : UTF8

-- Tester l'insertion avec des accents
CREATE TABLE test_encoding (id SERIAL, texte TEXT);
INSERT INTO test_encoding (texte) VALUES ('José François');
SELECT * FROM test_encoding;
-- Doit afficher correctement : José François

DROP TABLE test_encoding;
```

## 🚀 Script Automatique

Créez un script PowerShell pour tout faire automatiquement :

```powershell
# scripts/reset-neon-database.ps1
param(
    [Parameter(Mandatory=$true)]
    [string]$NeonUrl
)

Write-Host "⚠️ ATTENTION: Cette opération va SUPPRIMER TOUTES LES DONNÉES!" -ForegroundColor Red
$confirm = Read-Host "Êtes-vous sûr? Tapez 'OUI' pour continuer"
if ($confirm -ne "OUI") {
    Write-Host "Opération annulée" -ForegroundColor Yellow
    exit 0
}

$psqlPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName

if (-not $psqlPath) {
    Write-Host "❌ psql non trouvé" -ForegroundColor Red
    exit 1
}

# Supprimer toutes les tables
$dropScript = @"
DO $$ 
DECLARE 
    r RECORD;
BEGIN
    SET session_replication_role = 'replica';
    FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') 
    LOOP
        EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
    END LOOP;
    SET session_replication_role = 'origin';
END $$;
"@

Write-Host "🗑️ Suppression de toutes les tables..." -ForegroundColor Yellow
$dropScript | & $psqlPath $NeonUrl

Write-Host "✅ Tables supprimées" -ForegroundColor Green
Write-Host "🔄 Exécution des migrations..." -ForegroundColor Cyan

# Exécuter les migrations
npm run migration:run

Write-Host "✅ Base de données réinitialisée avec succès!" -ForegroundColor Green
```

## 📝 Avantages de cette Méthode

### ✅ Avantages

1. **Propreté totale** : Base de données complètement propre
2. **Encodage garanti** : UTF-8 dès le départ
3. **Pas de données corrompues** : Aucun "?" ou "??"
4. **Structure optimale** : Tables créées avec les bonnes configurations

### ⚠️ Inconvénients

1. **Perte de données** : Toutes les données existantes seront perdues
2. **Réinsertion nécessaire** : Vous devrez réinsérer vos données de test
3. **Temps** : Prend du temps pour réexécuter toutes les migrations

## 🔄 Alternative : Migration de Correction

Si vous voulez garder vos données, créez plutôt une migration de correction :

```bash
npm run migration:generate -- src/migrations/FixEncodingIssues
```

Puis dans le fichier généré, ajoutez le code pour corriger l'encodage.

## ✅ Après Réinitialisation

1. ✅ Vérifiez que toutes les tables sont créées
2. ✅ Testez l'insertion avec des caractères accentués
3. ✅ Les nouvelles données seront automatiquement correctes

## 🎯 Recommandation

**Si vous êtes en développement** : Réinitialiser est la meilleure option
**Si vous êtes en production** : Utilisez les scripts de correction au lieu de tout supprimer







