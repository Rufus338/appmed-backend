# ✅ Script PowerShell de validation des améliorations performance & architecture
# Usage: .\scripts\validate-improvements.ps1

$ErrorActionPreference = "Stop"

Write-Host "🔍 Validation des améliorations performance & architecture..." -ForegroundColor Cyan
Write-Host ""

$passed = 0
$failed = 0

function Check {
    param([string]$name, [scriptblock]$action)
    
    try {
        & $action | Out-Null
        Write-Host "✅ $name" -ForegroundColor Green
        $script:passed++
    } catch {
        Write-Host "❌ $name" -ForegroundColor Red
        Write-Host "   Erreur: $_" -ForegroundColor Red
        $script:failed++
    }
}

# 1. Lint
Write-Host "1. Vérification ESLint..."
Check "ESLint" { npm run lint }

# 2. Type check
Write-Host "2. Vérification TypeScript..."
Check "TypeScript" { npm run typecheck }

# 3. Tests unitaires
Write-Host "3. Exécution des tests unitaires..."
Check "Tests unitaires" { npm run test -- --passWithNoTests }

# 4. Tests de performance
Write-Host "4. Exécution des tests de performance..."
Check "Tests de performance" { npm run test -- test/performance/ }

# 5. Vérification des migrations
Write-Host "5. Vérification des migrations..."
if (Test-Path "src/migrations/1763629000000-AddPerformanceIndexes.ts") {
    Write-Host "✅ Migration des index existe" -ForegroundColor Green
    $passed++
} else {
    Write-Host "❌ Migration des index manquante" -ForegroundColor Red
    $failed++
}

# 6. Vérification des patches
Write-Host "6. Vérification des patches..."
$patches = Get-ChildItem -Path "patches" -Filter "*.patch" -ErrorAction SilentlyContinue
if ($patches.Count -ge 7) {
    Write-Host "✅ Patches présents ($($patches.Count))" -ForegroundColor Green
    $passed++
} else {
    Write-Host "⚠️  Seulement $($patches.Count) patches trouvés (attendu: 7)" -ForegroundColor Yellow
}

# 7. Vérification des modules
Write-Host "7. Vérification des modules créés..."
if (Test-Path "src/common/pagination/pagination.module.ts") {
    Write-Host "✅ Module PaginationModule" -ForegroundColor Green
    $passed++
} else {
    Write-Host "❌ PaginationModule manquant" -ForegroundColor Red
    $failed++
}

if (Test-Path "src/common/exceptions/exceptions.module.ts") {
    Write-Host "✅ Module ExceptionsModule" -ForegroundColor Green
    $passed++
} else {
    Write-Host "❌ ExceptionsModule manquant" -ForegroundColor Red
    $failed++
}

# Résumé
Write-Host ""
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "📊 Résumé" -ForegroundColor Cyan
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Cyan
Write-Host "✅ Réussis: $passed" -ForegroundColor Green
Write-Host "❌ Échoués: $failed" -ForegroundColor Red

if ($failed -eq 0) {
    Write-Host ""
    Write-Host "🎉 Toutes les validations ont réussi !" -ForegroundColor Green
    exit 0
} else {
    Write-Host ""
    Write-Host "⚠️  Certaines validations ont échoué. Veuillez corriger les erreurs." -ForegroundColor Yellow
    exit 1
}

