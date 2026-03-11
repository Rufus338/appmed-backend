# Script PowerShell pour tester les endpoints Periodic Schedules
# Usage: .\test-periodic-schedules.ps1

$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

Write-Host "=== TEST DES ENDPOINTS PERIODIC SCHEDULES ===" -ForegroundColor Cyan
Write-Host ""

# 1. Login
Write-Host "1. Authentification..." -ForegroundColor Yellow
try {
    $loginBody = @{
        email = $email
        password = $password
    } | ConvertTo-Json

    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method POST -Body $loginBody -ContentType "application/json"
    
    # Unified login retourne { status: 200, data: { access_token, ... } }
    $token = $loginResponse.data.access_token
    if (-not $token) {
        throw "Token non trouvé dans la réponse: $($loginResponse | ConvertTo-Json -Depth 5)"
    }
    
    $headers = @{
        "Authorization" = "Bearer $token"
        "Content-Type" = "application/json"
    }
    Write-Host "✅ Authentification réussie" -ForegroundColor Green
    Write-Host "User Type: $($loginResponse.data.user_type)" -ForegroundColor Gray
    Write-Host "Role: $($loginResponse.data.staff.role)" -ForegroundColor Gray
    Write-Host "Token: $($token.Substring(0, 50))..." -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur d'authentification:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host "Réponse:" -ForegroundColor Yellow
    $_.ErrorDetails.Message
    exit 1
}

Write-Host ""

# 2. Obtenir les départements
Write-Host "2. Récupération des départements..." -ForegroundColor Yellow
try {
    $departmentsResponse = Invoke-RestMethod -Uri "$baseUrl/department" -Method GET -Headers $headers
    # Le endpoint peut retourner un array directement ou un objet avec data
    if ($departmentsResponse.data) {
        $departments = $departmentsResponse.data
    } elseif ($departmentsResponse -is [Array]) {
        $departments = $departmentsResponse
    } else {
        $departments = @($departmentsResponse)
    }
    $departmentId = $departments[0].id
    Write-Host "✅ Départements récupérés: $($departments.Count) départements" -ForegroundColor Green
    Write-Host "Département sélectionné: $($departments[0].name) (ID: $departmentId)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de la récupération des départements:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

Write-Host ""

# 3. Créer un programme périodique (WEEKLY)
Write-Host "3. Création d'un programme périodique (WEEKLY)..." -ForegroundColor Yellow
try {
    $startDate = (Get-Date).ToString("yyyy-MM-dd")
    $endDate = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
    
    $createBody = @{
        periodType = "WEEKLY"
        startDate = $startDate
        endDate = $endDate
        type = "PERMANENCE"
        departmentId = $departmentId
        notes = "Programme de test hebdomadaire"
    } | ConvertTo-Json

    $schedule = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules" -Method POST -Body $createBody -Headers $headers
    $scheduleId = $schedule.id
    Write-Host "✅ Programme créé avec succès" -ForegroundColor Green
    Write-Host "ID: $scheduleId" -ForegroundColor Gray
    Write-Host "Type: $($schedule.periodType) - $($schedule.type)" -ForegroundColor Gray
    Write-Host "Période: $($schedule.startDate) → $($schedule.endDate)" -ForegroundColor Gray
    Write-Host "Statut: $($schedule.status)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de la création du programme:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $_.ErrorDetails.Message
    }
    exit 1
}

Write-Host ""

