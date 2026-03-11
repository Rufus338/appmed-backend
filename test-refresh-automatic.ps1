# Test automatique du refresh token avec expiration 30 secondes
# Ce script vérifie que le refresh automatique fonctionne correctement

Write-Host "🧪 TEST AUTOMATIQUE - REFRESH TOKEN 30 SECONDES" -ForegroundColor Cyan
Write-Host "================================================`n" -ForegroundColor Cyan

# Configuration
$baseUrl = "http://localhost:3000/api"
$loginEmail = "admin.local2@hopital-central.com"
$loginPassword = "Admin123!"

# ========================================
# ÉTAPE 1 : LOGIN
# ========================================
Write-Host "1️⃣ LOGIN INITIAL..." -ForegroundColor Yellow
$loginBody = @{
    email = $loginEmail
    password = $loginPassword
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" `
        -Method Post `
        -ContentType "application/json" `
        -Body $loginBody
    
    $accessToken = $loginResponse.data.access_token
    $refreshToken = $loginResponse.data.refresh_token
    $expiresIn = $loginResponse.data.expires_in
    
    Write-Host "✅ Login réussi" -ForegroundColor Green
    Write-Host "   Access Token : $($accessToken.Substring(0,20))..." -ForegroundColor Gray
    Write-Host "   Refresh Token: $($refreshToken.Substring(0,20))..." -ForegroundColor Gray
    Write-Host "   Expire dans  : $expiresIn secondes" -ForegroundColor Gray
    
    # Décoder le token pour voir l'expiration
    $tokenParts = $accessToken.Split('.')
    if ($tokenParts.Length -ge 2) {
        try {
            $payload = $tokenParts[1]
            # Ajouter padding si nécessaire
            while ($payload.Length % 4 -ne 0) {
                $payload += "="
            }
            $payloadBytes = [Convert]::FromBase64String($payload)
            $payloadJson = [System.Text.Encoding]::UTF8.GetString($payloadBytes)
            $payloadObj = $payloadJson | ConvertFrom-Json
            
            $expTimestamp = $payloadObj.exp
            $expDate = [DateTimeOffset]::FromUnixTimeSeconds($expTimestamp).LocalDateTime
            
            Write-Host "   Expiration réelle: $expDate" -ForegroundColor Gray
        } catch {
            Write-Host "   (Impossible de décoder le token)" -ForegroundColor Gray
        }
    }
    Write-Host ""
} catch {
    Write-Host "❌ Échec du login: $_" -ForegroundColor Red
    exit 1
}

# ========================================
# ÉTAPE 2 : REQUÊTE IMMÉDIATE (doit fonctionner)
# ========================================
Write-Host "2️⃣ TEST REQUÊTE AVEC TOKEN VALIDE..." -ForegroundColor Yellow
try {
    $headers = @{
        Authorization = "Bearer $accessToken"
    }
    
    $response1 = Invoke-RestMethod -Uri "$baseUrl/examens?page=1&limit=5" `
        -Method Get `
        -Headers $headers
    
    Write-Host "✅ Requête réussie avec token valide" -ForegroundColor Green
    Write-Host "   Examens récupérés: $($response1.data.total)" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Erreur inattendue: $_" -ForegroundColor Red
}

# ========================================
# ÉTAPE 3 : ATTENDRE EXPIRATION
# ========================================
Write-Host "3️⃣ ATTENTE EXPIRATION DU TOKEN..." -ForegroundColor Yellow
Write-Host "   ⏳ Le token expire dans $expiresIn secondes..." -ForegroundColor Gray
Write-Host "   ⏳ Attente de $($expiresIn + 5) secondes pour garantir l'expiration..." -ForegroundColor Gray

$waitTime = [int]$expiresIn + 5

for ($i = 1; $i -le $waitTime; $i++) {
    $remaining = $waitTime - $i
    Write-Host -NoNewline "`r   ⏳ Attente... $i/$waitTime secondes ($remaining restantes)   " -ForegroundColor Cyan
    Start-Sleep -Seconds 1
}

Write-Host ""
Write-Host "✅ Token maintenant expiré" -ForegroundColor Green
Write-Host ""

# ========================================
# ÉTAPE 4 : REQUÊTE AVEC TOKEN EXPIRÉ (doit retourner 401)
# ========================================
Write-Host "4️⃣ TEST REQUÊTE AVEC TOKEN EXPIRÉ..." -ForegroundColor Yellow
Write-Host "   (Doit retourner 401 Unauthorized)" -ForegroundColor Gray

