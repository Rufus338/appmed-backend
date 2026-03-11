# Script de test complet pour Consultation, Hospitalization, Ordonnance, Examens, Followup
$ErrorActionPreference = "Stop"
$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

# IDs de test fournis
$patientId = 33
$consultationId = 61

$headers = @{
    "Content-Type" = "application/json"
    "X-Device-Fingerprint" = "test-fingerprint-123"
    "X-Session-ID" = "test-session-456"
}

$results = @{
    consultation = @{}
    hospitalization = @{}
    ordonnance = @{}
    examens = @{}
    followup = @{}
}

function Write-TestHeader {
    param([string]$Module, [string]$TestName)
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "$Module - $TestName" -ForegroundColor Yellow
    Write-Host "========================================" -ForegroundColor Cyan
}

function Invoke-Test {
    param(
        [string]$Method,
        [string]$Uri,
        [object]$Body = $null,
        [hashtable]$Headers,
        [string]$TestName
    )
    
    try {
        $params = @{
            Uri = $Uri
            Method = $Method
            Headers = $Headers
            UseBasicParsing = $true
        }
        
        if ($Body) {
            $params.Body = ($Body | ConvertTo-Json -Depth 10)
        }
        
        $response = Invoke-WebRequest @params -ErrorAction Stop
        $content = $response.Content | ConvertFrom-Json
        
        Write-Host "✅ SUCCÈS - Status: $($response.StatusCode)" -ForegroundColor Green
        if ($content.data) {
            if ($content.data.message) {
                Write-Host "   Message: $($content.data.message)" -ForegroundColor Cyan
            }
        }
        
        return @{
            success = $true
            statusCode = $response.StatusCode
            data = $content
        }
    }
    catch {
        $statusCode = $_.Exception.Response.StatusCode.value__
        $errorMessage = $_.Exception.Message
        
        Write-Host "❌ ERREUR - Status: $statusCode" -ForegroundColor Red
        Write-Host "   Message: $errorMessage" -ForegroundColor Red
        
        # Essayer de lire le body d'erreur
        try {
            $stream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $errorBody = $reader.ReadToEnd()
            $reader.Close()
            $stream.Close()
            
            Write-Host "   Réponse brute: $errorBody" -ForegroundColor DarkYellow
            
            $errorJson = $errorBody | ConvertFrom-Json -ErrorAction SilentlyContinue
            if ($errorJson) {
                if ($errorJson.message) {
                    if ($errorJson.message -is [array]) {
                        Write-Host "   Messages de validation:" -ForegroundColor Yellow
                        foreach ($msg in $errorJson.message) {
                            Write-Host "     - $msg" -ForegroundColor Yellow
                        }
                    } else {
                        Write-Host "   Message: $($errorJson.message)" -ForegroundColor Yellow
                    }
                }
                if ($errorJson.error) {
                    Write-Host "   Erreur: $($errorJson.error)" -ForegroundColor Yellow
                }
                if ($errorJson.statusCode) {
                    Write-Host "   Status Code: $($errorJson.statusCode)" -ForegroundColor Yellow
                }
            } else {
                Write-Host "   Détails: $errorBody" -ForegroundColor Yellow
            }
        }
        catch {
            Write-Host "   Impossible de lire les détails de l'erreur" -ForegroundColor DarkYellow
        }
        
        return @{
            success = $false
            statusCode = $statusCode
            error = $errorMessage
        }
    }
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS COMPLETS - MODULES RESTANTS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Patient ID: $patientId" -ForegroundColor Yellow
Write-Host "Consultation ID: $consultationId" -ForegroundColor Yellow
Write-Host ""

# ============================================
# ÉTAPE 1: AUTHENTIFICATION
# ============================================
Write-Host "ETAPE 1: Connexion" -ForegroundColor Yellow
$loginBody = @{ email = $email; password = $password } | ConvertTo-Json
$loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method Post -Headers $headers -Body $loginBody
$tempToken = $loginResponse.data.tempToken
$membershipId = $loginResponse.data.availableStructures[0].membershipId
Write-Host "✅ Connexion réussie - Structure: $($loginResponse.data.availableStructures[0].structureName)" -ForegroundColor Green
Write-Host ""

Write-Host "ETAPE 2: Sélection structure" -ForegroundColor Yellow
$selectBody = @{ tempToken = $tempToken; membershipId = $membershipId } | ConvertTo-Json
$selectResponse = Invoke-RestMethod -Uri "$baseUrl/auth/select-structure" -Method Post -Headers $headers -Body $selectBody
$accessToken = $selectResponse.data.accessToken
$authHeaders = $headers.Clone()
$authHeaders["Authorization"] = "Bearer $accessToken"
Write-Host "✅ Token reçu" -ForegroundColor Green
Write-Host ""

# Utiliser le membershipId (UUID) du nouveau système
Write-Host "ETAPE 3: Utilisation du membership ID" -ForegroundColor Yellow
# Le membershipId est déjà disponible depuis la réponse unified-login
Write-Host "✅ Membership ID utilisé: $membershipId" -ForegroundColor Green
Write-Host ""

# ============================================
# MODULE CONSULTATION
# ============================================
Write-TestHeader "CONSULTATION" "Tests endpoints"

# C1: GET /api/consultations
Write-Host "C1: GET /api/consultations" -ForegroundColor Yellow
$results.consultation.list = Invoke-Test -Method "GET" -Uri "$baseUrl/consultations?page=1&limit=10" -Headers $authHeaders -TestName "Liste consultations"

# C2: GET /api/consultations/:id
Write-Host "C2: GET /api/consultations/$consultationId" -ForegroundColor Yellow
$results.consultation.getOne = Invoke-Test -Method "GET" -Uri "$baseUrl/consultations/$consultationId" -Headers $authHeaders -TestName "Détail consultation"

# C3: POST /api/consultations (créer)
Write-Host "C3: POST /api/consultations (Créer)" -ForegroundColor Yellow
# Utiliser le membershipId (UUID) du staff connecté comme medecinMembershipId
$newConsultation = @{
    patientId = $patientId
    medecinMembershipId = $membershipId  # Utiliser le membershipId (UUID) du nouveau système
    motifEtPlaintes = "Test consultation - Fièvre"
    histoireMaladie = "Fièvre depuis 2 jours"
    niveauUrgence = "MODEREE"
    departmentId = 1
}
Write-Host "   Utilisation du membershipId connecté: $membershipId" -ForegroundColor Cyan
$createResult = Invoke-Test -Method "POST" -Uri "$baseUrl/consultations" -Body $newConsultation -Headers $authHeaders -TestName "Créer consultation"
$results.consultation.create = $createResult
$newConsultationId = $null
if ($createResult.success) {
    # Essayer différentes structures de réponse
    if ($createResult.data.data.data.id) {
        $newConsultationId = $createResult.data.data.data.id
    }
    elseif ($createResult.data.data.id) {
        $newConsultationId = $createResult.data.data.id
    }
    elseif ($createResult.data.id) {
        $newConsultationId = $createResult.data.id
    }
}
if ($newConsultationId) {
    Write-Host "   Consultation créée avec ID: $newConsultationId" -ForegroundColor Cyan
    
    # C4: PUT /api/consultations/:id (modifier)
    Write-Host "C4: PUT /api/consultations/$newConsultationId (Modifier)" -ForegroundColor Yellow
    $updateConsultation = @{
        motifEtPlaintes = "Test consultation - Fièvre modifiée"
    }
    $results.consultation.update = Invoke-Test -Method "PUT" -Uri "$baseUrl/consultations/$newConsultationId" -Body $updateConsultation -Headers $authHeaders -TestName "Modifier consultation"
    
    # C5: PATCH /api/consultations/:id/valider
    Write-Host "C5: PATCH /api/consultations/$newConsultationId/valider" -ForegroundColor Yellow
    $validerBody = @{
        avis = "Consultation validée"
        prescription = "Repos et médicaments"
    }
    $results.consultation.valider = Invoke-Test -Method "PATCH" -Uri "$baseUrl/consultations/$newConsultationId/valider" -Body $validerBody -Headers $authHeaders -TestName "Valider consultation"
    
    # C-IA: POST /api/ia/consultation/:id/analyse (avant suppression)
    Write-Host "C-IA: POST /api/ia/consultation/$newConsultationId/analyse (Analyse IA)" -ForegroundColor Yellow
    Write-Host "   Utilisation de la consultation créée ID: $newConsultationId" -ForegroundColor Cyan
    $results.consultation.analyseIA = Invoke-Test -Method "POST" -Uri "$baseUrl/ia/consultation/$newConsultationId/analyse" -Headers $authHeaders -TestName "Analyse IA consultation"
    
    # C6: DELETE /api/consultations/:id
    Write-Host "C6: DELETE /api/consultations/$newConsultationId" -ForegroundColor Yellow
    $results.consultation.delete = Invoke-Test -Method "DELETE" -Uri "$baseUrl/consultations/$newConsultationId" -Headers $authHeaders -TestName "Supprimer consultation"
}
else {
    # Fallback: analyser la consultation existante si la création a échoué
    Write-Host "C-IA: POST /api/ia/consultation/$consultationId/analyse (Analyse IA - fallback ID $consultationId)" -ForegroundColor Yellow
    $results.consultation.analyseIA = Invoke-Test -Method "POST" -Uri "$baseUrl/ia/consultation/$consultationId/analyse" -Headers $authHeaders -TestName "Analyse IA consultation (fallback)"
}

# C7: GET /api/consultations/:id/examens
Write-Host "C7: GET /api/consultations/$consultationId/examens" -ForegroundColor Yellow
$results.consultation.examens = Invoke-Test -Method "GET" -Uri "$baseUrl/consultations/$consultationId/examens" -Headers $authHeaders -TestName "Examens consultation"

# C8: GET /api/consultations/:id/ordonnances
Write-Host "C8: GET /api/consultations/$consultationId/ordonnances" -ForegroundColor Yellow
$results.consultation.ordonnances = Invoke-Test -Method "GET" -Uri "$baseUrl/consultations/$consultationId/ordonnances" -Headers $authHeaders -TestName "Ordonnances consultation"

# ============================================
# MODULE HOSPITALIZATION
# ============================================
Write-TestHeader "HOSPITALIZATION" "Tests endpoints"

# H1: GET /api/hospitalizations
Write-Host "H1: GET /api/hospitalizations" -ForegroundColor Yellow
$results.hospitalization.list = Invoke-Test -Method "GET" -Uri "$baseUrl/hospitalizations?page=1&limit=10" -Headers $authHeaders -TestName "Liste hospitalizations"

# H2: GET /api/hospitalizations/stats/critiques
Write-Host "H2: GET /api/hospitalizations/stats/critiques" -ForegroundColor Yellow
$results.hospitalization.statsCritiques = Invoke-Test -Method "GET" -Uri "$baseUrl/hospitalizations/stats/critiques" -Headers $authHeaders -TestName "Stats critiques"

# H3: GET /api/hospitalizations/stats/sorties-prevues
Write-Host "H3: GET /api/hospitalizations/stats/sorties-prevues" -ForegroundColor Yellow
$results.hospitalization.statsSorties = Invoke-Test -Method "GET" -Uri "$baseUrl/hospitalizations/stats/sorties-prevues" -Headers $authHeaders -TestName "Sorties prévues"

# H4: GET /api/hospitalizations/:id
Write-Host "H4: GET /api/hospitalizations/1" -ForegroundColor Yellow
$results.hospitalization.getOne = Invoke-Test -Method "GET" -Uri "$baseUrl/hospitalizations/1" -Headers $authHeaders -TestName "Détail hospitalization"

# H5: POST /api/hospitalizations (créer)
Write-Host "H5: POST /api/hospitalizations (Créer)" -ForegroundColor Yellow
# Utiliser le membershipId (UUID) du staff connecté comme responsibleDoctorMembershipId
$newHospitalization = @{
    patientId = $patientId
    responsibleDoctorMembershipId = $membershipId  # Utiliser le membershipId (UUID) du nouveau système
    departmentId = 1
    admissionReason = "Test hospitalization - Observation"
    admissionDate = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    status = "ADMITTED"
}
Write-Host "   Utilisation du membershipId connecté: $membershipId" -ForegroundColor Cyan
$createHospResult = Invoke-Test -Method "POST" -Uri "$baseUrl/hospitalizations" -Body $newHospitalization -Headers $authHeaders -TestName "Créer hospitalization"
$results.hospitalization.create = $createHospResult
$newHospitalizationId = $null
if ($createHospResult.success) {
    if ($createHospResult.data.data.id) {
        $newHospitalizationId = $createHospResult.data.data.id
    }
    elseif ($createHospResult.data.id) {
        $newHospitalizationId = $createHospResult.data.id
    }
}
if ($newHospitalizationId) {
    Write-Host "   Hospitalization créée avec ID: $newHospitalizationId" -ForegroundColor Cyan
    
    # H6: PATCH /api/hospitalizations/:id
    Write-Host "H6: PATCH /api/hospitalizations/$newHospitalizationId (Modifier)" -ForegroundColor Yellow
    $updateHosp = @{
        admissionReason = "Test hospitalization - Observation modifiée"
    }
    $results.hospitalization.update = Invoke-Test -Method "PATCH" -Uri "$baseUrl/hospitalizations/$newHospitalizationId" -Body $updateHosp -Headers $authHeaders -TestName "Modifier hospitalization"
    
    # H7: DELETE /api/hospitalizations/:id
    Write-Host "H7: DELETE /api/hospitalizations/$newHospitalizationId" -ForegroundColor Yellow
    $results.hospitalization.delete = Invoke-Test -Method "DELETE" -Uri "$baseUrl/hospitalizations/$newHospitalizationId" -Headers $authHeaders -TestName "Supprimer hospitalization"
}

# ============================================
# MODULE ORDONNANCE
# ============================================
Write-TestHeader "ORDONNANCE" "Tests endpoints"

# O1: GET /api/ordonnances
Write-Host "O1: GET /api/ordonnances" -ForegroundColor Yellow
$results.ordonnance.list = Invoke-Test -Method "GET" -Uri "$baseUrl/ordonnances" -Headers $authHeaders -TestName "Liste ordonnances"

# O2: GET /api/ordonnances/consultation/:id
Write-Host "O2: GET /api/ordonnances/consultation/$consultationId" -ForegroundColor Yellow
$results.ordonnance.byConsultation = Invoke-Test -Method "GET" -Uri "$baseUrl/ordonnances/consultation/$consultationId" -Headers $authHeaders -TestName "Ordonnances par consultation"

# O3: GET /api/ordonnances/patient/:id
Write-Host "O3: GET /api/ordonnances/patient/$patientId" -ForegroundColor Yellow
$results.ordonnance.byPatient = Invoke-Test -Method "GET" -Uri "$baseUrl/ordonnances/patient/$patientId" -Headers $authHeaders -TestName "Ordonnances par patient"

# O4: POST /api/ordonnances (créer)
Write-Host "O4: POST /api/ordonnances (Créer)" -ForegroundColor Yellow
$newOrdonnance = @{
    consultationId = $consultationId
    medicaments = @(
        @{
            nom = "Paracétamol"
            forme = "Comprimé"
            frequence = "3 fois par jour"
            dosage = "500mg"
            duree = "5 jours"
            voieAdministration = "Orale"
        }
    )
    remarques = "Test ordonnance"
}
$createOrdResult = Invoke-Test -Method "POST" -Uri "$baseUrl/ordonnances" -Body $newOrdonnance -Headers $authHeaders -TestName "Créer ordonnance"
$results.ordonnance.create = $createOrdResult
$newOrdonnanceId = $null
if ($createOrdResult.success) {
    if ($createOrdResult.data.data.data.id) {
        $newOrdonnanceId = $createOrdResult.data.data.data.id
    }
    elseif ($createOrdResult.data.data.id) {
        $newOrdonnanceId = $createOrdResult.data.data.id
    }
    elseif ($createOrdResult.data.id) {
        $newOrdonnanceId = $createOrdResult.data.id
    }
}
if ($newOrdonnanceId) {
    Write-Host "   Ordonnance créée avec ID: $newOrdonnanceId" -ForegroundColor Cyan
    
    # O5: GET /api/ordonnances/:id
    Write-Host "O5: GET /api/ordonnances/$newOrdonnanceId" -ForegroundColor Yellow
    $results.ordonnance.getOne = Invoke-Test -Method "GET" -Uri "$baseUrl/ordonnances/$newOrdonnanceId" -Headers $authHeaders -TestName "Détail ordonnance"
    
    # O6: PATCH /api/ordonnances/:id
    Write-Host "O6: PATCH /api/ordonnances/$newOrdonnanceId (Modifier)" -ForegroundColor Yellow
    $updateOrd = @{
        remarques = "Test ordonnance modifiée"
    }
    $results.ordonnance.update = Invoke-Test -Method "PATCH" -Uri "$baseUrl/ordonnances/$newOrdonnanceId" -Body $updateOrd -Headers $authHeaders -TestName "Modifier ordonnance"
    
    # O7: DELETE /api/ordonnances/:id
    Write-Host "O7: DELETE /api/ordonnances/$newOrdonnanceId" -ForegroundColor Yellow
    $results.ordonnance.delete = Invoke-Test -Method "DELETE" -Uri "$baseUrl/ordonnances/$newOrdonnanceId" -Headers $authHeaders -TestName "Supprimer ordonnance"
}

# O8: GET /api/ordonnances/consultation/:id/export.csv (fichier binaire)
Write-Host "O8: GET /api/ordonnances/consultation/$consultationId/export.csv" -ForegroundColor Yellow
try {
    $exportResponse = Invoke-WebRequest -Uri "$baseUrl/ordonnances/consultation/$consultationId/export.csv" -Method GET -Headers $authHeaders -UseBasicParsing -ErrorAction Stop
    Write-Host "✅ SUCCÈS - Status: $($exportResponse.StatusCode)" -ForegroundColor Green
    Write-Host "   Type: $($exportResponse.Headers['Content-Type'])" -ForegroundColor Cyan
    $results.ordonnance.exportCsv = @{ success = $true; statusCode = $exportResponse.StatusCode }
}
catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ ERREUR - Status: $statusCode" -ForegroundColor Red
    $results.ordonnance.exportCsv = @{ success = $false; statusCode = $statusCode }
}

