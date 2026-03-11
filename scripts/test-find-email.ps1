# Script pour tester la recherche par email
# Usage: .\scripts\test-find-email.ps1

$email = "rufus.mutombo@hopital-central.com"

Write-Host "=== Test de recherche par email ===" -ForegroundColor Cyan
Write-Host "Email: $email" -ForegroundColor Yellow
Write-Host ""

$body = @{ email = $email } | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/test-find-email" `
        -Method POST `
        -Body $body `
        -ContentType "application/json"
    
    Write-Host "=== Résultats ===" -ForegroundColor Green
    Write-Host ($response | ConvertTo-Json -Depth 5)
    
    if ($response.staff.found) {
        Write-Host ""
        Write-Host "✅ Staff trouvé:" -ForegroundColor Green
        Write-Host "   ID: $($response.staff.id)" -ForegroundColor Gray
        Write-Host "   Email: $($response.staff.email)" -ForegroundColor Gray
        Write-Host "   Actif: $($response.staff.isActive)" -ForegroundColor Gray
        Write-Host "   Supprimé: $($response.staff.isDeleted)" -ForegroundColor Gray
        Write-Host "   A une structure: $($response.staff.hasUser)" -ForegroundColor Gray
        if ($response.staff.hasUser) {
            Write-Host "   Structure ID: $($response.staff.userId)" -ForegroundColor Gray
        } else {
            Write-Host "   ⚠️  PROBLÈME: Le staff n'a pas de structure associée!" -ForegroundColor Red
        }
    } else {
        Write-Host ""
        Write-Host "❌ Aucun staff trouvé" -ForegroundColor Red
    }
    
    if ($response.user.found) {
        Write-Host ""
        Write-Host "✅ User trouvé:" -ForegroundColor Green
        Write-Host "   ID: $($response.user.id)" -ForegroundColor Gray
        Write-Host "   Email: $($response.user.email)" -ForegroundColor Gray
        Write-Host "   Actif: $($response.user.isActive)" -ForegroundColor Gray
        Write-Host "   Supprimé: $($response.user.isDeleted)" -ForegroundColor Gray
    } else {
        Write-Host ""
        Write-Host "❌ Aucun user trouvé" -ForegroundColor Red
    }
    
    if (-not $response.staff.found -and -not $response.user.found) {
        Write-Host ""
        Write-Host "⚠️  Aucun compte trouvé pour cet email!" -ForegroundColor Yellow
        Write-Host "   Vérifiez que l'utilisateur existe dans la base de données" -ForegroundColor Yellow
    }
    
} catch {
    Write-Host "❌ Erreur lors du test" -ForegroundColor Red
    Write-Host "Status: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
    Write-Host "Message: $($_.Exception.Message)" -ForegroundColor Red
}

