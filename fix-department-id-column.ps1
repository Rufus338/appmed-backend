# PowerShell Script to fix the department_id column in PostgreSQL
param(
    [string]$DatabaseHost = "localhost",
    [string]$DatabasePort = "5432",  
    [string]$DatabaseName = "appmed_db",
    [string]$DatabaseUsername = "postgres",
    [string]$DatabasePassword = "",
    [string]$SQLFile = ".\fix-department-id-column.sql"
)

# Use environment variables if parameters not provided
if ($env:DATABASE_HOST) { $DatabaseHost = $env:DATABASE_HOST }
if ($env:DATABASE_PORT) { $DatabasePort = $env:DATABASE_PORT }
if ($env:DATABASE_NAME) { $DatabaseName = $env:DATABASE_NAME }
if ($env:DATABASE_USERNAME) { $DatabaseUsername = $env:DATABASE_USERNAME }
if ($env:DATABASE_PASSWORD) { $DatabasePassword = $env:DATABASE_PASSWORD }

Write-Host "Fixing department_id column type in staff_membership table..." -ForegroundColor Cyan
Write-Host "Database: $DatabaseHost`:$DatabasePort/$DatabaseName" -ForegroundColor Gray

# Check if SQL file exists
if (-not (Test-Path $SQLFile)) {
    Write-Host "ERROR: SQL file not found at: $SQLFile" -ForegroundColor Red
    exit 1
}

# Build psql command
$env:PGPASSWORD = $DatabasePassword
$psqlCommand = "psql -h $DatabaseHost -p $DatabasePort -U $DatabaseUsername -d $DatabaseName -f `"$SQLFile`""

try {
    # Execute psql command
    $output = Invoke-Expression $psqlCommand 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "SUCCESS: department_id column has been converted from UUID to INTEGER" -ForegroundColor Green
        Write-Host "The database schema now matches the TypeORM entity definition." -ForegroundColor Green
        Write-Host ""
        Write-Host "Migration Output:" -ForegroundColor Cyan
        Write-Host $output
    } else {
        Write-Host ""
        Write-Host "ERROR: Failed to fix the column. Output:" -ForegroundColor Red
        Write-Host $output
        exit 1
    }
}
catch {
    Write-Host ""
    Write-Host "ERROR: Exception occurred:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}
finally {
    # Clear the password variable
    Remove-Item env:PGPASSWORD -ErrorAction SilentlyContinue
}
