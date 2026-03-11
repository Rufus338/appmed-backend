# Test rapide configuration 30 secondes

Write-Host "`n🔍 Vérification JWT_EXPIRATION=30s..." -ForegroundColor Cyan

try {
    $body = Get-Content test-login.json -Raw
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" -Method Post -ContentType "application/json" -Body $body
    
    $expiresIn = $response.data.expires_in
    
    Write-Host "✅ Login réussi !" -ForegroundColor Green
    Write-Host "Token expire dans : $expiresIn secondes`n" -ForegroundColor Cyan
    
    if ($expiresIn -eq 30) {
        Write-Host "🎉 PARFAIT ! Configuration 30s ACTIVE !" -ForegroundColor Green
        Write-Host "Vous pouvez maintenant tester le frontend !`n" -ForegroundColor White
    } else {
        Write-Host "⚠️  Le token expire dans $expiresIn secondes (attendu: 30s)" -ForegroundColor Yellow
        Write-Host "Assurez-vous d'avoir redémarré le backend après création du .env`n" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ Erreur: Le backend n'est pas accessible`n" -ForegroundColor Red
}



