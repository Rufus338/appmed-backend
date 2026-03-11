# Script pour réinitialiser complètement la base Neon
# Usage: .\scripts\reset-neon-database.ps1

param(
    [Parameter(Mandatory=$false)]
    [string]$NeonUrl = $env:DATABASE_URL
)

Write-Host "========================================" -ForegroundColor Red
Write-Host "REINITIALISATION COMPLETE DE NEON" -ForegroundColor Red
Write-Host "========================================" -ForegroundColor Red
Write-Host ""
Write-Host "⚠️ ATTENTION: Cette opération va SUPPRIMER TOUTES LES DONNÉES!" -ForegroundColor Red
Write-Host "⚠️ Toutes les tables seront supprimées et recréées" -ForegroundColor Red
Write-Host ""

if (-not $NeonUrl) {
    Write-Host "❌ Erreur: DATABASE_URL non trouvée" -ForegroundColor Red
    Write-Host "   Définissez DATABASE_URL dans votre .env" -ForegroundColor Yellow
    exit 1
}

$confirm = Read-Host "Tapez 'OUI' pour confirmer la suppression de TOUTES les données"
if ($confirm -ne "OUI") {
    Write-Host "   Opération annulée" -ForegroundColor Yellow
    exit 0
}

# Vérifier que psql est disponible
$psqlPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName

if (-not $psqlPath) {
    Write-Host "❌ Erreur: psql n'est pas trouvé" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "✅ PostgreSQL trouvé" -ForegroundColor Green
Write-Host ""

# Script SQL pour supprimer toutes les tables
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

-- Vérifier qu'il ne reste plus de tables
SELECT COUNT(*) as tables_restantes FROM pg_tables WHERE schemaname = 'public';
"@

Write-Host "🗑️ Étape 1: Suppression de toutes les tables..." -ForegroundColor Yellow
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

Write-Host "🔍 Étape 3: Vérification de l'encodage..." -ForegroundColor Cyan

$checkScript = @"
SHOW server_encoding;
SHOW client_encoding;
SELECT COUNT(*) as nombre_tables FROM pg_tables WHERE schemaname = 'public';
"@

$checkScript | & $psqlPath $NeonUrl

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "✅ Base de données réinitialisée!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Prochaines étapes:" -ForegroundColor Cyan
Write-Host "1. Vérifiez que l'encodage est UTF8" -ForegroundColor White
Write-Host "2. Testez l'insertion avec des caractères accentués" -ForegroundColor White
Write-Host "3. Réinsérez vos données de test si nécessaire" -ForegroundColor White
Write-Host ""