# O9: GET /api/ordonnances/consultation/:id/export.pdf (fichier binaire)
Write-Host "O9: GET /api/ordonnances/consultation/$consultationId/export.pdf" -ForegroundColor Yellow
try {
    $exportResponse = Invoke-WebRequest -Uri "$baseUrl/ordonnances/consultation/$consultationId/export.pdf" -Method GET -Headers $authHeaders -UseBasicParsing -ErrorAction Stop
    Write-Host "✅ SUCCÈS - Status: $($exportResponse.StatusCode)" -ForegroundColor Green
    Write-Host "   Type: $($exportResponse.Headers['Content-Type'])" -ForegroundColor Cyan
    $results.ordonnance.exportPdf = @{ success = $true; statusCode = $exportResponse.StatusCode }
}
catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ ERREUR - Status: $statusCode" -ForegroundColor Red
    $results.ordonnance.exportPdf = @{ success = $false; statusCode = $statusCode }
}

# ============================================
# MODULE EXAMENS
# ============================================
Write-TestHeader "EXAMENS" "Tests endpoints"

# E1: GET /api/examens
Write-Host "E1: GET /api/examens" -ForegroundColor Yellow
$results.examens.list = Invoke-Test -Method "GET" -Uri "$baseUrl/examens?page=1&limit=10" -Headers $authHeaders -TestName "Liste examens"

