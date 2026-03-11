# Script pour créer la base de données appmed_db si elle n'existe pas
# Nécessite que PostgreSQL soit démarré

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Création de la base de données appmed_db" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Vérifier si PostgreSQL est démarré (chercher toutes les versions)
$postgresServices = Get-Service | Where-Object { $_.Name -like "*postgres*" -or $_.DisplayName -like "*PostgreSQL*" }
$runningService = $postgresServices | Where-Object { $_.Status -eq 'Running' } | Select-Object -First 1

if (-not $runningService) {
    Write-Host "❌ Aucun service PostgreSQL n'est démarré!" -ForegroundColor Red
    Write-Host ""
    Write-Host "Services PostgreSQL trouvés:" -ForegroundColor Yellow
    $postgresServices | ForEach-Object {
        $statusColor = if ($_.Status -eq 'Running') { "Green" } else { "Red" }
        Write-Host "  - $($_.DisplayName) ($($_.Name)): $($_.Status)" -ForegroundColor $statusColor
    }
    Write-Host ""
    Write-Host "Veuillez démarrer PostgreSQL d'abord:" -ForegroundColor Yellow
    Write-Host "   1. Ouvrez Services Windows (services.msc)" -ForegroundColor White
    Write-Host "   2. Trouvez un service PostgreSQL" -ForegroundColor White
    Write-Host "   3. Clic droit → Démarrer" -ForegroundColor White
    Write-Host ""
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
    Write-Host "⚠️  psql non trouvé, utilisation d'une méthode alternative..." -ForegroundColor Yellow
    Write-Host ""
    
    # Méthode alternative: utiliser Node.js pour créer la base de données
    Write-Host "Création d'un script Node.js temporaire..." -ForegroundColor Yellow
    
    $nodeScript = @"
const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// Charger les variables d'environnement
require('dotenv').config();

const dbConfig = {
  host: process.env.DATABASE_HOST || 'localhost',
  port: parseInt(process.env.DATABASE_PORT || '5432', 10),
  user: process.env.DATABASE_USERNAME || 'postgres',
  password: process.env.DATABASE_PASSWORD || '',
  database: 'postgres', // Se connecter à la base postgres pour créer appmed_db
};

const dbName = process.env.DATABASE_NAME || 'appmed_db';

async function createDatabase() {
  const client = new Client(dbConfig);
  
  try {
    await client.connect();
    console.log('✅ Connecté à PostgreSQL');
    
    // Vérifier si la base de données existe
    const checkDbQuery = \`SELECT 1 FROM pg_database WHERE datname = '\${dbName}'\`;
    const result = await client.query(checkDbQuery);
    
    if (result.rows.length > 0) {
      console.log(\`✅ La base de données '\${dbName}' existe déjà\`);
    } else {
      // Créer la base de données
      await client.query(\`CREATE DATABASE \${dbName}\`);
      console.log(\`✅ Base de données '\${dbName}' créée avec succès\`);
    }
    
    await client.end();
    process.exit(0);
  } catch (error) {
    console.error('❌ Erreur:', error.message);
    process.exit(1);
  }
}

createDatabase();
"@
    
    $tempScript = Join-Path $env:TEMP "create-db-$(Get-Random).js"
    $nodeScript | Out-File -FilePath $tempScript -Encoding UTF8
    
    Write-Host "Exécution du script Node.js..." -ForegroundColor Yellow
    $nodeResult = node $tempScript 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host $nodeResult -ForegroundColor Green
        Remove-Item $tempScript -ErrorAction SilentlyContinue
    } else {
        Write-Host "❌ Erreur lors de la création de la base de données:" -ForegroundColor Red
        Write-Host $nodeResult -ForegroundColor Red
        Remove-Item $tempScript -ErrorAction SilentlyContinue
        exit 1
    }
} else {
    Write-Host "✅ psql trouvé: $psqlPath" -ForegroundColor Green
    Write-Host ""
    
    # Construire la commande psql
    $env:PGPASSWORD = $dbPassword
    $createDbQuery = "SELECT 1 FROM pg_database WHERE datname = '$dbName';"
    
    Write-Host "Vérification de l'existence de la base de données..." -ForegroundColor Yellow
    
    # Vérifier si la base existe
    $checkResult = & $psqlPath -h $dbHost -p $dbPort -U $dbUsername -d postgres -t -c $createDbQuery 2>&1
    
    if ($LASTEXITCODE -eq 0 -and $checkResult.Trim() -eq "1") {
        Write-Host "✅ La base de données '$dbName' existe déjà" -ForegroundColor Green
    } else {
        Write-Host "Création de la base de données '$dbName'..." -ForegroundColor Yellow
        $createResult = & $psqlPath -h $dbHost -p $dbPort -U $dbUsername -d postgres -c "CREATE DATABASE $dbName;" 2>&1
        
        if ($LASTEXITCODE -eq 0) {
            Write-Host "✅ Base de données '$dbName' créée avec succès!" -ForegroundColor Green
        } else {
            Write-Host "❌ Erreur lors de la création:" -ForegroundColor Red
            Write-Host $createResult -ForegroundColor Red
            $env:PGPASSWORD = $null
            exit 1
        }
    }
    
    $env:PGPASSWORD = $null
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Prochaines étapes" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Exécutez les migrations pour créer les tables:" -ForegroundColor Green
Write-Host "   npm run migration:run" -ForegroundColor White
Write-Host ""
Write-Host "2. Ensuite, démarrez le backend:" -ForegroundColor Green
Write-Host "   npm run start:dev" -ForegroundColor White
Write-Host ""

