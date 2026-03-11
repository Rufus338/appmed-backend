# Script de test des endpoints API
# Usage: .\test-endpoints.ps1

$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

# Headers communs
$headers = @{
    "Content-Type" = "application/json"
    "X-Device-Fingerprint" = "test-fingerprint-123"
    "X-Session-ID" = "test-session-456"
}

Write-Host "🧪 TESTS ENDPOINTS API - AUDIT COMPLET" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ========================================
# ÉTAPE 1: CONNEXION
# ========================================
Write-Host "📋 ÉTAPE 1: Connexion via unified-login" -ForegroundColor Yellow
Write-Host ""

$loginBody = @{
    email = $email
    password = $password
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" `
        -Method Post `
        -Headers $headers `
        -Body $loginBody `
        -ErrorAction Stop

    Write-Host "✅ Connexion réussie!" -ForegroundColor Green
    Write-Host "Réponse:" -ForegroundColor Gray
    $loginResponse | ConvertTo-Json -Depth 5 | Write-Host

    # Extraire le token
    $accessToken = $null
    $tempToken = $null
    $availableStructures = $null
    $membershipId = $null

    if ($loginResponse.access_token) {
        $accessToken = $loginResponse.access_token
        Write-Host "✅ Token direct reçu (structure unique)" -ForegroundColor Green
    }
    elseif ($loginResponse.tempToken) {
        $tempToken = $loginResponse.tempToken
        $availableStructures = $loginResponse.availableStructures
        Write-Host "✅ TempToken reçu (structures multiples)" -ForegroundColor Green
        Write-Host "Structures disponibles:" -ForegroundColor Gray
        $availableStructures | ConvertTo-Json -Depth 3 | Write-Host
        
        # Sélectionner la première structure
        if ($availableStructures -and $availableStructures.Count -gt 0) {
            $membershipId = $availableStructures[0].membershipId
            Write-Host "Sélection de la structure: $($availableStructures[0].structureName)" -ForegroundColor Cyan
        }
    }

    # ========================================
    # ÉTAPE 2: SÉLECTION DE STRUCTURE (si nécessaire)
    # ========================================
    if ($tempToken -and $membershipId) {
        Write-Host ""
        Write-Host "📋 ÉTAPE 2: Sélection de structure" -ForegroundColor Yellow
        Write-Host ""

        $selectBody = @{
            tempToken = $tempToken
            membershipId = $membershipId
        } | ConvertTo-Json

        try {
            $selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" `
                -Method Post `
                -Headers $headers `
                -Body $selectBody `
                -ErrorAction Stop

            Write-Host "✅ Structure sélectionnée!" -ForegroundColor Green
            $accessToken = $selectResponse.accessToken
            Write-Host "Token final reçu" -ForegroundColor Green
        }
        catch {
            Write-Host "❌ Erreur lors de la sélection de structure:" -ForegroundColor Red
            Write-Host $_.Exception.Message -ForegroundColor Red
            exit 1
        }
    }

    if (-not $accessToken) {
        Write-Host "❌ Aucun token d'accès disponible" -ForegroundColor Red
        exit 1
    }

    # Headers avec token
    $authHeaders = $headers.Clone()
    $authHeaders["Authorization"] = "Bearer $accessToken"

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "🔹 MODULE PATIENT - TESTS" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    # ========================================
    # TEST P1: GET /api/patients (Liste)
    # ========================================
    Write-Host "📋 TEST P1: GET /api/patients (Liste paginée)" -ForegroundColor Yellow
    try {
        $patientsResponse = Invoke-RestMethod -Uri "$baseUrl/patients?page=1&limit=10" `
            -Method Get `
            -Headers $authHeaders `
            -ErrorAction Stop

        Write-Host "✅ Status: 200 OK" -ForegroundColor Green
        Write-Host "Réponse:" -ForegroundColor Gray
        $patientsResponse | ConvertTo-Json -Depth 5 | Write-Host
        
        if ($patientsResponse.total -eq 0) {
            Write-Host "ℹ️  Table patient vide (comportement attendu)" -ForegroundColor Cyan
        }
    }
    catch {
        Write-Host "❌ Erreur:" -ForegroundColor Red
        Write-Host "Status: $($_.Exception.Response.StatusCode.value__)" -ForegroundColor Red
        if ($_.Exception.Response) {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "Réponse: $responseBody" -ForegroundColor Red
        }
    }

    Write-Host ""

    # ========================================
    # TEST P2: GET /api/patients/:id (Détails)
    # ========================================
    Write-Host "📋 TEST P2: GET /api/patients/1 (Détails patient)" -ForegroundColor Yellow
    try {
        $patientResponse = Invoke-RestMethod -Uri "$baseUrl/patients/1" `
            -Method Get `
            -Headers $authHeaders `
            -ErrorAction Stop

        Write-Host "✅ Status: 200 OK" -ForegroundColor Green
        Write-Host "Réponse:" -ForegroundColor Gray
        $patientResponse | ConvertTo-Json -Depth 5 | Write-Host
    }
    catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        if ($statusCode -eq 404) {
            Write-Host "✅ Status: 404 Not Found (comportement attendu - table vide)" -ForegroundColor Yellow
        }
        else {
            Write-Host "❌ Erreur:" -ForegroundColor Red
            Write-Host "Status: $statusCode" -ForegroundColor Red
            if ($_.Exception.Response) {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $responseBody = $reader.ReadToEnd()
                Write-Host "Réponse: $responseBody" -ForegroundColor Red
            }
        }
    }

    Write-Host ""

    # ========================================
    # TEST P3: POST /api/patients (Créer)
    # ========================================
    Write-Host "📋 TEST P3: POST /api/patients (Créer patient)" -ForegroundColor Yellow
    
    $newPatient = @{
        firstName = "Jean"
        lastName = "Dupont"
        dateOfBirth = "1990-01-15"
        gender = "M"
        phone = "+243123456789"
        address = "Kinshasa, RDC"
    } | ConvertTo-Json

    try {
        $createResponse = Invoke-RestMethod -Uri "$baseUrl/patients" `
            -Method Post `
            -Headers $authHeaders `
            -Body $newPatient `
            -ErrorAction Stop

        Write-Host "✅ Status: 201 Created" -ForegroundColor Green
        Write-Host "Patient créé:" -ForegroundColor Gray
        $createResponse | ConvertTo-Json -Depth 5 | Write-Host
        
        $createdPatientId = $createResponse.id
        Write-Host "✅ Patient ID: $createdPatientId" -ForegroundColor Green
    }
    catch {
        Write-Host "❌ Erreur lors de la création:" -ForegroundColor Red
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status: $statusCode" -ForegroundColor Red
        if ($_.Exception.Response) {
            $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
            $responseBody = $reader.ReadToEnd()
            Write-Host "Réponse: $responseBody" -ForegroundColor Red
        }
        $createdPatientId = $null
    }

    Write-Host ""

    # ========================================
    # TEST P4: PATCH /api/patients/:id (Modifier)
    # ========================================
    if ($createdPatientId) {
        Write-Host "📋 TEST P4: PATCH /api/patients/$createdPatientId (Modifier patient)" -ForegroundColor Yellow
        
        $updatePatient = @{
            phone = "+243987654321"
            address = "Lubumbashi, RDC"
        } | ConvertTo-Json

        try {
            $updateResponse = Invoke-RestMethod -Uri "$baseUrl/patients/$createdPatientId" `
                -Method Patch `
                -Headers $authHeaders `
                -Body $updatePatient `
                -ErrorAction Stop

            Write-Host "✅ Status: 200 OK" -ForegroundColor Green
            Write-Host "Patient modifié:" -ForegroundColor Gray
            $updateResponse | ConvertTo-Json -Depth 5 | Write-Host
        }
        catch {
            Write-Host "❌ Erreur lors de la modification:" -ForegroundColor Red
            $statusCode = $_.Exception.Response.StatusCode.value__
            Write-Host "Status: $statusCode" -ForegroundColor Red
            if ($_.Exception.Response) {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $responseBody = $reader.ReadToEnd()
                Write-Host "Réponse: $responseBody" -ForegroundColor Red
            }
        }

        Write-Host ""

        # ========================================
        # TEST P5: GET /api/patients/:id (Vérifier modification)
        # ========================================
        Write-Host "📋 TEST P5: GET /api/patients/$createdPatientId (Vérifier modification)" -ForegroundColor Yellow
        try {
            $verifyResponse = Invoke-RestMethod -Uri "$baseUrl/patients/$createdPatientId" `
                -Method Get `
                -Headers $authHeaders `
                -ErrorAction Stop

            Write-Host "✅ Status: 200 OK" -ForegroundColor Green
            Write-Host "Patient après modification:" -ForegroundColor Gray
            $verifyResponse | ConvertTo-Json -Depth 5 | Write-Host
        }
        catch {
            Write-Host "❌ Erreur:" -ForegroundColor Red
            $statusCode = $_.Exception.Response.StatusCode.value__
            Write-Host "Status: $statusCode" -ForegroundColor Red
        }

        Write-Host ""

        # ========================================
        # TEST P6: DELETE /api/patients/:id (Supprimer)
        # ========================================
        Write-Host "📋 TEST P6: DELETE /api/patients/$createdPatientId (Supprimer patient)" -ForegroundColor Yellow
        try {
            $deleteResponse = Invoke-RestMethod -Uri "$baseUrl/patients/$createdPatientId" `
                -Method Delete `
                -Headers $authHeaders `
                -ErrorAction Stop

            Write-Host "✅ Status: 200 OK" -ForegroundColor Green
            Write-Host "Réponse:" -ForegroundColor Gray
            $deleteResponse | ConvertTo-Json -Depth 5 | Write-Host
        }
        catch {
            Write-Host "❌ Erreur lors de la suppression:" -ForegroundColor Red
            $statusCode = $_.Exception.Response.StatusCode.value__
            Write-Host "Status: $statusCode" -ForegroundColor Red
            if ($_.Exception.Response) {
                $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
                $responseBody = $reader.ReadToEnd()
                Write-Host "Réponse: $responseBody" -ForegroundColor Red
            }
        }
    }
    else {
        Write-Host "⚠️  Test P4, P5, P6 ignorés (patient non créé)" -ForegroundColor Yellow
    }

    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "✅ TESTS TERMINÉS" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Cyan

}
catch {
    Write-Host "❌ Erreur lors de la connexion:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.Exception.Response) {
        $statusCode = $_.Exception.Response.StatusCode.value__
        Write-Host "Status: $statusCode" -ForegroundColor Red
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $responseBody = $reader.ReadToEnd()
        Write-Host "Réponse: $responseBody" -ForegroundColor Red
    }
    exit 1
}