# E2: GET /api/examens/patient/:id
Write-Host "E2: GET /api/examens/patient/$patientId" -ForegroundColor Yellow
$results.examens.byPatient = Invoke-Test -Method "GET" -Uri "$baseUrl/examens/patient/$patientId" -Headers $authHeaders -TestName "Examens par patient"

# E3: GET /api/examens/:id
Write-Host "E3: GET /api/examens/1" -ForegroundColor Yellow
$results.examens.getOne = Invoke-Test -Method "GET" -Uri "$baseUrl/examens/1" -Headers $authHeaders -TestName "Détail examen"

# E4: POST /api/examens (créer)
Write-Host "E4: POST /api/examens (Créer)" -ForegroundColor Yellow
$newExamen = @{
    consultationId = $consultationId
    type = "BIOLOGIE"
    nature = "CRP"
    description = "Test examen - Glycémie"
    priorite = "NORMALE"
    patientId = $patientId
}
$createExamResult = Invoke-Test -Method "POST" -Uri "$baseUrl/examens" -Body $newExamen -Headers $authHeaders -TestName "Créer examen"
$results.examens.create = $createExamResult
$newExamenId = $null
if ($createExamResult.success) {
    if ($createExamResult.data.data.data.id) {
        $newExamenId = $createExamResult.data.data.data.id
    }
    elseif ($createExamResult.data.data.id) {
        $newExamenId = $createExamResult.data.data.id
    }
    elseif ($createExamResult.data.id) {
        $newExamenId = $createExamResult.data.id
    }
}
if ($newExamenId) {
    Write-Host "   Examen créé avec ID: $newExamenId" -ForegroundColor Cyan
    
    # E5: PATCH /api/examens/:id
    Write-Host "E5: PATCH /api/examens/$newExamenId (Modifier)" -ForegroundColor Yellow
    $updateExam = @{
        description = "Test examen - Glycémie modifiée"
    }
    $results.examens.update = Invoke-Test -Method "PATCH" -Uri "$baseUrl/examens/$newExamenId" -Body $updateExam -Headers $authHeaders -TestName "Modifier examen"
    
    # E6: PUT /api/examens/:id/resultats
    Write-Host "E6: PUT /api/examens/$newExamenId/resultats" -ForegroundColor Yellow
    $resultats = @{
        resultats = "Glycémie: 5.5 mmol/L (normal)"
    }
    $results.examens.updateResultats = Invoke-Test -Method "PUT" -Uri "$baseUrl/examens/$newExamenId/resultats" -Body $resultats -Headers $authHeaders -TestName "Mettre à jour résultats"
    
    # E7: PUT /api/examens/:id/valider
    Write-Host "E7: PUT /api/examens/$newExamenId/valider" -ForegroundColor Yellow
    $validerExam = @{
        diagnosticsConfirmes = @("Résultats normaux")
        priseEnCharge = "Aucune prescription nécessaire"
    }
    $results.examens.valider = Invoke-Test -Method "PUT" -Uri "$baseUrl/examens/$newExamenId/valider" -Body $validerExam -Headers $authHeaders -TestName "Valider examen"
    
    # E8: DELETE /api/examens/:id
    Write-Host "E8: DELETE /api/examens/$newExamenId" -ForegroundColor Yellow
    $results.examens.delete = Invoke-Test -Method "DELETE" -Uri "$baseUrl/examens/$newExamenId" -Headers $authHeaders -TestName "Supprimer examen"
}

