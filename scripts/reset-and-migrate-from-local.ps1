# Script pour réinitialiser Neon et migrer depuis PostgreSQL local avec UTF-8
# Usage: .\scripts\reset-and-migrate-from-local.ps1

param(
    [Parameter(Mandatory=$false)]
    [string]$NeonUrl = $env:DATABASE_URL,
    
    [Parameter(Mandatory=$false)]
    [string]$LocalHost = "localhost",
    
    [Parameter(Mandatory=$false)]
    [string]$LocalPort = "5432",
    
    [Parameter(Mandatory=$false)]
    [string]$LocalUser = "postgres",
    
    [Parameter(Mandatory=$false)]
    [string]$LocalDatabase = "appmed_db"
)

Write-Host "========================================" -ForegroundColor Red
Write-Host "REINITIALISATION NEON + MIGRATION LOCAL" -ForegroundColor Red
Write-Host "========================================" -ForegroundColor Red
Write-Host ""
Write-Host "⚠️ ATTENTION: Cette opération va:" -ForegroundColor Red
Write-Host "   1. SUPPRIMER toutes les données Neon" -ForegroundColor Red
Write-Host "   2. Réexécuter les migrations" -ForegroundColor Yellow
Write-Host "   3. Migrer vos données PostgreSQL locales vers Neon" -ForegroundColor Yellow
Write-Host ""

if (-not $NeonUrl) {
    Write-Host "❌ Erreur: DATABASE_URL non trouvée" -ForegroundColor Red
    Write-Host "   Définissez DATABASE_URL dans votre .env" -ForegroundColor Yellow
    exit 1
}

$confirm = Read-Host "Tapez 'OUI' pour confirmer"
if ($confirm -ne "OUI") {
    Write-Host "   Opération annulée" -ForegroundColor Yellow
    exit 0
}

# Vérifier que psql et pg_dump sont disponibles
$psqlPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
$pgDumpPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "pg_dump.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName

if (-not $psqlPath) {
    Write-Host "❌ Erreur: psql n'est pas trouvé" -ForegroundColor Red
    Write-Host "   Installez PostgreSQL ou ajoutez-le au PATH" -ForegroundColor Yellow
    exit 1
}

if (-not $pgDumpPath) {
    Write-Host "❌ Erreur: pg_dump n'est pas trouvé" -ForegroundColor Red
    Write-Host "   Installez PostgreSQL ou ajoutez-le au PATH" -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "✅ PostgreSQL trouvé" -ForegroundColor Green
Write-Host ""

# ========================================
# ÉTAPE 1: Supprimer toutes les tables Neon
# ========================================
Write-Host "🗑️ Étape 1: Suppression de toutes les tables Neon..." -ForegroundColor Yellow

$dropScript = @"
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
"@

try {
    $dropScript | & $psqlPath $NeonUrl
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors de la suppression"
    }
    
    Write-Host "✅ Toutes les tables supprimées" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la suppression: $_" -ForegroundColor Red
    exit 1
}

# ========================================
# ÉTAPE 2: Exécuter les migrations
# ========================================
Write-Host "🔄 Étape 2: Exécution des migrations..." -ForegroundColor Cyan
Write-Host "   (Cela peut prendre quelques minutes)" -ForegroundColor Gray
Write-Host ""

try {
    npm run migration:run
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors des migrations"
    }
    
    Write-Host ""
    Write-Host "✅ Migrations exécutées avec succès!" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors des migrations: $_" -ForegroundColor Red
    exit 1
}

# ========================================
# ÉTAPE 3: Exporter depuis PostgreSQL local avec UTF-8
# ========================================
Write-Host "📦 Étape 3: Exportation depuis PostgreSQL local..." -ForegroundColor Yellow
Write-Host "   Host: $LocalHost" -ForegroundColor Gray
Write-Host "   Port: $LocalPort" -ForegroundColor Gray
Write-Host "   Database: $LocalDatabase" -ForegroundColor Gray
Write-Host ""

$securePassword = Read-Host "Entrez le mot de passe PostgreSQL local" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))

