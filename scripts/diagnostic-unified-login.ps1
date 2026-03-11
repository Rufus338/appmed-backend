# Script de diagnostic complet pour unified-login
# Usage: .\scripts\diagnostic-unified-login.ps1

param(
    [string]$Email = "rufus.mutombo@hopital-central.com",
    [string]$Password = "MedecinPass2024!"
)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DIAGNOSTIC UNIFIED-LOGIN COMPLET" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Configuration
$baseUrl = "http://localhost:3000/api"
$loginEndpoint = "$baseUrl/auth/unified-login"
$testFindEmailEndpoint = "$baseUrl/auth/test-find-email"
$healthEndpoint = "$baseUrl/health"

# Test 1: Vérifier que le serveur répond
Write-Host "[1/6] Test de connexion au serveur..." -ForegroundColor Cyan
try {
    $healthCheck = Invoke-RestMethod -Uri $healthEndpoint -Method GET -ErrorAction Stop
    Write-Host "✅ Serveur accessible sur http://localhost:3000" -ForegroundColor Green
    Write-Host "   Status: $($healthCheck.status)" -ForegroundColor Gray
    Write-Host "   Environment: $($healthCheck.env)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Serveur non accessible sur http://localhost:3000" -ForegroundColor Red
    Write-Host "   Vérifiez que le serveur est démarré avec 'npm run start:dev'" -ForegroundColor Yellow
    Write-Host "   Erreur: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Test 2: Vérifier la recherche par email (endpoint de diagnostic)
Write-Host ""
Write-Host "[2/6] Test de recherche par email (diagnostic)..." -ForegroundColor Cyan
try {
    $body = @{ 
        email = $Email
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri $testFindEmailEndpoint `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host "✅ Recherche par email réussie" -ForegroundColor Green
    Write-Host "   Email recherché: $($response.email)" -ForegroundColor Gray
    
    if ($response.staff.found) {
        Write-Host "   ✅ Staff trouvé:" -ForegroundColor Green
        Write-Host "      - ID: $($response.staff.id)" -ForegroundColor Gray
        Write-Host "      - Email: $($response.staff.email)" -ForegroundColor Gray
        Write-Host "      - Active: $($response.staff.isActive)" -ForegroundColor Gray
        Write-Host "      - Deleted: $($response.staff.isDeleted)" -ForegroundColor Gray
        Write-Host "      - Has User: $($response.staff.hasUser)" -ForegroundColor Gray
        if ($response.staff.userId) {
            Write-Host "      - User ID: $($response.staff.userId)" -ForegroundColor Gray
        }
    } else {
        Write-Host "   ❌ Aucun staff trouvé" -ForegroundColor Yellow
    }
    
    if ($response.user.found) {
        Write-Host "   ✅ User trouvé:" -ForegroundColor Green
        Write-Host "      - ID: $($response.user.id)" -ForegroundColor Gray
        Write-Host "      - Email: $($response.user.email)" -ForegroundColor Gray
        Write-Host "      - Active: $($response.user.isActive)" -ForegroundColor Gray
        Write-Host "      - Deleted: $($response.user.isDeleted)" -ForegroundColor Gray
    } else {
        Write-Host "   ❌ Aucun user trouvé" -ForegroundColor Yellow
    }
    
    if (-not $response.staff.found -and -not $response.user.found) {
        Write-Host "   ⚠️  Aucun compte trouvé pour cet email!" -ForegroundColor Red
        Write-Host "      Vérifiez que l'utilisateur existe dans la base de données" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ Erreur lors de la recherche par email" -ForegroundColor Red
    Write-Host "   Erreur: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "   Response: $responseBody" -ForegroundColor Yellow
        } catch {
            Write-Host "   Impossible de lire la réponse" -ForegroundColor Yellow
        }
    }
}

# Test 3: Test de connexion avec unified-login
Write-Host ""
Write-Host "[3/6] Test de connexion avec unified-login..." -ForegroundColor Cyan
Write-Host "   Email: $Email" -ForegroundColor Gray
try {
    $body = @{ 
        email = $Email
        password = $Password
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri $loginEndpoint `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host "✅ Connexion réussie!" -ForegroundColor Green
    Write-Host "   Access Token: $($response.access_token.Substring(0, 30))..." -ForegroundColor Gray
    Write-Host "   Token Type: $($response.token_type)" -ForegroundColor Gray
    Write-Host "   Expires In: $($response.expires_in) secondes" -ForegroundColor Gray
    Write-Host "   User Type: $($response.user_type)" -ForegroundColor Gray
    
    if ($response.user_type -eq "staff") {
        Write-Host "   Staff ID: $($response.staff.id)" -ForegroundColor Gray
        Write-Host "   Staff Email: $($response.staff.email)" -ForegroundColor Gray
        Write-Host "   Staff Role: $($response.staff.role)" -ForegroundColor Gray
    } elseif ($response.user_type -eq "user") {
        Write-Host "   User ID: $($response.user.id)" -ForegroundColor Gray
        Write-Host "   User Email: $($response.user.email)" -ForegroundColor Gray
        Write-Host "   User Role: $($response.user.role)" -ForegroundColor Gray
    }
    
    Write-Host ""
    Write-Host "✅ Tous les tests sont passés avec succès!" -ForegroundColor Green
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
            
            # Parser la réponse JSON si possible
            try {
                $errorObj = $responseBody | ConvertFrom-Json
                if ($errorObj.message) {
                    Write-Host "   Message d'erreur: $($errorObj.message)" -ForegroundColor Yellow
                }
            } catch {
                # Pas de JSON, afficher tel quel
            }
        } catch {
            Write-Host "   Impossible de lire la réponse" -ForegroundColor Yellow
        }
    }
    
    Write-Host "   Message: $($_.Exception.Message)" -ForegroundColor Yellow
}

