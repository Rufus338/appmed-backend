# Script de diagnostic avancé pour la connexion
# Usage: .\scripts\diagnostic-connexion-avance.ps1

param(
    [string]$Email = "rufus.mutombo@hopital-central.com",
    [string]$Password = "MedecinPass2024!"
)

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DIAGNOSTIC AVANCÉ DE CONNEXION" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$baseUrl = "http://localhost:3000/api"
$errorCount = 0

# Test 1: Vérifier que le serveur répond
Write-Host "[1/8] Test de connexion au serveur..." -ForegroundColor Cyan
try {
    $healthCheck = Invoke-RestMethod -Uri "$baseUrl/health" -Method GET -ErrorAction Stop
    Write-Host "✅ Serveur accessible" -ForegroundColor Green
} catch {
    Write-Host "❌ Serveur non accessible" -ForegroundColor Red
    Write-Host "   Erreur: $($_.Exception.Message)" -ForegroundColor Red
    $errorCount++
    exit 1
}

# Test 2: Vérifier l'endpoint test-find-email (diagnostic)
Write-Host ""
Write-Host "[2/8] Test de recherche par email (diagnostic)..." -ForegroundColor Cyan
try {
    $body = @{ email = $Email } | ConvertTo-Json
    $response = Invoke-RestMethod -Uri "$baseUrl/auth/test-find-email" `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host "✅ Recherche par email réussie" -ForegroundColor Green
    
    if ($response.staff.found) {
        Write-Host "   ✅ Staff trouvé:" -ForegroundColor Green
        Write-Host "      - ID: $($response.staff.id)" -ForegroundColor Gray
        Write-Host "      - Email: $($response.staff.email)" -ForegroundColor Gray
        Write-Host "      - Active: $($response.staff.isActive)" -ForegroundColor Gray
        Write-Host "      - Deleted: $($response.staff.isDeleted)" -ForegroundColor Gray
        Write-Host "      - Has User: $($response.staff.hasUser)" -ForegroundColor Gray
        
        if (-not $response.staff.isActive) {
            Write-Host "   ⚠️  PROBLÈME: Staff inactif!" -ForegroundColor Red
            $errorCount++
        }
        if ($response.staff.isDeleted) {
            Write-Host "   ⚠️  PROBLÈME: Staff supprimé!" -ForegroundColor Red
            $errorCount++
        }
        if (-not $response.staff.hasUser) {
            Write-Host "   ⚠️  PROBLÈME: Staff sans relation user!" -ForegroundColor Red
            $errorCount++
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
        
        if (-not $response.user.isActive) {
            Write-Host "   ⚠️  PROBLÈME: User inactif!" -ForegroundColor Red
            $errorCount++
        }
        if ($response.user.isDeleted) {
            Write-Host "   ⚠️  PROBLÈME: User supprimé!" -ForegroundColor Red
            $errorCount++
        }
    } else {
        Write-Host "   ❌ Aucun user trouvé" -ForegroundColor Yellow
    }
    
    if (-not $response.staff.found -and -not $response.user.found) {
        Write-Host "   ❌ PROBLÈME CRITIQUE: Aucun compte trouvé!" -ForegroundColor Red
        $errorCount++
    }
} catch {
    Write-Host "❌ Erreur lors de la recherche" -ForegroundColor Red
    Write-Host "   Erreur: $($_.Exception.Message)" -ForegroundColor Red
    $errorCount++
}

# Test 3: Test de connexion avec logs détaillés
Write-Host ""
Write-Host "[3/8] Test de connexion unified-login..." -ForegroundColor Cyan
Write-Host "   Email: $Email" -ForegroundColor Gray
Write-Host "   ⚠️  Vérifiez les logs du serveur pour voir les messages [UNIFIED-LOGIN]" -ForegroundColor Yellow

try {
    $body = @{ 
        email = $Email
        password = $Password
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" `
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
    } elseif ($response.user_type -eq "user") {
        Write-Host "   User ID: $($response.user.id)" -ForegroundColor Gray
        Write-Host "   User Email: $($response.user.email)" -ForegroundColor Gray
    }
    
    Write-Host ""
    Write-Host "✅ CONNEXION RÉUSSIE!" -ForegroundColor Green
    exit 0
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ Erreur lors de la connexion (Status: $statusCode)" -ForegroundColor Red
    
    # Afficher le body de la réponse
    if ($_.Exception.Response) {
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "   Response Body: $responseBody" -ForegroundColor Yellow
            
            try {
                $errorObj = $responseBody | ConvertFrom-Json
                if ($errorObj.message) {
                    Write-Host "   Message d'erreur: $($errorObj.message)" -ForegroundColor Red
                }
                if ($errorObj.error) {
                    Write-Host "   Erreur: $($errorObj.error)" -ForegroundColor Red
                }
            } catch {
                # Pas de JSON
            }
        } catch {
            Write-Host "   Impossible de lire la réponse" -ForegroundColor Yellow
        }
    }
    
    Write-Host "   Message: $($_.Exception.Message)" -ForegroundColor Yellow
    $errorCount++
}

# Test 4: Vérifier les variables d'environnement (si possible)
Write-Host ""
Write-Host "[4/8] Vérification des variables d'environnement..." -ForegroundColor Cyan
Write-Host "   ⚠️  Vérifiez manuellement dans votre fichier .env:" -ForegroundColor Yellow
Write-Host "      - JWT_SECRET doit être défini (min 32 caractères)" -ForegroundColor Gray
Write-Host "      - JWT_EXPIRES_IN doit être défini (ex: '1h', '3600s')" -ForegroundColor Gray
Write-Host "      - DATABASE_HOST, DATABASE_PORT, DATABASE_NAME, etc." -ForegroundColor Gray

