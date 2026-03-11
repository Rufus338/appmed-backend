# Script de test de connexion pour rufus.mutombo@hopital-central.com
# Usage: .\scripts\test-connection-rufus.ps1

$email = "rufus.mutombo@hopital-central.com"
$password = "MedecinPass2024!"

Write-Host "=== Test de connexion pour $email ===" -ForegroundColor Cyan
Write-Host ""

# Étape 1: Tester la recherche par email
Write-Host "[1/2] Test de recherche par email..." -ForegroundColor Yellow
try {
    $body = @{ email = $email } | ConvertTo-Json
    $findResult = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/test-find-email" `
        -Method POST `
        -Body $body `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host "✅ Recherche réussie" -ForegroundColor Green
    Write-Host ""
    Write-Host "Résultats:" -ForegroundColor Cyan
    Write-Host "  Staff: $(if ($findResult.staff.found) { '✅ Trouvé (ID: ' + $findResult.staff.id + ')' } else { '❌ Non trouvé' })" -ForegroundColor $(if ($findResult.staff.found) { 'Green' } else { 'Red' })
    Write-Host "  User: $(if ($findResult.user.found) { '✅ Trouvé (ID: ' + $findResult.user.id + ')' } else { '❌ Non trouvé' })" -ForegroundColor $(if ($findResult.user.found) { 'Green' } else { 'Red' })
    
    if ($findResult.staff.found) {
        Write-Host ""
        Write-Host "Détails Staff:" -ForegroundColor Cyan
        Write-Host "  - Actif: $($findResult.staff.isActive)" -ForegroundColor $(if ($findResult.staff.isActive) { 'Green' } else { 'Red' })
        Write-Host "  - Supprimé: $($findResult.staff.isDeleted)" -ForegroundColor $(if (-not $findResult.staff.isDeleted) { 'Green' } else { 'Red' })
        Write-Host "  - A une structure: $($findResult.staff.hasUser)" -ForegroundColor $(if ($findResult.staff.hasUser) { 'Green' } else { 'Red' })
        
        if (-not $findResult.staff.isActive -or $findResult.staff.isDeleted) {
            Write-Host ""
            Write-Host "⚠️  PROBLÈME: Le compte staff est inactif ou supprimé!" -ForegroundColor Red
            Write-Host "   Vérifiez dans la base de données: isActive = true, isDeleted = false" -ForegroundColor Yellow
        }
        
        if (-not $findResult.staff.hasUser) {
            Write-Host ""
            Write-Host "⚠️  PROBLÈME: Le staff n'a pas de structure associée!" -ForegroundColor Red
            Write-Host "   Vérifiez dans la base de données: userId ne doit pas être NULL" -ForegroundColor Yellow
        }
    }
    
    if (-not $findResult.staff.found -and -not $findResult.user.found) {
        Write-Host ""
        Write-Host "❌ Aucun compte trouvé pour cet email!" -ForegroundColor Red
        Write-Host "   L'utilisateur n'existe pas dans la base de données." -ForegroundColor Yellow
        exit 1
    }
    
} catch {
    Write-Host "❌ Erreur lors de la recherche: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[2/2] Test de connexion complète..." -ForegroundColor Yellow
try {
    $loginBody = @{ 
        email = $email
        password = $password 
    } | ConvertTo-Json
    
    $loginResult = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" `
        -Method POST `
        -Body $loginBody `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host ""
    Write-Host "✅✅✅ CONNEXION RÉUSSIE! ✅✅✅" -ForegroundColor Green
    Write-Host ""
    Write-Host "Token reçu:" -ForegroundColor Cyan
    Write-Host "  Type: $($loginResult.user_type)" -ForegroundColor Gray
    Write-Host "  Token: $($loginResult.access_token.Substring(0, 50))..." -ForegroundColor Gray
    Write-Host "  Expires in: $($loginResult.expires_in) secondes" -ForegroundColor Gray
    
    if ($loginResult.user_type -eq 'staff') {
        Write-Host ""
        Write-Host "Informations Staff:" -ForegroundColor Cyan
        Write-Host "  Nom: $($loginResult.staff.nom) $($loginResult.staff.prenom)" -ForegroundColor Gray
        Write-Host "  Email: $($loginResult.staff.email)" -ForegroundColor Gray
        Write-Host "  Rôle: $($loginResult.staff.role)" -ForegroundColor Gray
    } elseif ($loginResult.user_type -eq 'user') {
        Write-Host ""
        Write-Host "Informations User:" -ForegroundColor Cyan
        Write-Host "  Email: $($loginResult.user.email)" -ForegroundColor Gray
        Write-Host "  Rôle: $($loginResult.user.role)" -ForegroundColor Gray
    }
    
    exit 0
    
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host ""
    Write-Host "❌ Échec de la connexion (Status: $statusCode)" -ForegroundColor Red
    
    # Afficher le body de la réponse si disponible
    if ($_.Exception.Response) {
        try {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "   Réponse: $responseBody" -ForegroundColor Yellow
        } catch {
            Write-Host "   Message: $($_.Exception.Message)" -ForegroundColor Yellow
        }
    }
    
    Write-Host ""
    Write-Host "=== Diagnostic ===" -ForegroundColor Cyan
    Write-Host "1. Vérifiez les logs du serveur pour voir les messages [UNIFIED-LOGIN]" -ForegroundColor Yellow
    Write-Host "2. Vérifiez que le mot de passe est correct" -ForegroundColor Yellow
    Write-Host "3. Vérifiez que le compte est actif (isActive = true, isDeleted = false)" -ForegroundColor Yellow
    
    if ($statusCode -eq 401) {
        Write-Host ""
        Write-Host "⚠️  Erreur 401: Identifiants invalides" -ForegroundColor Red
        Write-Host "   - Le mot de passe peut être incorrect" -ForegroundColor Yellow
        Write-Host "   - Le compte peut être inactif ou supprimé" -ForegroundColor Yellow
        Write-Host "   - Le staff peut ne pas avoir de structure associée" -ForegroundColor Yellow
    }
    
    exit 1
}





