# Script pour restaurer les données depuis backup_neon.sql
# Nécessite que PostgreSQL soit démarré et que la base appmed_db existe

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Restauration de la base de données" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Vérifier si PostgreSQL est démarré
$postgresServices = Get-Service | Where-Object { $_.Name -like "*postgres*" -or $_.DisplayName -like "*PostgreSQL*" }
$runningService = $postgresServices | Where-Object { $_.Status -eq 'Running' } | Select-Object -First 1

if (-not $runningService) {
    Write-Host "❌ Aucun service PostgreSQL n'est démarré!" -ForegroundColor Red
    Write-Host "   Veuillez démarrer PostgreSQL d'abord" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ PostgreSQL est démarré: $($runningService.DisplayName)" -ForegroundColor Green
Write-Host ""

# Charger les variables d'environnement depuis .env
$envFile = Join-Path $PSScriptRoot ".env"
if (Test-Path $envFile) {
    Write-Host "📄 Chargement des variables depuis .env..." -ForegroundColor Yellow
    Get-Content $envFile | ForEach-Object {
        if ($_ -match '^\s*([^#][^=]*)\s*=\s*(.*)\s*$') {
            $key = $matches[1].Trim()
            $value = $matches[2].Trim()
            [Environment]::SetEnvironmentVariable($key, $value, "Process")
        }
    }
} else {
    Write-Host "⚠️  Fichier .env non trouvé, utilisation des valeurs par défaut" -ForegroundColor Yellow
}

# Récupérer les informations de connexion
$dbHost = if ($env:DATABASE_HOST) { $env:DATABASE_HOST } else { "localhost" }
$dbPort = if ($env:DATABASE_PORT) { $env:DATABASE_PORT } else { "5432" }
$dbUsername = if ($env:DATABASE_USERNAME) { $env:DATABASE_USERNAME } else { "postgres" }
$dbPassword = if ($env:DATABASE_PASSWORD) { $env:DATABASE_PASSWORD } else { "" }
$dbName = if ($env:DATABASE_NAME) { $env:DATABASE_NAME } else { "appmed_db" }

Write-Host "Configuration de connexion:" -ForegroundColor Cyan
Write-Host "  Host: $dbHost" -ForegroundColor White
Write-Host "  Port: $dbPort" -ForegroundColor White
Write-Host "  Username: $dbUsername" -ForegroundColor White
Write-Host "  Database: $dbName" -ForegroundColor White
Write-Host ""

# Vérifier si le fichier de sauvegarde existe
$backupFile = Join-Path $PSScriptRoot "backup_neon.sql"
if (-not (Test-Path $backupFile)) {
    Write-Host "❌ Fichier de sauvegarde non trouvé: $backupFile" -ForegroundColor Red
    Write-Host "   Veuillez vous assurer que le fichier backup_neon.sql existe dans le dossier du projet" -ForegroundColor Yellow
    exit 1
}

$backupSize = (Get-Item $backupFile).Length / 1MB
Write-Host "✅ Fichier de sauvegarde trouvé: $backupFile" -ForegroundColor Green
Write-Host "   Taille: $([math]::Round($backupSize, 2)) MB" -ForegroundColor White
Write-Host ""

# Vérifier si psql est disponible
$psqlPath = $null
$possiblePaths = @(
    "C:\Program Files\PostgreSQL\18\bin\psql.exe",
    "C:\Program Files\PostgreSQL\17\bin\psql.exe",
    "C:\Program Files\PostgreSQL\16\bin\psql.exe",
    "C:\Program Files\PostgreSQL\15\bin\psql.exe",
    "C:\Program Files\PostgreSQL\14\bin\psql.exe",
    "C:\Program Files (x86)\PostgreSQL\18\bin\psql.exe",
    "C:\Program Files (x86)\PostgreSQL\17\bin\psql.exe",
    "C:\Program Files (x86)\PostgreSQL\16\bin\psql.exe"
)

foreach ($path in $possiblePaths) {
    if (Test-Path $path) {
        $psqlPath = $path
        break
    }
}

# Si psql n'est pas trouvé, essayer de le trouver dans le PATH
if (-not $psqlPath) {
    $psqlInPath = Get-Command psql -ErrorAction SilentlyContinue
    if ($psqlInPath) {
        $psqlPath = $psqlInPath.Source
    }
}

if (-not $psqlPath) {
    Write-Host "❌ psql non trouvé!" -ForegroundColor Red
    Write-Host "   Veuillez installer PostgreSQL ou ajouter psql au PATH" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ psql trouvé: $psqlPath" -ForegroundColor Green
Write-Host ""

# Vérifier si la base de données existe
Write-Host "Vérification de l'existence de la base de données..." -ForegroundColor Yellow
$env:PGPASSWORD = $dbPassword
$checkDbQuery = "SELECT 1 FROM pg_database WHERE datname = '$dbName';"
$checkResult = & $psqlPath -h $dbHost -p $dbPort -U $dbUsername -d postgres -t -c $checkDbQuery 2>&1

if ($LASTEXITCODE -ne 0 -or $checkResult.Trim() -ne "1") {
    Write-Host "❌ La base de données '$dbName' n'existe pas!" -ForegroundColor Red
    Write-Host "   Veuillez d'abord créer la base de données avec: .\create-database.ps1" -ForegroundColor Yellow
    $env:PGPASSWORD = $null
    exit 1
}

Write-Host "✅ La base de données '$dbName' existe" -ForegroundColor Green
Write-Host ""

# Demander confirmation avant de restaurer
Write-Host "⚠️  ATTENTION: Cette opération va écraser toutes les données existantes dans '$dbName'!" -ForegroundColor Yellow
Write-Host ""
$confirmation = Read-Host "Voulez-vous continuer? (O/N)"

if ($confirmation -ne "O" -and $confirmation -ne "o" -and $confirmation -ne "Y" -and $confirmation -ne "y") {
    Write-Host "❌ Restauration annulée" -ForegroundColor Red
    $env:PGPASSWORD = $null
    exit 0
}

Write-Host ""
Write-Host "Début de la restauration..." -ForegroundColor Yellow
Write-Host "   Cela peut prendre plusieurs minutes selon la taille de la sauvegarde..." -ForegroundColor White
Write-Host ""

# Restaurer la sauvegarde
$restoreStart = Get-Date
$restoreResult = & $psqlPath -h $dbHost -p $dbPort -U $dbUsername -d $dbName -f $backupFile 2>&1
$restoreEnd = Get-Date
$restoreDuration = ($restoreEnd - $restoreStart).TotalSeconds

if ($LASTEXITCODE -eq 0) {
    Write-Host ""
    Write-Host "✅ Restauration terminée avec succès!" -ForegroundColor Green
    Write-Host "   Durée: $([math]::Round($restoreDuration, 2)) secondes" -ForegroundColor White
    Write-Host ""
    
    # Vérifier les tables créées
    Write-Host "Vérification des tables restaurées..." -ForegroundColor Yellow
    $tableQuery = "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';"
    $tableCount = & $psqlPath -h $dbHost -p $dbPort -U $dbUsername -d $dbName -t -c $tableQuery 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        $count = $tableCount.Trim()
        Write-Host "✅ Nombre de tables restaurées: $count" -ForegroundColor Green
    }
} else {
    Write-Host ""
    Write-Host "❌ Erreur lors de la restauration:" -ForegroundColor Red
    Write-Host $restoreResult -ForegroundColor Red
    $env:PGPASSWORD = $null
    exit 1
}

$env:PGPASSWORD = $null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Restauration terminée" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Vous pouvez maintenant démarrer le backend:" -ForegroundColor Green
Write-Host "  npm run start:dev" -ForegroundColor White
Write-Host ""