# Test 5: Vérifier la base de données
Write-Host ""
Write-Host "[5/8] Vérification de la base de données..." -ForegroundColor Cyan
Write-Host "   ⚠️  Exécutez ce script SQL pour vérifier:" -ForegroundColor Yellow
Write-Host "      psql -U postgres -d appmed_db -f scripts/check-user.sql" -ForegroundColor Gray
Write-Host ""
Write-Host "   Vérifiez que:" -ForegroundColor Yellow
Write-Host "      - L'utilisateur existe" -ForegroundColor Gray
Write-Host "      - isActive = true" -ForegroundColor Gray
Write-Host "      - isDeleted = false" -ForegroundColor Gray
Write-Host "      - Le staff a une relation user valide (si c'est un staff)" -ForegroundColor Gray
Write-Host "      - Le mot de passe est correctement hashé" -ForegroundColor Gray

# Test 6: Vérifier les logs du serveur
Write-Host ""
Write-Host "[6/8] Vérification des logs du serveur..." -ForegroundColor Cyan
Write-Host "   ⚠️  Cherchez ces messages dans les logs du serveur:" -ForegroundColor Yellow
Write-Host "      [UNIFIED-LOGIN] Tentative de connexion unifiée pour: ..." -ForegroundColor Gray
Write-Host "      [FIND-STAFF] Recherche staff avec email: ..." -ForegroundColor Gray
Write-Host "      [FIND-USER] Recherche user avec email: ..." -ForegroundColor Gray
Write-Host "      [LOGIN-STAFF] Début authentification staff: ..." -ForegroundColor Gray
Write-Host "      [LOGIN-STAFF] ✅ Mot de passe valide" -ForegroundColor Gray
Write-Host "      [LOGIN-STAFF] ❌ Mot de passe incorrect" -ForegroundColor Gray
Write-Host ""
Write-Host "   Si vous voyez '❌', c'est là que le problème se situe!" -ForegroundColor Yellow

# Test 7: Vérifier le rate limiting
Write-Host ""
Write-Host "[7/8] Vérification du rate limiting..." -ForegroundColor Cyan
Write-Host "   ⚠️  L'endpoint unified-login a un rate limit de 5 tentatives par minute" -ForegroundColor Yellow
Write-Host "   Si vous avez fait trop de tentatives, attendez 1 minute" -ForegroundColor Gray
Write-Host "   Ou redémarrez le serveur pour réinitialiser le compteur" -ForegroundColor Gray

# Test 8: Résumé et recommandations
Write-Host ""
Write-Host "[8/8] Résumé et recommandations..." -ForegroundColor Cyan
Write-Host ""

if ($errorCount -eq 0) {
    Write-Host "✅ Aucune erreur détectée dans les tests de base" -ForegroundColor Green
    Write-Host "   Le problème pourrait être:" -ForegroundColor Yellow
    Write-Host "      - Mot de passe incorrect" -ForegroundColor Gray
    Write-Host "      - Problème de hashage du mot de passe" -ForegroundColor Gray
    Write-Host "      - Problème de génération du token JWT" -ForegroundColor Gray
    Write-Host "      - Problème de connexion à la base de données" -ForegroundColor Gray
} else {
    Write-Host "❌ $errorCount erreur(s) détectée(s)" -ForegroundColor Red
}

Write-Host ""
Write-Host "=== ACTIONS RECOMMANDÉES ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Vérifiez les logs du serveur (cherchez [UNIFIED-LOGIN])" -ForegroundColor Yellow
Write-Host "2. Vérifiez la base de données (scripts/check-user.sql)" -ForegroundColor Yellow
Write-Host "3. Vérifiez que le mot de passe est correct" -ForegroundColor Yellow
Write-Host "4. Vérifiez que JWT_SECRET est défini dans .env" -ForegroundColor Yellow
Write-Host "5. Vérifiez que la base de données est accessible" -ForegroundColor Yellow
Write-Host ""
Write-Host "=== PROBLÈMES COURANTS ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "❌ 'Identifiants invalides'" -ForegroundColor Red
Write-Host "   → Email ou mot de passe incorrect" -ForegroundColor Yellow
Write-Host "   → Utilisateur inactif (isActive = false)" -ForegroundColor Yellow
Write-Host "   → Utilisateur supprimé (isDeleted = true)" -ForegroundColor Yellow
Write-Host ""
Write-Host "❌ 'Compte non associé à une structure'" -ForegroundColor Red
Write-Host "   → Le staff n'a pas de relation user valide" -ForegroundColor Yellow
Write-Host "   → Vérifiez que staff.userId pointe vers un user valide" -ForegroundColor Yellow
Write-Host ""
Write-Host "❌ 'Compte inactif ou supprimé'" -ForegroundColor Red
Write-Host "   → isActive = false ou isDeleted = true" -ForegroundColor Yellow
Write-Host ""
Write-Host "❌ 'Erreur lors de la connexion'" -ForegroundColor Red
Write-Host "   → Vérifiez les logs du serveur pour plus de détails" -ForegroundColor Yellow
Write-Host "   → Problème de connexion à la base de données" -ForegroundColor Yellow
Write-Host "   → JWT_SECRET non défini ou invalide" -ForegroundColor Yellow
Write-Host ""

