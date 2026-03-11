# Script de test Signup
$baseUrl = "http://localhost:3000"

Write-Host "==================================" -ForegroundColor Cyan
Write-Host "TEST 1: SIGNUP" -ForegroundColor Cyan
Write-Host "==================================" -ForegroundColor Cyan

$signupBody = @{
    email = "rufusmutombo@gmail.com"
    password = "TestSecure123@"
    username = "dr_rufus"
    legalName = "Hôpital Central de Kinshasa"
    registrationNumber = "REG-2024-HCK-001"
    structureType = "HOSPITAL"
    legalForm = "ASSOCIATION"
    address = "Avenue de la Libération, Kinshasa"
    phone = "+243900000000"
    country = "CD"
    city = "Kinshasa"
} | ConvertTo-Json

try {
    Write-Host "`nEnvoi de la requête signup..." -ForegroundColor Yellow
    $response = Invoke-RestMethod -Uri "$baseUrl/auth/signup" -Method Post -Body $signupBody -ContentType 'application/json'
    
    Write-Host "`n✅ SUCCÈS - Compte créé !" -ForegroundColor Green
    Write-Host "`nRéponse:" -ForegroundColor White
    $response | ConvertTo-Json -Depth 10 | Write-Host
    
    Write-Host "`n📧 Vérifiez votre email: rufusmutombo@gmail.com" -ForegroundColor Cyan
    Write-Host "Vous devriez recevoir un email de vérification avec un design bleu AppMed" -ForegroundColor Cyan
    
} catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "`n❌ ERREUR - Status: $statusCode" -ForegroundColor Red
    
    try {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errorBody = $reader.ReadToEnd() | ConvertFrom-Json
        Write-Host "`nDétails de l'erreur:" -ForegroundColor Yellow
        $errorBody | ConvertTo-Json -Depth 10 | Write-Host
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
    }
}

Write-Host "`n==================================" -ForegroundColor Cyan