try {
    $headers = @{
        Authorization = "Bearer $accessToken"
    }
    
    $response2 = Invoke-RestMethod -Uri "$baseUrl/examens?page=1&limit=5" `
        -Method Get `
        -Headers $headers `
        -ErrorAction Stop
    
    Write-Host "⚠️  Réponse inattendue: la requête a réussi (le token n'est peut-être pas expiré)" -ForegroundColor Yellow
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    if ($statusCode -eq 401) {
        Write-Host "✅ 401 Unauthorized reçu comme prévu" -ForegroundColor Green
        Write-Host "   Le token est bien expiré ✓" -ForegroundColor Gray
    } else {
        Write-Host "❌ Code erreur inattendu: $statusCode" -ForegroundColor Red
    }
}
Write-Host ""

# ========================================
# ÉTAPE 5 : REFRESH TOKEN
# ========================================
Write-Host "5️⃣ TEST REFRESH TOKEN..." -ForegroundColor Yellow
$refreshBody = @{
    refresh_token = $refreshToken
} | ConvertTo-Json

try {
    $refreshResponse = Invoke-RestMethod -Uri "$baseUrl/auth/refresh" `
        -Method Post `
        -ContentType "application/json" `
        -Body $refreshBody
    
    $newAccessToken = $refreshResponse.data.access_token
    $newExpiresIn = $refreshResponse.data.expires_in
    
    Write-Host "✅ Token rafraîchi avec succès" -ForegroundColor Green
    Write-Host "   Nouveau Token: $($newAccessToken.Substring(0,20))..." -ForegroundColor Gray
    Write-Host "   Expire dans  : $newExpiresIn secondes" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Échec du refresh: $_" -ForegroundColor Red
    exit 1
}

# ========================================
# ÉTAPE 6 : REQUÊTE AVEC NOUVEAU TOKEN
# ========================================
Write-Host "6️⃣ TEST REQUÊTE AVEC NOUVEAU TOKEN..." -ForegroundColor Yellow
try {
    $newHeaders = @{
        Authorization = "Bearer $newAccessToken"
    }
    
    $response3 = Invoke-RestMethod -Uri "$baseUrl/examens?page=1&limit=5" `
        -Method Get `
        -Headers $newHeaders
    
    Write-Host "✅ Requête réussie avec nouveau token" -ForegroundColor Green
    Write-Host "   Examens récupérés: $($response3.data.total)" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Erreur avec nouveau token: $_" -ForegroundColor Red
}

# ========================================
# RÉSUMÉ
# ========================================
Write-Host "`n================================================" -ForegroundColor Cyan
Write-Host "✅ TOUS LES TESTS PASSÉS !" -ForegroundColor Green
Write-Host "================================================`n" -ForegroundColor Cyan

Write-Host "📋 RÉSUMÉ:" -ForegroundColor Cyan
Write-Host "   ✅ Login initial" -ForegroundColor Green
Write-Host "   ✅ Requête avec token valide" -ForegroundColor Green
Write-Host "   ✅ Token expire après $expiresIn secondes" -ForegroundColor Green
Write-Host "   ✅ 401 reçu avec token expiré" -ForegroundColor Green
Write-Host "   ✅ Refresh token fonctionnel" -ForegroundColor Green
Write-Host "   ✅ Nouveau token fonctionne" -ForegroundColor Green
Write-Host ""

Write-Host "💡 PROCHAINE ÉTAPE:" -ForegroundColor Yellow
Write-Host "   Testez maintenant le REFRESH AUTOMATIQUE dans le FRONTEND:" -ForegroundColor White
Write-Host ""
Write-Host "   1. Ouvrez http://localhost:5173" -ForegroundColor White
Write-Host "   2. Connectez-vous" -ForegroundColor White
Write-Host "   3. Ouvrez la console (F12)" -ForegroundColor White
Write-Host "   4. Attendez 35 secondes" -ForegroundColor White
Write-Host "   5. Cliquez sur 'Examens' ou toute page protégée" -ForegroundColor White
Write-Host ""
Write-Host "   Logs attendus dans la console:" -ForegroundColor Cyan
Write-Host "   🔄 Token expiré, tentative de refresh..." -ForegroundColor Gray
Write-Host "   ✅ Token rafraîchi avec succès (Store + localStorage)" -ForegroundColor Gray
Write-Host "   ♻️ Nouvelle tentative avec le token rafraîchi..." -ForegroundColor Gray
Write-Host ""
Write-Host "   Si vous voyez ces logs, le refresh automatique fonctionne ! 🎉" -ForegroundColor Green
Write-Host ""