# Test 4: Vérifier les logs du serveur
Write-Host ""
Write-Host "[4/6] Vérification des logs..." -ForegroundColor Cyan
Write-Host "   ⚠️  Vérifiez les logs du serveur pour voir les messages suivants:" -ForegroundColor Yellow
Write-Host "      - [UNIFIED-LOGIN] Tentative de connexion unifiée pour: ..." -ForegroundColor Gray
Write-Host "      - [FIND-STAFF] Recherche staff avec email: ..." -ForegroundColor Gray
Write-Host "      - [FIND-USER] Recherche user avec email: ..." -ForegroundColor Gray
Write-Host "      - [LOGIN-STAFF] Début authentification staff: ..." -ForegroundColor Gray
Write-Host "      - [LOGIN-USER] Connexion user réussie: ..." -ForegroundColor Gray

# Test 5: Vérifier la base de données
Write-Host ""
Write-Host "[5/6] Vérification de la base de données..." -ForegroundColor Cyan
Write-Host "   ⚠️  Exécutez le script SQL pour vérifier les données:" -ForegroundColor Yellow
Write-Host "      psql -U postgres -d appmed_db -f scripts/check-user.sql" -ForegroundColor Gray
Write-Host ""
Write-Host "   Ou utilisez ce script PowerShell pour créer un admin de test:" -ForegroundColor Yellow
Write-Host "      .\scripts\create-test-admin.ps1" -ForegroundColor Gray

# Test 6: Résumé et recommandations
Write-Host ""
Write-Host "[6/6] Résumé et recommandations..." -ForegroundColor Cyan
Write-Host ""
Write-Host "=== CHECKLIST DE DIAGNOSTIC ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "Si la connexion échoue, vérifiez:" -ForegroundColor Yellow
Write-Host "1. ✅ Le serveur est démarré sur le port 3000" -ForegroundColor White
Write-Host "2. ✅ L'utilisateur existe dans la base de données" -ForegroundColor White
Write-Host "3. ✅ isActive = true et isDeleted = false" -ForegroundColor White
Write-Host "4. ✅ Le staff a une relation user valide (si c'est un staff)" -ForegroundColor White
Write-Host "5. ✅ Le mot de passe est correct" -ForegroundColor White
Write-Host "6. ✅ JWT_SECRET est défini dans .env" -ForegroundColor White
Write-Host "7. ✅ Les logs du serveur pour voir les messages [UNIFIED-LOGIN]" -ForegroundColor White
Write-Host ""
Write-Host "=== PROBLÈMES COURANTS ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "❌ 'Identifiants invalides'" -ForegroundColor Red
Write-Host "   → Vérifiez que l'email et le mot de passe sont corrects" -ForegroundColor Yellow
Write-Host "   → Vérifiez que l'utilisateur existe et est actif" -ForegroundColor Yellow
Write-Host ""
Write-Host "❌ 'Compte non associé à une structure'" -ForegroundColor Red
Write-Host "   → Le staff n'a pas de relation user valide" -ForegroundColor Yellow
Write-Host "   → Vérifiez que staff.userId pointe vers un user valide" -ForegroundColor Yellow
Write-Host ""
Write-Host "❌ 'Compte inactif ou supprimé'" -ForegroundColor Red
Write-Host "   → Vérifiez que isActive = true et isDeleted = false" -ForegroundColor Yellow
Write-Host ""
Write-Host "❌ 'Erreur lors de la connexion'" -ForegroundColor Red
Write-Host "   → Vérifiez les logs du serveur pour plus de détails" -ForegroundColor Yellow
Write-Host "   → Vérifiez que JWT_SECRET est défini" -ForegroundColor Yellow
Write-Host ""
Write-Host "=== COMMANDES UTILES ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "# Tester la connexion" -ForegroundColor Gray
Write-Host ".\scripts\diagnostic-unified-login.ps1" -ForegroundColor White
Write-Host ""
Write-Host "# Tester avec un autre email/mot de passe" -ForegroundColor Gray
Write-Host ".\scripts\diagnostic-unified-login.ps1 -Email 'autre@email.com' -Password 'autrepass'" -ForegroundColor White
Write-Host ""
Write-Host "# Vérifier la base de données" -ForegroundColor Gray
Write-Host "psql -U postgres -d appmed_db -f scripts/check-user.sql" -ForegroundColor White
Write-Host ""

