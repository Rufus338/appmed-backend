# Script PowerShell pour préparer l'exécution de la migration fusionnée
# Ce script renomme les migrations individuelles pour éviter les conflits

Write-Host "🚀 Préparation de la migration fusionnée..." -ForegroundColor Cyan
Write-Host ""

$migrationsDir = "src\migrations"
$migrationsToBackup = @(
    "1763700000000-AddTokenRotatedAt.ts",
    "1763700000001-AddConsultationIndexes.ts",
    "1763700000002-UpdateEmailConstraint.ts",
    "1763700000003-AddNumeroOrdreGlobalUnique.ts",
    "1763892445140-InitMigration.ts"
)

$backupCount = 0
$skippedCount = 0

foreach ($migration in $migrationsToBackup) {
    $fullPath = Join-Path $migrationsDir $migration
    $backupPath = "$fullPath.backup"
    
    if (Test-Path $fullPath) {
        if (Test-Path $backupPath) {
            Write-Host "⚠️  $migration déjà renommé - ignoré" -ForegroundColor Yellow
            $skippedCount++
        } else {
            Rename-Item -Path $fullPath -NewName "$migration.backup"
            Write-Host "✅ $migration → $migration.backup" -ForegroundColor Green
            $backupCount++
        }
    } else {
        Write-Host "ℹ️  $migration introuvable - ignoré" -ForegroundColor Gray
        $skippedCount++
    }
}

Write-Host ""
Write-Host "📊 Résumé:" -ForegroundColor Cyan
Write-Host "  ✅ Migrations renommées: $backupCount" -ForegroundColor Green
Write-Host "  ⏭️  Migrations ignorées: $skippedCount" -ForegroundColor Yellow
Write-Host ""

if ($backupCount -gt 0) {
    Write-Host "✅ Préparation terminée!" -ForegroundColor Green
    Write-Host ""
    Write-Host "📝 Prochaine étape:" -ForegroundColor Cyan
    Write-Host "  Exécutez: npm run migration:run" -ForegroundColor White
} else {
    Write-Host "ℹ️  Toutes les migrations sont déjà renommées ou introuvables" -ForegroundColor Yellow
}

Write-Host ""

