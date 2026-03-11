# Script PowerShell pour générer et exécuter les corrections d'encodage
# Usage: .\scripts\fix-all-encoding.ps1

param(
    [Parameter(Mandatory=$false)]
    [string]$NeonUrl = $env:DATABASE_URL
)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Correction Encodage - Toutes les Tables" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if (-not $NeonUrl) {
    Write-Host "❌ Erreur: DATABASE_URL non trouvée" -ForegroundColor Red
    Write-Host "   Définissez DATABASE_URL dans votre .env ou passez-la en paramètre" -ForegroundColor Yellow
    exit 1
}

# Vérifier que psql est disponible
$psqlPath = Get-Command psql -ErrorAction SilentlyContinue
if (-not $psqlPath) {
    $psqlPath = Get-ChildItem "C:\Program Files\PostgreSQL" -Recurse -Filter "psql.exe" -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
}

if (-not $psqlPath) {
    Write-Host "❌ Erreur: psql n'est pas trouvé" -ForegroundColor Red
    Write-Host "   Installez PostgreSQL ou ajoutez-le au PATH" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ PostgreSQL trouvé" -ForegroundColor Green
Write-Host ""

# Lire le script SQL
$sqlScript = Get-Content "scripts\fix-all-encoding.sql" -Raw

if (-not $sqlScript) {
    Write-Host "❌ Erreur: Script SQL non trouvé" -ForegroundColor Red
    exit 1
}

Write-Host "📋 Script SQL chargé" -ForegroundColor Green
Write-Host ""
Write-Host "⚠️ ATTENTION: Ce script va modifier toutes les données avec '??'" -ForegroundColor Yellow
Write-Host ""

$confirm = Read-Host "Voulez-vous continuer? (O/N)"
if ($confirm -ne "O" -and $confirm -ne "o") {
    Write-Host "   Opération annulée" -ForegroundColor Yellow
    exit 0
}

Write-Host ""
Write-Host "🔄 Exécution de la correction..." -ForegroundColor Cyan
Write-Host "   (Cela peut prendre quelques minutes selon la taille de la base)" -ForegroundColor Gray
Write-Host ""

try {
    # Exécuter le script SQL
    $sqlScript | & $psqlPath $NeonUrl
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors de l'exécution"
    }
    
    Write-Host ""
    Write-Host "✅ Correction terminée avec succès!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Vérifiez les résultats dans Neon SQL Editor avec:" -ForegroundColor Cyan
    Write-Host '   SELECT COUNT(*) FROM table_name WHERE column_name LIKE ''%??%'';' -ForegroundColor Gray
    Write-Host ""
    
} catch {
    Write-Host "❌ Erreur lors de la correction: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Vous pouvez exécuter le script manuellement dans Neon SQL Editor:" -ForegroundColor Yellow
    Write-Host "   scripts\fix-all-encoding.sql" -ForegroundColor Cyan
    exit 1
}

