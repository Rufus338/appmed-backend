# Script de test complet des endpoints API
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
Write-Host "ETAPE 1: Connexion via unified-login" -ForegroundColor Yellow
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -Headers $headers -Body $loginBody
    Write-Host "Connexion reussie!" -ForegroundColor Green
    
    $tempToken = $loginResponse.data.tempToken
    $availableStructures = $loginResponse.data.availableStructures
    $membershipId = $availableStructures[0].membershipId
    
    Write-Host "Structure selectionnee: $($availableStructures[0].structureName)" -ForegroundColor Cyan
    Write-Host ""
    
    # ETAPE 2: SELECTION DE STRUCTURE
    Write-Host "ETAPE 2: Selection de structure" -ForegroundColor Yellow
    $selectBody = @{ tempToken = $tempToken; membershipId = $membershipId } | ConvertTo-Json
    $selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" -Method Post -Headers $headers -Body $selectBody
    $accessToken = $selectResponse.data.accessToken
    Write-Host "Token final recu!" -ForegroundColor Green
    Write-Host ""
    
    # Headers avec token
    $authHeaders = $headers.Clone()
    $authHeaders["Authorization"] = "Bearer $accessToken"
    
    # TEST P1: GET /api/patients
    Write-Host "TEST P1: GET /api/patients" -ForegroundColor Yellow
    try {
        $patients = Invoke-RestMethod -Uri "$baseUrl/patients?page=1&limit=10" -Method Get -Headers $authHeaders
        Write-Host "Status: 200 OK" -ForegroundColor Green
        Write-Host "Total: $($patients.total)" -ForegroundColor Cyan
        if ($patients.total -eq 0) {
            Write-Host "Table patient vide (comportement attendu)" -ForegroundColor Cyan
        }
    }
    catch {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    
    # TEST P2: GET /api/patients/:id
    Write-Host "TEST P2: GET /api/patients/1" -ForegroundColor Yellow
    try {
        $patient = Invoke-RestMethod -Uri "$baseUrl/patients/1" -Method Get -Headers $authHeaders
        Write-Host "Status: 200 OK" -ForegroundColor Green
    }
    catch {
        if ($_.Exception.Response.StatusCode.value__ -eq 404) {
            Write-Host "Status: 404 Not Found (comportement attendu)" -ForegroundColor Yellow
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
        gender = "M"
        phone = "+243123456789"
        address = "Kinshasa, RDC"
    } | ConvertTo-Json
    
    try {
        $created = Invoke-RestMethod -Uri "$baseUrl/patients" -Method Post -Headers $authHeaders -Body $newPatient
        Write-Host "Status: 201 Created" -ForegroundColor Green
        $patientId = $created.id
        Write-Host "Patient ID: $patientId" -ForegroundColor Green
        Write-Host ""
        
        # TEST P4: PATCH /api/patients/:id
        Write-Host "TEST P4: PATCH /api/patients/$patientId" -ForegroundColor Yellow
        $update = @{ phone = "+243987654321"; address = "Lubumbashi, RDC" } | ConvertTo-Json
        try {
            $updated = Invoke-RestMethod -Uri "$baseUrl/patients/$patientId" -Method Patch -Headers $authHeaders -Body $update
            Write-Host "Status: 200 OK" -ForegroundColor Green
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
        }
        catch {
            Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
        }
    }
    catch {
        Write-Host "Erreur creation: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.Exception.Response) {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "Reponse: $responseBody" -ForegroundColor Red
        }
    }
    
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "TESTS TERMINES" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Cyan
}
catch {
    Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}
