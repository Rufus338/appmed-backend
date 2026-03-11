# Script de diagnostic complet pour l'authentification
# Usage: .\scripts\diagnostic-auth.ps1

$email = "rufus.mutombo@hopital-central.com"
$password = "MedecinPass2024!"

Write-Host "=== DIAGNOSTIC COMPLET AUTHENTIFICATION ===" -ForegroundColor Cyan
Write-Host ""

# Test 1: Vérifier que le serveur répond
Write-Host "[1/4] Test de connexion au serveur..." -ForegroundColor Cyan
try {
    $healthCheck = Invoke-RestMethod -Uri "http://localhost:3000/health" -Method GET -ErrorAction Stop
    Write-Host "✅ Serveur accessible" -ForegroundColor Green
} catch {
    Write-Host "❌ Serveur non accessible sur http://localhost:3000" -ForegroundColor Red
    Write-Host "   Vérifiez que le serveur est démarré avec 'npm run start:dev'" -ForegroundColor Yellow
    exit 1
}

# Test 2: Vérifier l'endpoint de connexion
Write-Host ""
Write-Host "[2/4] Test de l'endpoint unified-login..." -ForegroundColor Cyan
try {
    $body = @{ 
        email = $email
        password = $password 
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host "✅ Connexion réussie!" -ForegroundColor Green
    Write-Host "   Token: $($response.access_token.Substring(0, 30))..." -ForegroundColor Green
    Write-Host "   User Type: $($response.user_type)" -ForegroundColor Green
    exit 0
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ Erreur lors de la connexion (Status: $statusCode)" -ForegroundColor Red
    
    # Afficher le body de la réponse si disponible
    if ($_.Exception.Response) {
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "   Response: $responseBody" -ForegroundColor Yellow
        } catch {
            Write-Host "   Impossible de lire la réponse" -ForegroundColor Yellow
        }
    }
    
    Write-Host "   Message: $($_.Exception.Message)" -ForegroundColor Yellow
}

# Test 3: Vérifier les logs du serveur
Write-Host ""
Write-Host "[3/4] Vérification des logs..." -ForegroundColor Cyan
Write-Host "   ⚠️  Vérifiez les logs du serveur pour voir les messages:" -ForegroundColor Yellow
Write-Host "      - [UNIFIED-LOGIN] Tentative de connexion unifiée pour: ..." -ForegroundColor Gray
Write-Host "      - [FIND-STAFF] Recherche staff avec email: ..." -ForegroundColor Gray
Write-Host "      - [FIND-USER] Recherche user avec email: ..." -ForegroundColor Gray
Write-Host "      - [LOGIN-STAFF] Début authentification staff: ..." -ForegroundColor Gray

# Test 4: Vérifier la base de données
Write-Host ""
Write-Host "[4/4] Vérification de la base de données..." -ForegroundColor Cyan
Write-Host "   ⚠️  Exécutez le script SQL pour vérifier les données:" -ForegroundColor Yellow
Write-Host "      psql -U postgres -d appmed_db -f scripts/check-user.sql" -ForegroundColor Gray
Write-Host ""
Write-Host "   Ou utilisez ce script PowerShell pour créer un admin de test:" -ForegroundColor Yellow
Write-Host "      .\scripts\create-test-admin.ps1" -ForegroundColor Gray

Write-Host ""
Write-Host "=== RÉSUMÉ ===" -ForegroundColor Cyan
Write-Host "1. Vérifiez les logs du serveur (cherchez [UNIFIED-LOGIN], [FIND-STAFF], [FIND-USER])" -ForegroundColor Yellow
Write-Host "2. Vérifiez que l'utilisateur existe dans la base de données" -ForegroundColor Yellow
Write-Host "3. Vérifiez que le mot de passe est correct" -ForegroundColor Yellow
Write-Host "4. Vérifiez que le staff/user est actif (isActive = true, isDeleted = false)" -ForegroundColor Yellow
Write-Host "5. Vérifiez que le staff a une structure associée (user relation)" -ForegroundColor Yellow

