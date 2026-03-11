# Vérification rapide configuration 30 secondes
$body = '{"email":"admin.local2@hopital-central.com","password":"Admin123!"}'

Write-Host "`n🔍 Vérification configuration..." -ForegroundColor Cyan

try {
    $r = Invoke-RestMethod -Uri "http://localhost:3000/api/auth/unified-login" -Method Post -ContentType "application/json" -Body $body
    $exp = $r.data.expires_in
    
    Write-Host "✅ Login OK" -ForegroundColor Green
    Write-Host "expires_in = $exp secondes`n" -ForegroundColor White
    
    if ($exp -eq 30) {
        Write-Host "✅ PARFAIT ! Token expire dans 30 secondes`n" -ForegroundColor Green
    } else {
        Write-Host "⚠️  Token expire dans $exp secondes (pas 30s)`n" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ Erreur login`n" -ForegroundColor Red
}



