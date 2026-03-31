# Script: scripts/neon-import-and-migrate.ps1
# Usage: powershell -ExecutionPolicy Bypass -File .\scripts\neon-import-and-migrate.ps1
# WARNING: destructive — drops all tables in Neon public schema before running migrations and restoring data.

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

$dotenv = Join-Path (Resolve-Path .).Path '.env'
if (-not (Test-Path $dotenv)) {
    Write-Host "ERROR: .env not found at $dotenv"
    exit 1
}

$line = (Select-String -Path $dotenv -Pattern '^DATABASE_URL=' -ErrorAction Stop).Line -replace '^DATABASE_URL=', ''
$line = $line.Trim()
$regex = 'postgres(?:ql)?://(?<user>[^:]+):(?<pass>[^@]+)@(?<host>[^:/]+)(:(?<port>\d+))?/(?<db>[^?]+)'
$m = [regex]::Match($line, $regex)
if (-not $m.Success) {
    Write-Host "ERROR: Failed to parse DATABASE_URL from .env"
    exit 1
}

$dbUser = $m.Groups['user'].Value
$dbPass = $m.Groups['pass'].Value
$dbHost = $m.Groups['host'].Value
$dbPort = $m.Groups['port'].Value
if ([string]::IsNullOrEmpty($dbPort)) { $dbPort = '5432' }
$dbName = $m.Groups['db'].Value

$psql = 'C:\Program Files\PostgreSQL\17\bin\psql.exe'
$pgRestore = 'C:\Program Files\PostgreSQL\17\bin\pg_restore.exe'
$dumpFile = Join-Path (Resolve-Path .).Path 'backups\mediqora_db_20260328_145016.dump'

if (-not (Test-Path $psql)) { Write-Host "ERROR: psql not found at $psql"; exit 1 }
if (-not (Test-Path $pgRestore)) { Write-Host "ERROR: pg_restore not found at $pgRestore"; exit 1 }
if (-not (Test-Path $dumpFile)) { Write-Host "ERROR: dump file not found: $dumpFile"; exit 1 }

Write-Host "Preparing connection test to Neon..."
$env:PGPASSWORD = $dbPass
$env:PGSSLMODE = 'require'
$env:PGCLIENTENCODING = 'UTF8'

$canConnect = $false
$useHost = $dbHost

# Try pooler host first
try {
    & $psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -c "SELECT 1;" 1>$null 2>$null
    if ($LASTEXITCODE -eq 0) { $canConnect = $true; $useHost = $dbHost }
} catch { }

# If failed, try alt host without '-pooler'
if (-not $canConnect) {
    $altHost = $dbHost -replace '-pooler',''
    try {
        & $psql -h $altHost -p $dbPort -U $dbUser -d $dbName -c "SELECT 1;" 1>$null 2>$null
        if ($LASTEXITCODE -eq 0) { $canConnect = $true; $useHost = $altHost }
    } catch { }
}

if (-not $canConnect) {
    Write-Host "ERROR: Unable to connect to Neon via psql (both pooler and direct host). Aborting."
    # cleanup env
    $env:PGPASSWORD = $null; $env:PGSSLMODE = $null; $env:PGCLIENTENCODING = $null
    exit 2
}

Write-Host "Connected to Neon host: $useHost - proceeding with destructive operations."

# Drop public tables
$dropSql = @"
SET session_replication_role = 'replica';
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = 'public') LOOP
    EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
    RAISE NOTICE 'Table dropped: %', r.tablename;
  END LOOP;
END $$;
SET session_replication_role = 'origin';
"@

Write-Host "Dropping all public tables on Neon (this may take a few moments)..."
$dropSql | & $psql -h $useHost -p $dbPort -U $dbUser -d $dbName
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Failed to drop tables (exit $LASTEXITCODE)"; exit 3
}
Write-Host "DROP_OK"

# Run migrations
Write-Host "Running migrations (npm run migration:run) ..."
# Build a connection string safe for env (avoid unescaped output)
$neonConn = ('postgresql://{0}:{1}@{2}:{3}/{4}?sslmode=require&client_encoding=UTF8' -f $dbUser, $dbPass, $useHost, $dbPort, $dbName)
$env:DATABASE_URL = $neonConn

npm run migration:run
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Migrations failed (exit $LASTEXITCODE)"; exit 4
}
Write-Host "MIGRATIONS_OK"

# Restore data-only from dump
Write-Host "Restoring data-only from dump: $dumpFile (this may take several minutes)"
& $pgRestore --verbose --data-only --disable-triggers --no-owner --no-acl --host $useHost --port $dbPort --username $dbUser --dbname $dbName $dumpFile
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: pg_restore failed (exit $LASTEXITCODE)"; exit 5
}
Write-Host "RESTORE_OK"

# Verification
Write-Host "Running verification queries..."
& $psql -h $useHost -p $dbPort -U $dbUser -d $dbName -c "SHOW server_encoding; SHOW client_encoding; SELECT COUNT(*) FROM pg_tables WHERE schemaname = 'public';" 

# Cleanup
$env:PGPASSWORD = $null
$env:PGSSLMODE = $null
$env:PGCLIENTENCODING = $null
$env:DATABASE_URL = $null

Write-Host "Neon import and migrations completed successfully."
exit 0