# 4. Lister tous les programmes
Write-Host "4. Liste de tous les programmes périodiques..." -ForegroundColor Yellow
try {
    $schedules = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules?page=1&limit=10" -Method GET -Headers $headers
    Write-Host "✅ Programmes récupérés: $($schedules.data.Count) programmes" -ForegroundColor Green
    foreach ($s in $schedules.data) {
        Write-Host "  - ID: $($s.id) | $($s.type) | $($s.status) | $($s.startDate) → $($s.endDate)" -ForegroundColor Gray
    }
} catch {
    Write-Host "❌ Erreur lors de la récupération des programmes:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

Write-Host ""

# 5. Obtenir les détails d'un programme
Write-Host "5. Détails du programme $scheduleId..." -ForegroundColor Yellow
try {
    $scheduleDetails = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method GET -Headers $headers
    Write-Host "✅ Détails récupérés" -ForegroundColor Green
    Write-Host "Département: $($scheduleDetails.department.name)" -ForegroundColor Gray
    Write-Host "Assignations journalières: $($scheduleDetails.dailyAssignments.Count)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de la récupération des détails:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

Write-Host ""

# 6. Obtenir le staff pour les assignations
Write-Host "6. Récupération du staff..." -ForegroundColor Yellow
try {
    $staffList = Invoke-RestMethod -Uri "$baseUrl/staff?limit=10" -Method GET -Headers $headers
    $staff = $staffList.data[0]
    $medecinChefId = $staff.id
    Write-Host "✅ Staff récupéré: $($staffList.data.Count) membres" -ForegroundColor Green
    Write-Host "Médecin chef sélectionné: $($staff.nom) $($staff.prenom) (ID: $medecinChefId)" -ForegroundColor Gray
    
    $permanentStaff = $staffList.data[1]
    $permanentId = $permanentStaff.id
    Write-Host "Permanent sélectionné: $($permanentStaff.nom) $($permanentStaff.prenom) (ID: $permanentId)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de la récupération du staff:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

Write-Host ""

# 7. Ajouter une assignation journalière
Write-Host "7. Ajout d'une assignation journalière..." -ForegroundColor Yellow
try {
    $assignmentDate = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
    $assignmentBody = @{
        date = $assignmentDate
        medecinChefId = $medecinChefId
        permanents = @(
            @{
                staffId = $permanentId
                shiftType = "JOURNEE_COMPLETE"
            }
        )
    } | ConvertTo-Json -Depth 10

    $assignment = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/days" -Method POST -Body $assignmentBody -Headers $headers
    Write-Host "✅ Assignation ajoutée avec succès" -ForegroundColor Green
    Write-Host "Date: $assignmentDate" -ForegroundColor Gray
    Write-Host "Médecin chef: $medecinChefId" -ForegroundColor Gray
    Write-Host "Permanents: 1" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de l'ajout de l'assignation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $_.ErrorDetails.Message
    }
}

Write-Host ""

# 8. Confirmer le programme
Write-Host "8. Confirmation du programme..." -ForegroundColor Yellow
try {
    $confirmResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/status?status=CONFIRMED" -Method PATCH -Headers $headers
    Write-Host "✅ Programme confirmé avec succès" -ForegroundColor Green
    Write-Host "Nouveau statut: $($confirmResponse.status)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de la confirmation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $_.ErrorDetails.Message
    }
}

Write-Host ""

# 9. Activer le programme
Write-Host "9. Activation du programme..." -ForegroundColor Yellow
try {
    $activateResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/status?status=ACTIVE" -Method PATCH -Headers $headers
    Write-Host "✅ Programme activé avec succès" -ForegroundColor Green
    Write-Host "Nouveau statut: $($activateResponse.status)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de l'activation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $_.ErrorDetails.Message
    }
}

Write-Host ""

# 10. Annuler le programme (pour pouvoir le supprimer ensuite)
Write-Host "10. Annulation du programme..." -ForegroundColor Yellow
try {
    $cancelResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/status?status=CANCELLED" -Method PATCH -Headers $headers
    Write-Host "✅ Programme annulé avec succès" -ForegroundColor Green
    Write-Host "Nouveau statut: $($cancelResponse.status)" -ForegroundColor Gray
} catch {
    Write-Host "❌ Erreur lors de l'annulation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

Write-Host ""

# 11. Créer un nouveau programme pour tester la suppression
Write-Host "11. Création d'un programme pour test de suppression..." -ForegroundColor Yellow
try {
    $createBody2 = @{
        periodType = "WEEKLY"
        startDate = $startDate
        endDate = $endDate
        type = "GARDE"
        departmentId = $departmentId
    } | ConvertTo-Json

    $schedule2 = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules" -Method POST -Body $createBody2 -Headers $headers
    $schedule2Id = $schedule2.id
    Write-Host "✅ Programme créé (ID: $schedule2Id)" -ForegroundColor Green
} catch {
    Write-Host "❌ Erreur lors de la création:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    $schedule2Id = $null
}

Write-Host ""

# 12. Supprimer le programme (si en statut DRAFT)
if ($schedule2Id) {
    Write-Host "12. Suppression du programme $schedule2Id (statut DRAFT)..." -ForegroundColor Yellow
    try {
        $deleteResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$schedule2Id" -Method DELETE -Headers $headers
        Write-Host "✅ Programme supprimé avec succès" -ForegroundColor Green
        Write-Host "Message: $($deleteResponse.message)" -ForegroundColor Gray
    } catch {
        Write-Host "❌ Erreur lors de la suppression:" -ForegroundColor Red
        Write-Host $_.Exception.Message -ForegroundColor Red
        if ($_.ErrorDetails.Message) {
            Write-Host "Détails:" -ForegroundColor Yellow
            $_.ErrorDetails.Message
        }
    }
}

Write-Host ""
Write-Host "=== TESTS TERMINÉS ===" -ForegroundColor Cyan