# E9: GET /api/examens/export?format=csv (fichier binaire)
Write-Host "E9: GET /api/examens/export?format=csv" -ForegroundColor Yellow
try {
    $exportResponse = Invoke-WebRequest -Uri "$baseUrl/examens/export?format=csv" -Method GET -Headers $authHeaders -UseBasicParsing -ErrorAction Stop
    Write-Host "✅ SUCCÈS - Status: $($exportResponse.StatusCode)" -ForegroundColor Green
    $results.examens.exportCsv = @{ success = $true; statusCode = $exportResponse.StatusCode }
}
catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ ERREUR - Status: $statusCode" -ForegroundColor Red
    $results.examens.exportCsv = @{ success = $false; statusCode = $statusCode }
}

# E10: GET /api/examens/patient/:id/export?format=csv (fichier binaire)
Write-Host "E10: GET /api/examens/patient/$patientId/export?format=csv" -ForegroundColor Yellow
try {
    $exportResponse = Invoke-WebRequest -Uri "$baseUrl/examens/patient/$patientId/export?format=csv" -Method GET -Headers $authHeaders -UseBasicParsing -ErrorAction Stop
    Write-Host "✅ SUCCÈS - Status: $($exportResponse.StatusCode)" -ForegroundColor Green
    $results.examens.exportPatientCsv = @{ success = $true; statusCode = $exportResponse.StatusCode }
}
catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ ERREUR - Status: $statusCode" -ForegroundColor Red
    $results.examens.exportPatientCsv = @{ success = $false; statusCode = $statusCode }
}

