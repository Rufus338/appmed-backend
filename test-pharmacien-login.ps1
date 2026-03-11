# Test de connexion du pharmacien
$headers = @{
    "Content-Type" = "application/json"
}

$body = @{
    email = "pharmacien.test@example.com"
    password = "Pharmacien123!"
} | ConvertTo-Json

Write-Host "Test de connexion du pharmacien..." -ForegroundColor Cyan
Write-Host ""

try {
    $response = Invoke-RestMethod -Uri "http://localhost:3000/api/staff/login" -Method Post -Headers $headers -Body $body
    
    Write-Host "✅ Connexion réussie !" -ForegroundColor Green
    Write-Host ""
    Write-Host "Token JWT:" -ForegroundColor Yellow
    Write-Host $response.access_token -ForegroundColor White
    Write-Host ""
    Write-Host "Informations du staff:" -ForegroundColor Yellow
    $response.staff | ConvertTo-Json -Depth 3 | Write-Host
    
    # Sauvegarder le token dans un fichier pour les tests suivants
    $response.access_token | Out-File -FilePath "pharmacien-token.txt" -Encoding utf8
    Write-Host ""
    Write-Host "✅ Token sauvegardé dans pharmacien-token.txt" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur de connexion" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host $_.ErrorDetails.Message -ForegroundColor Red
    }
}

