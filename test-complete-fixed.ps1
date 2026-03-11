# Script de test complet avec extraction correcte des IDs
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
Write-Host "TESTS ENDPOINTS API - AUDIT COMPLET" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ETAPE 1: CONNEXION
Write-Host "ETAPE 1: Connexion" -ForegroundColor Yellow
try {
    $loginBody = @{ email = $email; password = $password } | ConvertTo-Json
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -Headers $headers -Body $loginBody
    $tempToken = $loginResponse.data.tempToken
    $membershipId = $loginResponse.data.availableStructures[0].membershipId
    Write-Host "OK - Structure: $($loginResponse.data.availableStructures[0].structureName)" -ForegroundColor Green
    Write-Host ""
}
catch {
    Write-Host "Erreur connexion: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ETAPE 2: SELECTION STRUCTURE
Write-Host "ETAPE 2: Selection structure" -ForegroundColor Yellow
try {
    $selectBody = @{ tempToken = $tempToken; membershipId = $membershipId } | ConvertTo-Json
    $selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" -Method Post -Headers $headers -Body $selectBody
    $accessToken = $selectResponse.data.accessToken
    $authHeaders = $headers.Clone()
    $authHeaders["Authorization"] = "Bearer $accessToken"
    Write-Host "OK - Token recu" -ForegroundColor Green
    Write-Host ""
}
catch {
    Write-Host "Erreur selection: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# TEST P1: GET /api/patients
Write-Host "TEST P1: GET /api/patients?page=1&limit=10" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$baseUrl/patients?page=1&limit=10" -Method Get -Headers $authHeaders -UseBasicParsing
    $content = $response.Content | ConvertFrom-Json
    Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
    Write-Host "Total: $($content.data.total)" -ForegroundColor Cyan
    Write-Host "Page: $($content.data.page)" -ForegroundColor Cyan
    Write-Host "Limit: $($content.data.limit)" -ForegroundColor Cyan
    Write-Host "Patients trouves: $($content.data.data.Count)" -ForegroundColor Cyan
    if ($content.data.total -eq 0) {
        Write-Host "Table patient vide" -ForegroundColor Yellow
    }
}
catch {
    Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
}
Write-Host ""

# TEST P2: GET /api/patients/:id
Write-Host "TEST P2: GET /api/patients/36" -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$baseUrl/patients/36" -Method Get -Headers $authHeaders -UseBasicParsing
    $content = $response.Content | ConvertFrom-Json
    Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
    Write-Host "Patient: $($content.data.data.firstName) $($content.data.data.lastName)" -ForegroundColor Cyan
}
catch {
    if ($_.Exception.Response.StatusCode.value__ -eq 404) {
        Write-Host "Status: 404 Not Found" -ForegroundColor Yellow
    }
    else {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    }
}
Write-Host ""

# TEST P3: POST /api/patients
Write-Host "TEST P3: POST /api/patients (Creer patient)" -ForegroundColor Yellow
$newPatient = @{
    firstName = "Test"
    lastName = "Patient"
    dateOfBirth = "1995-05-20"
    gender = "male"
    phone = "+243900000000"
    address = "Lubumbashi, RDC"
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$baseUrl/patients" -Method Post -Headers $authHeaders -Body ([System.Text.Encoding]::UTF8.GetBytes($newPatient)) -UseBasicParsing
    $content = $response.Content | ConvertFrom-Json
    Write-Host "Status: $($response.StatusCode)" -ForegroundColor Green
    $patientId = $content.data.data.id
    Write-Host "Patient ID: $patientId" -ForegroundColor Cyan
    Write-Host "Nom: $($content.data.data.firstName) $($content.data.data.lastName)" -ForegroundColor Cyan
    Write-Host "User ID: $($content.data.data.userId)" -ForegroundColor Cyan
    Write-Host ""
    
    # TEST P4: PATCH /api/patients/:id
    Write-Host "TEST P4: PATCH /api/patients/$patientId" -ForegroundColor Yellow
    $update = @{ phone = "+243987654321"; address = "Kinshasa, RDC" } | ConvertTo-Json
    try {
        $updateResponse = Invoke-WebRequest -Uri "$baseUrl/patients/$patientId" -Method Patch -Headers $authHeaders -Body ([System.Text.Encoding]::UTF8.GetBytes($update)) -UseBasicParsing
        $updateContent = $updateResponse.Content | ConvertFrom-Json
        Write-Host "Status: $($updateResponse.StatusCode)" -ForegroundColor Green
        Write-Host "Phone: $($updateContent.data.data.phone)" -ForegroundColor Cyan
        Write-Host "Address: $($updateContent.data.data.address)" -ForegroundColor Cyan
    }
    catch {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.Exception.Response) {
            $statusCode = $_.Exception.Response.StatusCode.value__
            Write-Host "Status Code: $statusCode" -ForegroundColor Red
        }
    }
    Write-Host ""
    
    # TEST P5: GET /api/patients/:id (Verifier modification)
    Write-Host "TEST P5: GET /api/patients/$patientId (Verifier modification)" -ForegroundColor Yellow
    try {
        $verifyResponse = Invoke-WebRequest -Uri "$baseUrl/patients/$patientId" -Method Get -Headers $authHeaders -UseBasicParsing
        $verifyContent = $verifyResponse.Content | ConvertFrom-Json
        Write-Host "Status: $($verifyResponse.StatusCode)" -ForegroundColor Green
        Write-Host "Phone verifie: $($verifyContent.data.data.phone)" -ForegroundColor Cyan
        Write-Host "Address verifie: $($verifyContent.data.data.address)" -ForegroundColor Cyan
    }
    catch {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
    
    # TEST P6: DELETE /api/patients/:id
    Write-Host "TEST P6: DELETE /api/patients/$patientId" -ForegroundColor Yellow
    try {
        $deleteResponse = Invoke-WebRequest -Uri "$baseUrl/patients/$patientId" -Method Delete -Headers $authHeaders -UseBasicParsing
        $deleteContent = $deleteResponse.Content | ConvertFrom-Json
        Write-Host "Status: $($deleteResponse.StatusCode)" -ForegroundColor Green
        Write-Host "Patient supprime" -ForegroundColor Cyan
        if ($deleteContent.data) {
            Write-Host "Reponse: $($deleteContent.data | ConvertTo-Json -Depth 3)" -ForegroundColor Gray
        }
    }
    catch {
        Write-Host "Erreur: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.Exception.Response) {
            $statusCode = $_.Exception.Response.StatusCode.value__
            Write-Host "Status Code: $statusCode" -ForegroundColor Red
            try {
                $stream = $_.Exception.Response.GetResponseStream()
                $reader = New-Object System.IO.StreamReader($stream)
                $responseBody = $reader.ReadToEnd()
                Write-Host "Reponse: $responseBody" -ForegroundColor Red
            }
            catch {
                Write-Host "Impossible de lire la reponse" -ForegroundColor Yellow
            }
        }
    }
}
catch {
    Write-Host "Erreur creation: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status Code: $statusCode" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS TERMINES" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