# E11: GET /api/examens/consultation/:id/export?format=csv (fichier binaire)
Write-Host "E11: GET /api/examens/consultation/$consultationId/export?format=csv" -ForegroundColor Yellow
try {
    $exportResponse = Invoke-WebRequest -Uri "$baseUrl/examens/consultation/$consultationId/export?format=csv" -Method GET -Headers $authHeaders -UseBasicParsing -ErrorAction Stop
    Write-Host "✅ SUCCÈS - Status: $($exportResponse.StatusCode)" -ForegroundColor Green
    $results.examens.exportConsultationCsv = @{ success = $true; statusCode = $exportResponse.StatusCode }
}
catch {
    $statusCode = $_.Exception.Response.StatusCode.value__
    Write-Host "❌ ERREUR - Status: $statusCode" -ForegroundColor Red
    $results.examens.exportConsultationCsv = @{ success = $false; statusCode = $statusCode }
}

# ============================================
# MODULE FOLLOWUP
# ============================================
Write-TestHeader "FOLLOWUP" "Tests endpoints"

# F1: GET /api/hospitalization-followup/:hospitalizationId
Write-Host "F1: GET /api/hospitalization-followup/1" -ForegroundColor Yellow
$results.followup.list = Invoke-Test -Method "GET" -Uri "$baseUrl/hospitalization-followup/1" -Headers $authHeaders -TestName "Liste followups"

