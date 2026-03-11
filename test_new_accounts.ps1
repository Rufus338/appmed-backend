# Test des nouveaux comptes créés

Write-Host "=== Test des nouveaux comptes ===" -ForegroundColor Green

# 1. Test du nouveau user (clinique@example.com)
Write-Host "`n1. Test du user clinique@example.com (structure 61):" -ForegroundColor Yellow
try {
    $loginUser = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/unified-login" -Method POST -Headers @{"Content-Type"="application/json"} -Body '{"email":"clinique@example.com","password":"Password123!"}' | ConvertFrom-Json
    Write-Host "✅ Login réussi - user_type: $($loginUser.data.user_type)" -ForegroundColor Green
    Write-Host "   User ID: $($loginUser.data.user.id)" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Erreur login user: $($_.Exception.Message)" -ForegroundColor Red
}

# 2. Test du nouveau staff (dr.nzuzi@example.com)
Write-Host "`n2. Test du staff dr.nzuzi@example.com (structure 61):" -ForegroundColor Yellow
try {
    $loginStaff = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/unified-login" -Method POST -Headers @{"Content-Type"="application/json"} -Body '{"email":"dr.nzuzi@example.com","password":"Password123!"}' | ConvertFrom-Json
    Write-Host "✅ Login réussi - user_type: $($loginStaff.data.user_type)" -ForegroundColor Green
    Write-Host "   Staff ID: $($loginStaff.data.staff.id)" -ForegroundColor Cyan
    Write-Host "   Structure ID: $($loginStaff.data.staff.structure.id)" -ForegroundColor Cyan
    
    # Test des patients pour ce staff
    $token = $loginStaff.data.access_token
    $patientsResponse = Invoke-WebRequest -Uri "http://localhost:3000/api/patients?limit=1" -Method GET -Headers @{"Authorization"="Bearer $token"} | ConvertFrom-Json
    Write-Host "   Patients: $($patientsResponse.data.total)" -ForegroundColor Cyan
} catch {
    Write-Host "❌ Erreur login staff: $($_.Exception.Message)" -ForegroundColor Red
}

# 3. Comparaison avec l'ancien staff (medecin@example.com)
Write-Host "`n3. Comparaison avec medecin@example.com (structure 27):" -ForegroundColor Yellow
try {
    $loginOldStaff = Invoke-WebRequest -Uri "http://localhost:3000/api/auth/unified-login" -Method POST -Headers @{"Content-Type"="application/json"} -Body '{"email":"medecin@example.com","password":"Password123!"}' | ConvertFrom-Json
    $tokenOld = $loginOldStaff.data.access_token
    $patientsOldResponse = Invoke-WebRequest -Uri "http://localhost:3000/api/patients?limit=1" -Method GET -Headers @{"Authorization"="Bearer $tokenOld"} | ConvertFrom-Json
    Write-Host "✅ Staff ancien - Patients: $($patientsOldResponse.data.total)" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur ancien staff: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host "`n=== Test terminé ===" -ForegroundColor Green 