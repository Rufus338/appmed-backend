# Vérification rapide que le backend utilise bien 30 secondes
$baseUrl = "http://localhost:3000/api"
$email = "admin.local2@hopital-central.com"
$password = "Admin123!"

Write-Host "🔍 VÉRIFICATION CONFIGURATION 30 SECONDES" -ForegroundColor Cyan
Write-Host "==========================================`n" -ForegroundColor Cyan

$body = @{
    email = $email
    password = $password
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" `
        -Method Post `
        -ContentType "application/json" `
        -Body $body
    
    $expiresIn = $response.data.expires_in
    $token = $response.data.access_token
    
    Write-Host "✅ Login réussi" -ForegroundColor Green
    Write-Host "   expires_in: $expiresIn secondes" -ForegroundColor White
    
    if ($expiresIn -eq 30) {
        Write-Host "`n✅ CONFIGURATION CORRECTE : Token expire dans 30 secondes !" -ForegroundColor Green
    } elseif ($expiresIn -eq 3600) {
        Write-Host "`n⚠️  ATTENTION : Token expire dans 3600s (1h)" -ForegroundColor Yellow
        Write-Host "   Le backend utilise la configuration standard (pas 30s)" -ForegroundColor Yellow
        Write-Host "   Redémarrez avec start-with-30s-token.ps1" -ForegroundColor White
    } else {
        Write-Host "`n⚠️  ATTENTION : Token expire dans $expiresIn secondes" -ForegroundColor Yellow
    }
    
    # Décoder le token pour voir exp
    $parts = $token.Split(".")
    if ($parts.Length -ge 2) {
        $payload = $parts[1]
        while ($payload.Length % 4 -ne 0) { $payload += "=" }
        $bytes = [Convert]::FromBase64String($payload)
        $json = [System.Text.Encoding]::UTF8.GetString($bytes)
        $obj = $json | ConvertFrom-Json
        
        $iat = [DateTimeOffset]::FromUnixTimeSeconds($obj.iat).LocalDateTime
        $exp = [DateTimeOffset]::FromUnixTimeSeconds($obj.exp).LocalDateTime
        
        Write-Host "`n📅 Détails du token:" -ForegroundColor Cyan
        Write-Host "   Émis à    : $iat" -ForegroundColor Gray
        Write-Host "   Expire à  : $exp" -ForegroundColor Gray
        Write-Host "   Durée     : $($obj.exp - $obj.iat) secondes" -ForegroundColor Gray
    }
    
} catch {
    Write-Host "❌ Erreur: $_" -ForegroundColor Red
}

Write-Host ""
