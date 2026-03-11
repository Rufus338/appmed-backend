# Script de test complet pour les endpoints Periodic Schedules
# Token: eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJyb2xlIjoiQURNSU5fTE9DQUwiLCJzdGFmZlJvbGUiOiJBRE1JTl9MT0NBTCIsInVzZXJJZCI6MSwic3RydWN0dXJlSWQiOjEsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2NzMwNDE3MywiZXhwIjoxNzY3MzA3NzczLCJqdGkiOiJiZmFjZjkwZC00ZDUzLTQ0ODgtOTBjZi0zNTZkYmQxZDU0YTUifQ.wF0UQ3ak2PApJEwP-h3rtvfQJlAObmxmhfvhgpeaTmE

$baseUrl = "http://localhost:3000/api"
$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJyb2xlIjoiQURNSU5fTE9DQUwiLCJzdGFmZlJvbGUiOiJBRE1JTl9MT0NBTCIsInVzZXJJZCI6MSwic3RydWN0dXJlSWQiOjEsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2NzMwNDE3MywiZXhwIjoxNzY3MzA3NzczLCJqdGkiOiJiZmFjZjkwZC00ZDUzLTQ0ODgtOTBjZi0zNTZkYmQxZDU0YTUifQ.wF0UQ3ak2PApJEwP-h3rtvfQJlAObmxmhfvhgpeaTmE"

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "TEST COMPLET - PERIODIC SCHEDULES" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# ========================================
# 1. RÉCUPÉRER LES DÉPARTEMENTS
# ========================================
Write-Host "1️⃣  Récupération des départements..." -ForegroundColor Yellow
try {
    $deptResponse = Invoke-RestMethod -Uri "$baseUrl/department" -Method Get -Headers $headers
    $departments = $deptResponse.data
    Write-Host "✅ Départements récupérés: $($departments.Count)" -ForegroundColor Green
    
    # Sélectionner le premier département
    $department = $departments[0]
    $departmentId = $department.id
    Write-Host "   📋 Département sélectionné: $($department.name) (ID: $departmentId)" -ForegroundColor White
    
    # Vérifier si le département a un bloc opératoire
    $hasBloc = $department.hasSurgicalBlock
    Write-Host "   🏥 Bloc opératoire: $(if ($hasBloc) { 'OUI' } else { 'NON' })" -ForegroundColor White
} catch {
    Write-Host "❌ Erreur lors de la récupération des départements:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

# IDs de staff (publicId)
$medecinChefPublicId = "f7a4d174-c1f0-4d4a-93da-a195565c8881"  # Mutombo Rufus (MEDECIN)
$permanentPublicId = "524d4ea0-6266-44b0-8910-7c849ab028cf"    # Martin Marie (INFIRMIER)

Write-Host "`n📋 Staff sélectionné:" -ForegroundColor Cyan
Write-Host "   👨‍⚕️ Médecin Chef: Mutombo Rufus ($medecinChefPublicId)" -ForegroundColor White
Write-Host "   👩‍⚕️ Permanent: Martin Marie ($permanentPublicId)" -ForegroundColor White

# ========================================
# 2. CRÉER UN PROGRAMME PÉRIODIQUE
# ========================================
Write-Host "`n2️⃣  Création d'un programme périodique..." -ForegroundColor Yellow

$createScheduleBody = @{
    periodType = "WEEKLY"
    startDate = "2024-01-01"
    endDate = "2024-01-07"
    type = "PERMANENCE"
    departmentId = $departmentId
    notes = "Programme de test - Permanence hebdomadaire"
} | ConvertTo-Json

try {
    $createResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules" -Method Post -Headers $headers -Body $createScheduleBody
    $scheduleId = $createResponse.id
    Write-Host "✅ Programme créé avec succès!" -ForegroundColor Green
    Write-Host "   📋 ID: $scheduleId" -ForegroundColor White
    Write-Host "   📅 Période: $($createResponse.startDate) → $($createResponse.endDate)" -ForegroundColor White
    Write-Host "   📝 Type: $($createResponse.type)" -ForegroundColor White
    Write-Host "   📍 Département: $($createResponse.department.name)" -ForegroundColor White
    Write-Host "   📊 Statut: $($createResponse.status)" -ForegroundColor White
    
    # Afficher la réponse complète en JSON formaté
    Write-Host "`n📄 Réponse complète:" -ForegroundColor Cyan
    $createResponse | ConvertTo-Json -Depth 10 | Write-Host
} catch {
    Write-Host "❌ Erreur lors de la création du programme:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    }
    exit 1
}

# ========================================
# 3. LISTER TOUS LES PROGRAMMES
# ========================================
Write-Host "`n3️⃣  Liste de tous les programmes périodiques..." -ForegroundColor Yellow
try {
    $listUrl = $baseUrl + '/periodic-schedules?page=1&limit=10'
    $listResponse = Invoke-RestMethod -Uri $listUrl -Method Get -Headers $headers
    Write-Host "✅ Programmes récupérés: $($listResponse.data.Count)" -ForegroundColor Green
    foreach ($schedule in $listResponse.data) {
        Write-Host "   📋 ID: $($schedule.id) | $($schedule.type) | $($schedule.periodType) | $($schedule.status)" -ForegroundColor White
    }
} catch {
    Write-Host "❌ Erreur lors de la récupération de la liste:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# ========================================
# 4. RÉCUPÉRER LES DÉTAILS D'UN PROGRAMME
# ========================================
Write-Host "`n4️⃣  Détails du programme (ID: $scheduleId)..." -ForegroundColor Yellow
try {
    $detailsResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method Get -Headers $headers
    Write-Host "✅ Détails récupérés avec succès!" -ForegroundColor Green
    Write-Host "   📋 Type: $($detailsResponse.type)" -ForegroundColor White
    Write-Host "   📅 Période: $($detailsResponse.startDate) → $($detailsResponse.endDate)" -ForegroundColor White
    Write-Host "   📊 Statut: $($detailsResponse.status)" -ForegroundColor White
    Write-Host "   📝 Assignations quotidiennes: $($detailsResponse.dailyAssignments.Count)" -ForegroundColor White
} catch {
    Write-Host "❌ Erreur lors de la récupération des détails:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# ========================================
# 5. AJOUTER UNE ASSIGNATION QUOTIDIENNE
# ========================================
Write-Host "`n5️⃣  Ajout d'une assignation quotidienne..." -ForegroundColor Yellow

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
    $assignmentResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/days" -Method Post -Headers $headers -Body $addAssignmentBody
    Write-Host "✅ Assignation ajoutée avec succès!" -ForegroundColor Green
    Write-Host "   📅 Date: $($assignmentResponse.date)" -ForegroundColor White
    Write-Host "   👨‍⚕️ Médecin Chef: $($assignmentResponse.medecinChef.nom) $($assignmentResponse.medecinChef.prenom)" -ForegroundColor White
    Write-Host "   👩‍⚕️ Permanents: $($assignmentResponse.staffAssignments.Count)" -ForegroundColor White
    
    # Afficher la réponse complète
    Write-Host "`n📄 Réponse complète:" -ForegroundColor Cyan
    $assignmentResponse | ConvertTo-Json -Depth 10 | Write-Host
} catch {
    Write-Host "❌ Erreur lors de l'ajout de l'assignation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    }
}

# ========================================
# 6. RÉCUPÉRER LES DÉTAILS APRÈS ASSIGNATION
# ========================================
Write-Host "`n6️⃣  Détails du programme après assignation..." -ForegroundColor Yellow
try {
    $detailsAfterResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method Get -Headers $headers
    Write-Host "✅ Détails récupérés!" -ForegroundColor Green
    Write-Host "   📝 Assignations quotidiennes: $($detailsAfterResponse.dailyAssignments.Count)" -ForegroundColor White
    if ($detailsAfterResponse.dailyAssignments.Count -gt 0) {
        $firstAssignment = $detailsAfterResponse.dailyAssignments[0]
        Write-Host "   📅 Première assignation: $($firstAssignment.date)" -ForegroundColor White
        Write-Host "   👨‍⚕️ Médecin Chef: $($firstAssignment.medecinChef.nom) $($firstAssignment.medecinChef.prenom)" -ForegroundColor White
    }
} catch {
    Write-Host "❌ Erreur:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# ========================================
# 7. CHANGER LE STATUT EN CONFIRMED
# ========================================
Write-Host "`n7️⃣  Changement de statut → CONFIRMED..." -ForegroundColor Yellow
try {
    $statusUrl = "$baseUrl/periodic-schedules/$scheduleId/status?status=CONFIRMED"
    $statusResponse = Invoke-RestMethod -Uri $statusUrl -Method Patch -Headers $headers
    Write-Host "✅ Statut changé avec succès!" -ForegroundColor Green
    Write-Host "   📊 Nouveau statut: $($statusResponse.status)" -ForegroundColor White
} catch {
    Write-Host "❌ Erreur lors du changement de statut:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails: $($_.ErrorDetails.Message)" -ForegroundColor Yellow
    }
}

# ========================================
# 8. TESTER LA SUPPRESSION (DEVRAIT ÉCHOUER SI CONFIRMED)
# ========================================
Write-Host "`n8️⃣  Tentative de suppression (devrait échouer si statut CONFIRMED/ACTIVE)..." -ForegroundColor Yellow
try {
    $null = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method Delete -Headers $headers
    Write-Host "⚠️  Suppression réussie (inattendu si statut CONFIRMED)" -ForegroundColor Yellow
} catch {
    Write-Host "✅ Suppression bloquée comme attendu (statut CONFIRMED/ACTIVE)" -ForegroundColor Green
    Write-Host "   Message: $($_.Exception.Message)" -ForegroundColor White
}

# ========================================
# RÉSUMÉ
# ========================================
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "✅ TESTS TERMINÉS" -ForegroundColor Green
Write-Host "========================================`n" -ForegroundColor Cyan
Write-Host "📋 ID du programme créé: $scheduleId" -ForegroundColor White
Write-Host "Vous pouvez maintenant:" -ForegroundColor Cyan
Write-Host "   - Verifier dans la base de donnees" -ForegroundColor Gray
Write-Host "   - Tester depuis le frontend" -ForegroundColor Gray
Write-Host "   - Ajouter d'autres assignations" -ForegroundColor Gray
Write-Host ""

