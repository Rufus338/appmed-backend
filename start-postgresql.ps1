# Script pour démarrer PostgreSQL et vérifier la connexion
# Ce script nécessite des privilèges administrateur

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Démarrage de PostgreSQL" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Vérifier si le service existe
$serviceName = "postgresql-x64-17"
$service = Get-Service -Name $serviceName -ErrorAction SilentlyContinue

if (-not $service) {
    Write-Host "❌ Service PostgreSQL non trouvé: $serviceName" -ForegroundColor Red
    Write-Host ""
    Write-Host "Vérifiez que PostgreSQL est installé correctement." -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ Service PostgreSQL trouvé: $serviceName" -ForegroundColor Green
Write-Host "   Statut actuel: $($service.Status)" -ForegroundColor Yellow
Write-Host ""

# Vérifier si le service est déjà en cours d'exécution
if ($service.Status -eq 'Running') {
    Write-Host "✅ PostgreSQL est déjà en cours d'exécution!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Tentative de démarrage du service PostgreSQL..." -ForegroundColor Yellow
    Write-Host "   (Cela nécessite des privilèges administrateur)" -ForegroundColor Yellow
    Write-Host ""
    
    try {
        # Essayer de démarrer le service
        Start-Service -Name $serviceName -ErrorAction Stop
        Write-Host "✅ PostgreSQL démarré avec succès!" -ForegroundColor Green
        
        # Attendre quelques secondes pour que le service soit complètement démarré
        Start-Sleep -Seconds 3
    } catch {
        Write-Host "❌ Erreur lors du démarrage: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
        Write-Host "SOLUTIONS ALTERNATIVES:" -ForegroundColor Cyan
        Write-Host "1. Exécutez PowerShell en tant qu'administrateur et relancez ce script" -ForegroundColor Yellow
        Write-Host "2. Ou démarrez PostgreSQL manuellement via:" -ForegroundColor Yellow
        Write-Host "   - Services Windows (services.msc)" -ForegroundColor White
        Write-Host "   - pg_ctl start (dans le dossier bin de PostgreSQL)" -ForegroundColor White
        Write-Host ""
        exit 1
    }
}

# Vérifier le statut final
$service.Refresh()
if ($service.Status -eq 'Running') {
    Write-Host "✅ Statut final: $($service.Status)" -ForegroundColor Green
} else {
    Write-Host "❌ Le service n'est pas démarré. Statut: $($service.Status)" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Vérification de la connexion" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Vérifier si le port 5432 est accessible
$portTest = Test-NetConnection -ComputerName localhost -Port 5432 -InformationLevel Quiet -WarningAction SilentlyContinue

if ($portTest) {
    Write-Host "✅ Port 5432 accessible - PostgreSQL est prêt!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Port 5432 non accessible" -ForegroundColor Yellow
    Write-Host "   Le service peut avoir besoin de plus de temps pour démarrer." -ForegroundColor Yellow
    Write-Host "   Attendez quelques secondes et réessayez." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Prochaines étapes" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Vous pouvez maintenant démarrer le backend avec:" -ForegroundColor Green
Write-Host "  npm run start:dev" -ForegroundColor White
Write-Host ""





