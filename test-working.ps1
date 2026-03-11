# Script de test fonctionnel
$ErrorActionPreference = "Stop"
$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

$headers = @{
    "Content-Type" = "application/json"
    "X-Device-Fingerprint" = "test-fingerprint-123"
    "X-Session-ID" = "test-session-456"
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS ENDPOINTS API - AUDIT COMPLET" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ETAPE 1: CONNEXION
Write-Host "ETAPE 1: Connexion" -ForegroundColor Yellow
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json
$loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -Headers $headers -Body $loginBody
$tempToken = $loginResponse.data.tempToken
$membershipId = $loginResponse.data.availableStructures[0].membershipId
Write-Host "OK - Structure: $($loginResponse.data.availableStructures[0].structureName)" -ForegroundColor Green
Write-Host ""

# ETAPE 2: SELECTION STRUCTURE
Write-Host "ETAPE 2: Selection structure" -ForegroundColor Yellow
$selectBody = @{ tempToken = $tempToken; membershipId = $membershipId } | ConvertTo-Json
$selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" -Method Post -Headers $headers -Body $selectBody
$accessToken = $selectResponse.data.accessToken
$authHeaders = $headers.Clone()
$authHeaders["Authorization"] = "Bearer $accessToken"
Write-Host "OK - Token recu" -ForegroundColor Green
Write-Host ""

# TEST P1: GET /api/patients
Write-Host "TEST P1: GET /api/patients?page=1&limit=10" -ForegroundColor Yellow
try {
    $patients = Invoke-RestMethod -Uri "$baseUrl/patients?page=1&limit=10" -Method Get -Headers $authHeaders
    Write-Host "Status: 200 OK" -ForegroundColor Green
    Write-Host "Total: $($patients.total)" -ForegroundColor Cyan
    Write-Host "Page: $($patients.page)" -ForegroundColor Cyan
    Write-Host "Limit: $($patients.limit)" -ForegroundColor Cyan
    Write-Host "Data count: $($patients.data.Count)" -ForegroundColor Cyan
    if ($patients.total -eq 0) {
        Write-Host "Table patient vide (comportement attendu)" -ForegroundColor Yellow
    }
}
catch {
    Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
    }
}
Write-Host ""

# TEST P2: GET /api/patients/:id
Write-Host "TEST P2: GET /api/patients/1" -ForegroundColor Yellow
try {
    $patient = Invoke-RestMethod -Uri "$baseUrl/patients/1" -Method Get -Headers $authHeaders
    Write-Host "Status: 200 OK" -ForegroundColor Green
    Write-Host "Patient trouve: $($patient.firstName) $($patient.lastName)" -ForegroundColor Cyan
}
catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 404) {
        Write-Host "Status: 404 Not Found (comportement attendu - table vide)" -ForegroundColor Yellow
    }
    else {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    }
}
Write-Host ""

# TEST P3: POST /api/patients
Write-Host "TEST P3: POST /api/patients (Creer patient)" -ForegroundColor Yellow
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
    $patientId = $created.data.id
    Write-Host "Patient ID: $patientId" -ForegroundColor Cyan
    Write-Host "Nom: $($created.data.firstName) $($created.data.lastName)" -ForegroundColor Cyan
    Write-Host "User ID: $($created.data.userId)" -ForegroundColor Cyan
    Write-Host ""
    
    # TEST P4: PATCH /api/patients/:id
    Write-Host "TEST P4: PATCH /api/patients/$patientId" -ForegroundColor Yellow
    $update = @{ phone = "+243987654321"; address = "Lubumbashi, RDC" } | ConvertTo-Json
    try {
        $updated = Invoke-RestMethod -Uri "$baseUrl/patients/$patientId" -Method Patch -Headers $authHeaders -Body $update
        Write-Host "Status: 200 OK" -ForegroundColor Green
        Write-Host "Phone: $($updated.data.phone)" -ForegroundColor Cyan
        Write-Host "Address: $($updated.data.address)" -ForegroundColor Cyan
    }
    catch {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    
    # TEST P5: DELETE /api/patients/:id
    Write-Host "TEST P5: DELETE /api/patients/$patientId" -ForegroundColor Yellow
    try {
        $deleted = Invoke-RestMethod -Uri "$baseUrl/patients/$patientId" -Method Delete -Headers $authHeaders
        Write-Host "Status: 200 OK" -ForegroundColor Green
        Write-Host "Patient supprime" -ForegroundColor Cyan
    }
    catch {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.Exception.Response) {
            $statusCode = $_.Exception.Response.StatusCode.value__
            Write-Host "Status Code: $statusCode" -ForegroundColor Red
        }
    }
}
catch {
    Write-Host "Erreur creation: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
        try {
            $stream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $responseBody = $reader.ReadToEnd()
            Write-Host "Reponse:" -ForegroundColor Red
            Write-Host $responseBody -ForegroundColor Red
        }
        catch {
            Write-Host "Impossible de lire la reponse d'erreur" -ForegroundColor Yellow
        }
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS TERMINES" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
