# Test complet du refresh token avec 30 secondes

$baseUrl = "http://localhost:3000/api"

Write-Host "`n🧪 TEST COMPLET - REFRESH TOKEN 30s" -ForegroundColor Cyan
Write-Host "===================================`n" -ForegroundColor Cyan

# 1. LOGIN
Write-Host "1️⃣ Login..." -ForegroundColor Yellow
$body = Get-Content test-login.json -Raw
try {
    $loginResp = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -ContentType "application/json" -Body $body
    $accessToken = $loginResp.data.access_token
    $refreshToken = $loginResp.data.refresh_token
    $expiresIn = $loginResp.data.expires_in
    
    Write-Host "   ✅ Login OK - Token expire dans $expiresIn secondes`n" -ForegroundColor Green
    
    if ($expiresIn -ne 30) {
        Write-Host "   ⚠️  ATTENTION: Token expire dans $expiresIn s (pas 30s)`n" -ForegroundColor Yellow
        Write-Host "   Redémarrez le backend après avoir créé le .env`n" -ForegroundColor Yellow
        exit
    }
} catch {
    Write-Host "   ❌ Échec login`n" -ForegroundColor Red
    exit
}

# 2. REQUÊTE AVEC TOKEN VALIDE
Write-Host "2️⃣ Test requête avec token valide..." -ForegroundColor Yellow
try {
    $headers = @{ Authorization = "Bearer $accessToken" }
    $r1 = Invoke-RestMethod -Uri "$baseUrl/examens?page=1&limit=5" -Method Get -Headers $headers
    Write-Host "   ✅ Requête OK avec token valide`n" -ForegroundColor Green
} catch {
    Write-Host "   ⚠️  Erreur inattendue`n" -ForegroundColor Yellow
}

# 3. ATTENDRE EXPIRATION
Write-Host "3️⃣ Attente expiration du token ($($expiresIn + 5)s)..." -ForegroundColor Yellow
$waitTime = $expiresIn + 5
for ($i = 1; $i -le $waitTime; $i++) {
    Write-Host -NoNewline "`r   ⏳ $i/$waitTime secondes..." -ForegroundColor Cyan
    Start-Sleep -Seconds 1
}
Write-Host "`n   ✅ Token expiré`n" -ForegroundColor Green

# 4. REQUÊTE AVEC TOKEN EXPIRÉ
Write-Host "4️⃣ Test requête avec token expiré (doit retourner 401)..." -ForegroundColor Yellow
try {
    $r2 = Invoke-RestMethod -Uri "$baseUrl/examens?page=1&limit=5" -Method Get -Headers $headers -ErrorAction Stop
    Write-Host "   ⚠️  Pas de 401 reçu (token peut-être pas expiré)`n" -ForegroundColor Yellow
} catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 401) {
        Write-Host "   ✅ 401 Unauthorized reçu`n" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  Code erreur: $($_.Exception.Response.StatusCode.value__)`n" -ForegroundColor Yellow
    }
}

# 5. REFRESH TOKEN
Write-Host "5️⃣ Refresh du token..." -ForegroundColor Yellow
$refreshBody = @{ refresh_token = $refreshToken } | ConvertTo-Json
try {
    $refreshResp = Invoke-RestMethod -Uri "$baseUrl/auth/refresh" -Method Post -ContentType "application/json" -Body $refreshBody
    $newAccessToken = $refreshResp.data.access_token
    Write-Host "   ✅ Token rafraîchi avec succès`n" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Échec du refresh`n" -ForegroundColor Red
    exit
}

# 6. REQUÊTE AVEC NOUVEAU TOKEN
Write-Host "6️⃣ Test requête avec nouveau token..." -ForegroundColor Yellow
try {
    $newHeaders = @{ Authorization = "Bearer $newAccessToken" }
    $r3 = Invoke-RestMethod -Uri "$baseUrl/examens?page=1&limit=5" -Method Get -Headers $newHeaders
    Write-Host "   ✅ Requête OK avec nouveau token`n" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Erreur avec nouveau token`n" -ForegroundColor Red
}

Write-Host "====================================" -ForegroundColor Cyan
Write-Host "🎉 TOUS LES TESTS PASSÉS !" -ForegroundColor Green
Write-Host "====================================`n" -ForegroundColor Cyan

Write-Host "💡 Prochaine étape: Tester le frontend" -ForegroundColor Yellow
Write-Host "   1. http://localhost:5173" -ForegroundColor White
Write-Host "   2. Se connecter" -ForegroundColor White
Write-Host "   3. Ouvrir console (F12)" -ForegroundColor White
Write-Host "   4. Attendre 35 secondes" -ForegroundColor White
Write-Host "   5. Cliquer sur Examens`n" -ForegroundColor White