# F2: GET /api/hospitalization-followup/single/:id
Write-Host "F2: GET /api/hospitalization-followup/single/1" -ForegroundColor Yellow
$results.followup.getOne = Invoke-Test -Method "GET" -Uri "$baseUrl/hospitalization-followup/single/1" -Headers $authHeaders -TestName "Détail followup"

# F3: POST /api/hospitalization-followup/:hospitalizationId (créer)
# Utiliser l'hospitalization créée précédemment (13) ou essayer avec 1
$hospitalizationIdForFollowup = 1
if ($newHospitalizationId) {
    $hospitalizationIdForFollowup = $newHospitalizationId
    Write-Host "F3: POST /api/hospitalization-followup/$hospitalizationIdForFollowup (Créer)" -ForegroundColor Yellow
} else {
    Write-Host "F3: POST /api/hospitalization-followup/$hospitalizationIdForFollowup (Créer - ID par défaut)" -ForegroundColor Yellow
}
# notes est obligatoire (NOT NULL dans la base)
$newFollowup = @{
    notes = "Test followup - État stable, observation continue"
    temperature = 37.0
    bloodPressure = "120/80"
    heartRate = 72
}
$createFollowupResult = Invoke-Test -Method "POST" -Uri "$baseUrl/hospitalization-followup/$hospitalizationIdForFollowup" -Body $newFollowup -Headers $authHeaders -TestName "Créer followup"
$results.followup.create = $createFollowupResult
$newFollowupId = $null
if ($createFollowupResult.success) {
    if ($createFollowupResult.data.data.data.id) {
        $newFollowupId = $createFollowupResult.data.data.data.id
    }
    elseif ($createFollowupResult.data.data.id) {
        $newFollowupId = $createFollowupResult.data.data.id
    }
    elseif ($createFollowupResult.data.id) {
        $newFollowupId = $createFollowupResult.data.id
    }
}
if ($newFollowupId) {
    Write-Host "   Followup créé avec ID: $newFollowupId" -ForegroundColor Cyan
    
    # F4: PUT /api/hospitalization-followup/update/:followupId
    Write-Host "F4: PUT /api/hospitalization-followup/update/$newFollowupId (Modifier)" -ForegroundColor Yellow
    $updateFollowup = @{
        observations = "Test followup - État stable modifié"
    }
    $results.followup.update = Invoke-Test -Method "PUT" -Uri "$baseUrl/hospitalization-followup/update/$newFollowupId" -Body $updateFollowup -Headers $authHeaders -TestName "Modifier followup"
    
    # F5: DELETE /api/hospitalization-followup/:followupId
    Write-Host "F5: DELETE /api/hospitalization-followup/$newFollowupId" -ForegroundColor Yellow
    $results.followup.delete = Invoke-Test -Method "DELETE" -Uri "$baseUrl/hospitalization-followup/$newFollowupId" -Headers $authHeaders -TestName "Supprimer followup"
}

