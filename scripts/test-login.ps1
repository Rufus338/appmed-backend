# Script de test pour diagnostiquer le problème de connexion
# Usage: .\scripts\test-login.ps1

$email = "rufus.mutombo@hopital-central.com"
$password = "MedecinPass2024!"

Write-Host "=== Test de connexion unifiée ===" -ForegroundColor Cyan
Write-Host "Email: $email" -ForegroundColor Yellow
Write-Host ""

# Test 1: Vérifier que le serveur répond
Write-Host "[1/3] Test de connexion au serveur..." -ForegroundColor Cyan
try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" `
        -Method POST `
        -Body (@{ email = $email; password = $password } | ConvertTo-Json) `
        -ContentType "application/json" `
        -ErrorAction Stop
    
    Write-Host "✅ Connexion réussie!" -ForegroundColor Green
    Write-Host "Token reçu: $($response.access_token.Substring(0, 20))..." -ForegroundColor Green
    Write-Host "User type: $($response.user_type)" -ForegroundColor Green
    exit 0
} catch {
    Write-Host "❌ Erreur lors de la connexion" -ForegroundColor Red
    Write-Host "Status Code: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
    Write-Host "Message: $($_.Exception.Message)" -ForegroundColor Red
    
    # Afficher le body de la réponse si disponible
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $responseBody = $reader.ReadToEnd()
        Write-Host "Response Body: $responseBody" -ForegroundColor Yellow
    }
    
    Write-Host ""
    Write-Host "=== Vérifications à faire ===" -ForegroundColor Cyan
    Write-Host "1. Vérifiez les logs du serveur pour voir les messages [UNIFIED-LOGIN]" -ForegroundColor Yellow
    Write-Host "2. Vérifiez que l'utilisateur existe dans la base de données:" -ForegroundColor Yellow
    Write-Host "   .\scripts\check-user.sql" -ForegroundColor Yellow
    Write-Host "3. Vérifiez que le serveur est bien démarré sur le port 3000" -ForegroundColor Yellow
    
    exit 1
}