$backupFile = "backup_local_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"

try {
    Write-Host "   Exportation en cours (avec encodage UTF-8)..." -ForegroundColor Gray
    
    # Exporter avec encodage UTF-8 explicite
    $env:PGCLIENTENCODING = "UTF8"
    & $pgDumpPath -h $LocalHost -p $LocalPort -U $LocalUser -d $LocalDatabase -F p --encoding=UTF8 --no-owner --no-privileges | Out-File -FilePath $backupFile -Encoding utf8
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors de l'exportation"
    }
    
    $fileSize = (Get-Item $backupFile).Length / 1MB
    Write-Host "✅ Exportation réussie: $backupFile ($([math]::Round($fileSize, 2)) MB)" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de l'exportation: $_" -ForegroundColor Red
    $env:PGPASSWORD = $null
    $env:PGCLIENTENCODING = $null
    exit 1
} finally {
    $env:PGPASSWORD = $null
    $env:PGCLIENTENCODING = $null
}

# ========================================
# ÉTAPE 4: Importer dans Neon avec UTF-8
# ========================================
Write-Host "🚀 Étape 4: Importation vers Neon (avec UTF-8)..." -ForegroundColor Yellow
Write-Host "   (Cela peut prendre quelques minutes)" -ForegroundColor Gray
Write-Host ""

try {
    # Configurer l'encodage UTF-8 pour l'importation
    $env:PGCLIENTENCODING = "UTF8"
    
    # Créer un fichier temporaire avec l'encodage UTF-8 au début
    $tempImportFile = "temp_import_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"
    $importHeader = "SET client_encoding = 'UTF8';`nSET standard_conforming_strings = on;`n"
    $importHeader + (Get-Content $backupFile -Raw) | Out-File -FilePath $tempImportFile -Encoding utf8
    
    # Importer avec encodage UTF-8
    Get-Content $tempImportFile | & $psqlPath $NeonUrl
    
    # Nettoyer le fichier temporaire
    Remove-Item $tempImportFile -ErrorAction SilentlyContinue
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors de l'importation"
    }
    
    Write-Host ""
    Write-Host "✅ Importation terminée avec succès!" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de l'importation: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Vous pouvez réessayer manuellement avec:" -ForegroundColor Yellow
    Write-Host ('   Get-Content ' + $backupFile + ' | & ' + $psqlPath + ' ' + $NeonUrl) -ForegroundColor Cyan
    $env:PGCLIENTENCODING = $null
    exit 1
} finally {
    $env:PGCLIENTENCODING = $null
}

# ========================================
# ÉTAPE 5: Vérification de l'encodage
# ========================================
Write-Host "🔍 Étape 5: Vérification de l'encodage..." -ForegroundColor Cyan

$checkScript = @"
SHOW server_encoding;
SHOW client_encoding;
SELECT COUNT(*) as nombre_tables FROM pg_tables WHERE schemaname = 'public';
SELECT COUNT(*) as nombre_consultations FROM consultation;
SELECT COUNT(*) as nombre_departments FROM department;
"@

$checkScript | & $psqlPath $NeonUrl

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "✅ Migration complète terminée!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Résumé:" -ForegroundColor Cyan
Write-Host "✅ Base Neon réinitialisée" -ForegroundColor Green
Write-Host "✅ Migrations exécutées" -ForegroundColor Green
Write-Host "✅ Données migrées depuis PostgreSQL local" -ForegroundColor Green
Write-Host "✅ Encodage UTF-8 configuré" -ForegroundColor Green
Write-Host ""
Write-Host "Prochaines étapes:" -ForegroundColor Cyan
Write-Host "1. Vérifiez que l'encodage est UTF8 dans les résultats ci-dessus" -ForegroundColor White
Write-Host "2. Testez l'insertion avec des caractères accentués (é, è, à, etc.)" -ForegroundColor White
Write-Host "3. Vérifiez quelques enregistrements dans Neon SQL Editor" -ForegroundColor White
Write-Host ""
Write-Host "Fichier de sauvegarde conservé: $backupFile" -ForegroundColor Gray
Write-Host ""