# F6: POST /api/hospitalization-followup/analyze/:followupId
Write-Host "F6: POST /api/hospitalization-followup/analyze/1" -ForegroundColor Yellow
$results.followup.analyze = Invoke-Test -Method "POST" -Uri "$baseUrl/hospitalization-followup/analyze/1" -Headers $authHeaders -TestName "Analyser followup IA"

# ============================================
# RÉSUMÉ FINAL
# ============================================
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "RÉSUMÉ DES TESTS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

function Get-SuccessCount {
    param([hashtable]$ModuleResults)
    $count = 0
    foreach ($key in $ModuleResults.Keys) {
        if ($ModuleResults[$key].success) { $count++ }
    }
    return $count
}

function Get-TotalCount {
    param([hashtable]$ModuleResults)
    return $ModuleResults.Keys.Count
}

Write-Host ""
Write-Host "CONSULTATION:" -ForegroundColor Yellow
$consultSuccess = Get-SuccessCount $results.consultation
$consultTotal = Get-TotalCount $results.consultation
Write-Host "  ✅ Succès: $consultSuccess / $consultTotal" -ForegroundColor $(if ($consultSuccess -eq $consultTotal) { "Green" } else { "Yellow" })

Write-Host ""
Write-Host "HOSPITALIZATION:" -ForegroundColor Yellow
$hospSuccess = Get-SuccessCount $results.hospitalization
$hospTotal = Get-TotalCount $results.hospitalization
Write-Host "  ✅ Succès: $hospSuccess / $hospTotal" -ForegroundColor $(if ($hospSuccess -eq $hospTotal) { "Green" } else { "Yellow" })

