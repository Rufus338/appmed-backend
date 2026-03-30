# Script PowerShell pour créer un utilisateur de test admin
# Usage: .\scripts\create-test-admin.ps1

Write-Host "🔍 Vérification de l'existence de l'utilisateur..." -ForegroundColor Yellow

# Charger les variables d'environnement
$env:PGPASSWORD = (Get-Content .env | Select-String -Pattern "DATABASE_PASSWORD=" | ForEach-Object { ($_.Line -split '=')[1] })
$dbHost = (Get-Content .env | Select-String -Pattern "DATABASE_HOST=" | ForEach-Object { ($_.Line -split '=')[1] })
$dbPort = (Get-Content .env | Select-String -Pattern "DATABASE_PORT=" | ForEach-Object { ($_.Line -split '=')[1] })
$dbName = (Get-Content .env | Select-String -Pattern "DATABASE_NAME=" | ForEach-Object { ($_.Line -split '=')[1] })
$dbUser = (Get-Content .env | Select-String -Pattern "DATABASE_USERNAME=" | ForEach-Object { ($_.Line -split '=')[1] })

Write-Host "📋 Configuration DB: $dbHost:$dbPort/$dbName" -ForegroundColor Cyan

# Vérifier si l'utilisateur existe
$checkUserQuery = @"
SELECT id, email FROM "user" WHERE LOWER(email) = LOWER('admin.local@hopital-central.com');
"@

$userExists = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c $checkUserQuery

if ($userExists) {
    Write-Host "✅ Utilisateur trouvé: $userExists" -ForegroundColor Green
} else {
    Write-Host "❌ Utilisateur non trouvé. Création nécessaire." -ForegroundColor Red
    Write-Host "💡 Utilisez le seeder ou créez l'utilisateur manuellement." -ForegroundColor Yellow
}

# Vérifier si le staff existe
$checkStaffQuery = @"
SELECT id, email, role FROM staff WHERE LOWER(email) = LOWER('admin.local@hopital-central.com');
"@

$staffExists = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c $checkStaffQuery

if ($staffExists) {
    Write-Host "✅ Staff trouvé: $staffExists" -ForegroundColor Green
} else {
    Write-Host "❌ Staff non trouvé." -ForegroundColor Red
}

