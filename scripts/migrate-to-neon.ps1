# Script de migration PostgreSQL vers Neon
# Usage: .\scripts\migrate-to-neon.ps1

param(
    [Parameter(Mandatory=$false)]
    [string]$NeonUrl,
    
    [Parameter(Mandatory=$false)]
    [string]$LocalHost = "localhost",
    
    [Parameter(Mandatory=$false)]
    [string]$LocalPort = "5432",
    
    [Parameter(Mandatory=$false)]
    [string]$LocalUser = "postgres",
    
    [Parameter(Mandatory=$false)]
    [string]$LocalDatabase = "appmed_db",
    
    [Parameter(Mandatory=$false)]
    [string]$BackupFile = "backup_$(Get-Date -Format 'yyyyMMdd_HHmmss').sql"
)

# Charger les variables d'environnement depuis .env si disponible
if (Test-Path ".env") {
    Get-Content ".env" | ForEach-Object {
        if ($_ -match '^\s*([^#][^=]*)=(.*)$') {
            $name = $matches[1].Trim()
            $value = $matches[2].Trim()
            [Environment]::SetEnvironmentVariable($name, $value, "Process")
        }
    }
}

# Utiliser DATABASE_URL depuis l'environnement si NeonUrl n'est pas fourni
if (-not $NeonUrl) {
    $NeonUrl = $env:DATABASE_URL
}

# Vérifier que l'URL Neon est disponible
if (-not $NeonUrl) {
    Write-Host "❌ Erreur: URL Neon requise" -ForegroundColor Red
    Write-Host ""
    Write-Host "Utilisation:" -ForegroundColor Yellow
    Write-Host "   .\scripts\migrate-to-neon.ps1 -NeonUrl 'postgresql://user:pass@host/db?sslmode=require'" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Ou définissez DATABASE_URL dans votre fichier .env" -ForegroundColor Yellow
    exit 1
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Migration PostgreSQL vers Neon" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Vérifier que pg_dump et psql sont disponibles
$pgDumpPath = Get-Command pg_dump -ErrorAction SilentlyContinue
$psqlPath = Get-Command psql -ErrorAction SilentlyContinue

if (-not $pgDumpPath) {
    Write-Host "❌ Erreur: pg_dump n'est pas trouvé dans le PATH" -ForegroundColor Red
    Write-Host "   Assurez-vous que PostgreSQL est installé et ajouté au PATH" -ForegroundColor Yellow
    exit 1
}

if (-not $psqlPath) {
    Write-Host "❌ Erreur: psql n'est pas trouvé dans le PATH" -ForegroundColor Red
    Write-Host "   Assurez-vous que PostgreSQL est installé et ajouté au PATH" -ForegroundColor Yellow
    exit 1
}

Write-Host "✅ PostgreSQL trouvé" -ForegroundColor Green
Write-Host ""

# Étape 1: Exporter depuis PostgreSQL local
Write-Host "📦 Étape 1: Exportation depuis PostgreSQL local..." -ForegroundColor Yellow
Write-Host "   Host: $LocalHost" -ForegroundColor Gray
Write-Host "   Port: $LocalPort" -ForegroundColor Gray
Write-Host "   Database: $LocalDatabase" -ForegroundColor Gray
Write-Host ""

$securePassword = Read-Host "Entrez le mot de passe PostgreSQL local" -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword))

try {
    # Exporter le schéma et les données
    Write-Host "   Exportation en cours..." -ForegroundColor Gray
    & pg_dump -h $LocalHost -p $LocalPort -U $LocalUser -d $LocalDatabase -F p | Out-File -FilePath $BackupFile -Encoding utf8
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors de l'exportation"
    }
    
    $fileSize = (Get-Item $BackupFile).Length / 1MB
    Write-Host "✅ Exportation réussie: $BackupFile ($([math]::Round($fileSize, 2)) MB)" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de l'exportation: $_" -ForegroundColor Red
    exit 1
} finally {
    $env:PGPASSWORD = $null
}

# Étape 2: Importer dans Neon
Write-Host "🚀 Étape 2: Importation vers Neon..." -ForegroundColor Yellow
Write-Host ""

$confirm = Read-Host "Voulez-vous importer maintenant dans Neon? (O/N)"
if ($confirm -ne "O" -and $confirm -ne "o") {
    Write-Host "   Importation annulée. Vous pouvez importer manuellement avec:" -ForegroundColor Yellow
    Write-Host ('   Get-Content ' + $BackupFile + ' | psql ' + $NeonUrl) -ForegroundColor Cyan
    exit 0
}

Write-Host "   Importation en cours..." -ForegroundColor Gray
Write-Host "   (Cela peut prendre quelques minutes selon la taille de la base de données)" -ForegroundColor Gray
Write-Host ""

try {
    Get-Content $BackupFile | & psql $NeonUrl
    
    if ($LASTEXITCODE -ne 0) {
        throw "Erreur lors de l'importation"
    }
    
    Write-Host ""
    Write-Host "✅ Migration terminée avec succès!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Prochaines étapes:" -ForegroundColor Cyan
    Write-Host "   1. Vérifiez les données dans Neon" -ForegroundColor White
    Write-Host "   2. Mettez à jour votre fichier .env avec DATABASE_URL" -ForegroundColor White
    Write-Host "   3. Testez la connexion avec: npm run start:dev" -ForegroundColor White
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de l'importation: $_" -ForegroundColor Red
    Write-Host ""
    Write-Host "Vous pouvez réessayer manuellement avec:" -ForegroundColor Yellow
    Write-Host ('   Get-Content ' + $BackupFile + ' | psql ' + $NeonUrl) -ForegroundColor Cyan
    exit 1
}