Write-Host ""
Write-Host "ORDONNANCE:" -ForegroundColor Yellow
$ordSuccess = Get-SuccessCount $results.ordonnance
$ordTotal = Get-TotalCount $results.ordonnance
Write-Host "  ✅ Succès: $ordSuccess / $ordTotal" -ForegroundColor $(if ($ordSuccess -eq $ordTotal) { "Green" } else { "Yellow" })

Write-Host ""
Write-Host "EXAMENS:" -ForegroundColor Yellow
$examSuccess = Get-SuccessCount $results.examens
$examTotal = Get-TotalCount $results.examens
Write-Host "  ✅ Succès: $examSuccess / $examTotal" -ForegroundColor $(if ($examSuccess -eq $examTotal) { "Green" } else { "Yellow" })

Write-Host ""
Write-Host "FOLLOWUP:" -ForegroundColor Yellow
$followupSuccess = Get-SuccessCount $results.followup
$followupTotal = Get-TotalCount $results.followup
Write-Host "  ✅ Succès: $followupSuccess / $followupTotal" -ForegroundColor $(if ($followupSuccess -eq $followupTotal) { "Green" } else { "Yellow" })

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS TERMINÉS" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan

# Sauvegarder les résultats dans un fichier JSON
$results | ConvertTo-Json -Depth 10 | Out-File "test-results-modules-$(Get-Date -Format 'yyyyMMdd-HHmmss').json"
Write-Host ""
Write-Host "Résultats sauvegardés dans: test-results-modules-*.json" -ForegroundColor Cyan
