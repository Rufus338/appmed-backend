# Script pour exécuter la migration de l'entité Examen
Write-Host "🚀 Démarrage de la migration de l'entité Examen..." -ForegroundColor Green

# Vérifier si le backend est en cours d'exécution
Write-Host "📋 Vérification du statut du backend..." -ForegroundColor Yellow
$backendProcess = Get-Process -Name "node" -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq "node" }

if ($backendProcess) {
    Write-Host "⚠️  Le backend semble être en cours d'exécution. Arrêt recommandé pour la migration." -ForegroundColor Yellow
    $response = Read-Host "Voulez-vous continuer quand même ? (y/N)"
    if ($response -ne "y" -and $response -ne "Y") {
        Write-Host "❌ Migration annulée." -ForegroundColor Red
        exit 1
    }
}

# Aller dans le répertoire backend
Set-Location "appmed-backend"

# Installer les dépendances si nécessaire
Write-Host "📦 Vérification des dépendances..." -ForegroundColor Yellow
if (-not (Test-Path "node_modules")) {
    Write-Host "📦 Installation des dépendances..." -ForegroundColor Yellow
    npm install
}

# Générer la migration
Write-Host "🔧 Génération de la migration..." -ForegroundColor Yellow
npm run migration:generate -- src/migrations/ImproveExamenEntity

# Exécuter la migration
Write-Host "🚀 Exécution de la migration..." -ForegroundColor Green
npm run migration:run

# Vérifier le statut
Write-Host "✅ Migration terminée !" -ForegroundColor Green
Write-Host "📋 Vérification du statut de la base de données..." -ForegroundColor Yellow
npm run migration:show

Write-Host "🎉 Migration de l'entité Examen terminée avec succès !" -ForegroundColor Green
Write-Host "💡 Vous pouvez maintenant redémarrer le backend." -ForegroundColor Cyan 