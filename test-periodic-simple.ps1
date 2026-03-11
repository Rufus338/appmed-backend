# Script de test complet pour les endpoints Periodic Schedules
# Version simplifiee sans emojis pour eviter les problemes d'encodage

$baseUrl = "http://localhost:3000/api"
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJyb2xlIjoiQURNSU5fTE9DQUwiLCJzdGFmZlJvbGUiOiJBRE1JTl9MT0NBTCIsInVzZXJJZCI6MSwic3RydWN0dXJlSWQiOjEsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2NzMwNDE3MywiZXhwIjoxNzY3MzA3NzczLCJqdGkiOiJiZmFjZjkwZC00ZDUzLTQ0ODgtOTBjZi0zNTZkYmQxZDU0YTUifQ.wF0UQ3ak2PApJEwP-h3rtvfQJlAObmxmhfvhgpeaTmE"

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TEST COMPLET - PERIODIC SCHEDULES" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ========================================
# 1. RECUPERER LES DEPARTEMENTS
# ========================================
Write-Host "1. Recuperation des departements..." -ForegroundColor Yellow
try {
    $deptResponse = Invoke-RestMethod -Uri "$baseUrl/department" -Method Get -Headers $headers
    $departments = $deptResponse.data
    Write-Host "OK - Departements recuperes: $($departments.Count)" -ForegroundColor Green
    
    $department = $departments[0]
    $departmentId = $department.id
    Write-Host "   Departement selectionne: $($department.name) (ID: $departmentId)" -ForegroundColor White
    
    $hasBloc = $department.hasSurgicalBlock
    Write-Host "   Bloc operatoire: $(if ($hasBloc) { 'OUI' } else { 'NON' })" -ForegroundColor White
} catch {
    Write-Host "ERREUR lors de la recuperation des departements:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

# IDs de staff (publicId)
$medecinChefPublicId = "f7a4d174-c1f0-4d4a-93da-a195565c8881"
$permanentPublicId = "524d4ea0-6266-44b0-8910-7c849ab028cf"

Write-Host ""
Write-Host "Staff selectionne:" -ForegroundColor Cyan
Write-Host "   Medecin Chef: Mutombo Rufus ($medecinChefPublicId)" -ForegroundColor White
Write-Host "   Permanent: Martin Marie ($permanentPublicId)" -ForegroundColor White

# ========================================
# 2. CREER UN PROGRAMME PERIODIQUE
# ========================================
Write-Host ""
Write-Host "2. Creation d'un programme periodique..." -ForegroundColor Yellow

$createScheduleBody = @{
    periodType = "WEEKLY"
    startDate = "2024-01-01"
    endDate = "2024-01-07"
    type = "PERMANENCE"
    departmentId = $departmentId
    notes = "Programme de test - Permanence hebdomadaire"
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$baseUrl/periodic-schedules" -Method Post -Headers $headers -Body $createScheduleBody -UseBasicParsing
    $createResponse = $response.Content | ConvertFrom-Json
    
    Write-Host "OK - Programme cree avec succes! (Status: $($response.StatusCode))" -ForegroundColor Green
    
    # Extraire l'ID de la structure { status, data, timestamp }
    if ($createResponse.data -and $createResponse.data.id) {
        $scheduleId = $createResponse.data.id
        $schedule = $createResponse.data
    } elseif ($createResponse.id) {
        $scheduleId = $createResponse.id
        $schedule = $createResponse
    } else {
        Write-Host "ERREUR - Impossible d'extraire l'ID de la reponse" -ForegroundColor Red
        $createResponse | ConvertTo-Json -Depth 5 | Write-Host
        exit 1
    }
    
    Write-Host "   ID: $scheduleId" -ForegroundColor White
    Write-Host "   Periode: $($schedule.startDate) -> $($schedule.endDate)" -ForegroundColor White
    Write-Host "   Type: $($schedule.type)" -ForegroundColor White
    Write-Host "   Statut: $($schedule.status)" -ForegroundColor White
} catch {
    Write-Host "ERREUR lors de la creation du programme:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Details: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    }
    exit 1
}

# ========================================
# 3. LISTER TOUS LES PROGRAMMES
# ========================================
Write-Host ""
Write-Host "3. Liste de tous les programmes periodiques..." -ForegroundColor Yellow
try {
    $listUrl = $baseUrl + '/periodic-schedules?page=1&limit=10'
    $listResponseRaw = Invoke-WebRequest -Uri $listUrl -Method Get -Headers $headers -UseBasicParsing
    $listResponse = $listResponseRaw.Content | ConvertFrom-Json
    
    # Structure: { data: [...], meta: {...} }
    $schedules = $listResponse.data
    Write-Host "OK - Programmes recuperes: $($schedules.Count)" -ForegroundColor Green
    foreach ($s in $schedules) {
        Write-Host "   ID: $($s.id) | $($s.type) | $($s.periodType) | $($s.status)" -ForegroundColor White
    }
} catch {
    Write-Host "ERREUR lors de la recuperation de la liste:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# ========================================
# 4. RECUPERER LES DETAILS D'UN PROGRAMME
# ========================================
Write-Host ""
Write-Host "4. Details du programme (ID: $scheduleId)..." -ForegroundColor Yellow
try {
    $detailsResponseRaw = Invoke-WebRequest -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method Get -Headers $headers -UseBasicParsing
    $detailsResponse = $detailsResponseRaw.Content | ConvertFrom-Json
    
    # Peut être { data: {...} } ou directement l'objet
    if ($detailsResponse.data) {
        $details = $detailsResponse.data
    } else {
        $details = $detailsResponse
    }
    
    Write-Host "OK - Details recuperes avec succes!" -ForegroundColor Green
    Write-Host "   Type: $($details.type)" -ForegroundColor White
    Write-Host "   Periode: $($details.startDate) -> $($details.endDate)" -ForegroundColor White
    Write-Host "   Statut: $($details.status)" -ForegroundColor White
    $dailyCount = if ($details.dailyAssignments) { $details.dailyAssignments.Count } else { 0 }
    Write-Host "   Assignations quotidiennes: $dailyCount" -ForegroundColor White
} catch {
    Write-Host "ERREUR lors de la recuperation des details:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# ========================================
# 5. AJOUTER UNE ASSIGNATION QUOTIDIENNE
# ========================================
Write-Host ""
Write-Host "5. Ajout d'une assignation quotidienne..." -ForegroundColor Yellow

$addAssignmentBody = @{
    date = "2024-01-02"
    medecinChefPublicId = $medecinChefPublicId
    permanents = @(
        @{
            staffPublicId = $permanentPublicId
            shiftType = "MATIN"
            notes = "Assignation de test"
        }
    )
} | ConvertTo-Json -Depth 10

try {
    $assignmentResponseRaw = Invoke-WebRequest -Uri "$baseUrl/periodic-schedules/$scheduleId/days" -Method Post -Headers $headers -Body $addAssignmentBody -UseBasicParsing
    $assignmentResponse = $assignmentResponseRaw.Content | ConvertFrom-Json
    
    # Peut être { data: {...} } ou directement l'objet
    if ($assignmentResponse.data) {
        $assignment = $assignmentResponse.data
    } else {
        $assignment = $assignmentResponse
    }
    
    Write-Host "OK - Assignation ajoutee avec succes!" -ForegroundColor Green
    Write-Host "   Date: $($assignment.date)" -ForegroundColor White
    if ($assignment.medecinChef) {
        Write-Host "   Medecin Chef: $($assignment.medecinChef.nom) $($assignment.medecinChef.prenom)" -ForegroundColor White
    }
    $staffCount = if ($assignment.staffAssignments) { $assignment.staffAssignments.Count } else { 0 }
    Write-Host "   Permanents: $staffCount" -ForegroundColor White
} catch {
    Write-Host "ERREUR lors de l'ajout de l'assignation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Details: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    }
}

# ========================================
# 6. RECUPERER LES DETAILS APRES ASSIGNATION
# ========================================
Write-Host ""
Write-Host "6. Details du programme apres assignation..." -ForegroundColor Yellow
try {
    $detailsAfterResponseRaw = Invoke-WebRequest -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method Get -Headers $headers -UseBasicParsing
    $detailsAfterResponse = $detailsAfterResponseRaw.Content | ConvertFrom-Json
    
    # Peut être { data: {...} } ou directement l'objet
    if ($detailsAfterResponse.data) {
        $detailsAfter = $detailsAfterResponse.data
    } else {
        $detailsAfter = $detailsAfterResponse
    }
    
    Write-Host "OK - Details recuperes!" -ForegroundColor Green
    $dailyCount = if ($detailsAfter.dailyAssignments) { $detailsAfter.dailyAssignments.Count } else { 0 }
    Write-Host "   Assignations quotidiennes: $dailyCount" -ForegroundColor White
    if ($dailyCount -gt 0) {
        $firstAssignment = $detailsAfter.dailyAssignments[0]
        Write-Host "   Premiere assignation: $($firstAssignment.date)" -ForegroundColor White
        if ($firstAssignment.medecinChef) {
            Write-Host "   Medecin Chef: $($firstAssignment.medecinChef.nom) $($firstAssignment.medecinChef.prenom)" -ForegroundColor White
        }
    }
} catch {
    Write-Host "ERREUR:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# ========================================
# 7. CHANGER LE STATUT EN CONFIRMED
# ========================================
Write-Host ""
Write-Host "7. Changement de statut -> CONFIRMED..." -ForegroundColor Yellow
try {
    $statusUrl = "$baseUrl/periodic-schedules/$scheduleId/status?status=CONFIRMED"
    $statusResponseRaw = Invoke-WebRequest -Uri $statusUrl -Method Patch -Headers $headers -UseBasicParsing
    $statusResponse = $statusResponseRaw.Content | ConvertFrom-Json
    
    # Peut être { data: {...} } ou directement l'objet
    if ($statusResponse.data) {
        $status = $statusResponse.data
    } else {
        $status = $statusResponse
    }
    
    Write-Host "OK - Statut change avec succes!" -ForegroundColor Green
    Write-Host "   Nouveau statut: $($status.status)" -ForegroundColor White
} catch {
    Write-Host "ERREUR lors du changement de statut:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Details: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    }
}

# ========================================
# 8. TESTER LA SUPPRESSION (DEVRAIT ECHOUER SI CONFIRMED)
# ========================================
Write-Host ""
Write-Host "8. Tentative de suppression (devrait echouer si statut CONFIRMED/ACTIVE)..." -ForegroundColor Yellow
try {
    $null = Invoke-WebRequest -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method Delete -Headers $headers -UseBasicParsing
    Write-Host "ATTENTION - Suppression reussie (inattendu si statut CONFIRMED)" -ForegroundColor Yellow
} catch {
    Write-Host "OK - Suppression bloquee comme attendu (statut CONFIRMED/ACTIVE)" -ForegroundColor Green
    Write-Host "   Message: $($_.Exception.Message)" -ForegroundColor White
}

# ========================================
# RESUME
# ========================================
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TESTS TERMINES" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "ID du programme cree: $scheduleId" -ForegroundColor White
Write-Host "Vous pouvez maintenant:" -ForegroundColor Cyan
Write-Host "   - Verifier dans la base de donnees" -ForegroundColor Gray
Write-Host "   - Tester depuis le frontend" -ForegroundColor Gray
Write-Host "   - Ajouter d'autres assignations" -ForegroundColor Gray
Write-Host ""

