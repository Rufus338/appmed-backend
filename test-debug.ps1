# Script de test avec debug complet
$ErrorActionPreference = "Continue"
$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

$headers = @{
    "Content-Type" = "application/json"
    "X-Device-Fingerprint" = "test-fingerprint-123"
    "X-Session-ID" = "test-session-456"
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS ENDPOINTS API - DEBUG COMPLET" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ETAPE 1: CONNEXION
Write-Host "ETAPE 1: Connexion" -ForegroundColor Yellow
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json
$loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -Headers $headers -Body $loginBody
$tempToken = $loginResponse.data.tempToken
$membershipId = $loginResponse.data.availableStructures[0].membershipId
Write-Host "OK" -ForegroundColor Green
Write-Host ""

# ETAPE 2: SELECTION STRUCTURE
Write-Host "ETAPE 2: Selection structure" -ForegroundColor Yellow
$selectBody = @{ tempToken = $tempToken; membershipId = $membershipId } | ConvertTo-Json
$selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" -Method Post -Headers $headers -Body $selectBody
$accessToken = $selectResponse.data.accessToken
$authHeaders = $headers.Clone()
$authHeaders["Authorization"] = "Bearer $accessToken"
Write-Host "OK" -ForegroundColor Green
Write-Host ""

# TEST P1: GET /api/patients
Write-Host "TEST P1: GET /api/patients" -ForegroundColor Yellow
try {
    $patients = Invoke-RestMethod -Uri "$baseUrl/patients?page=1&limit=10" -Method Get -Headers $authHeaders
    Write-Host "Status: 200 OK" -ForegroundColor Green
    Write-Host "Reponse complete:" -ForegroundColor Cyan
    $patients | ConvertTo-Json -Depth 10
}
catch {
    Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
}
Write-Host ""

# TEST P3: POST /api/patients
Write-Host "TEST P3: POST /api/patients" -ForegroundColor Yellow
$newPatient = @{
    firstName = "Jean"
    lastName = "Dupont"
    dateOfBirth = "1990-01-15"
    gender = "male"
    phone = "+243123456789"
    address = "Kinshasa, RDC"
} | ConvertTo-Json

try {
    $created = Invoke-RestMethod -Uri "$baseUrl/patients" -Method Post -Headers $authHeaders -Body $newPatient
    Write-Host "Status: 201 Created" -ForegroundColor Green
    Write-Host "Reponse complete:" -ForegroundColor Cyan
    $created | ConvertTo-Json -Depth 10
}
catch {
    Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
    }
}
