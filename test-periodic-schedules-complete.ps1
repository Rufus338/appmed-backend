# Script PowerShell complet pour tester les endpoints Periodic Schedules
# Récupère toutes les données nécessaires et teste tous les champs

$baseUrl = "http://localhost:3000/api"
$email = "tryphemasank@gmail.com"
$password = "Tryphene2024."

Write-Host "=== TEST COMPLET DES ENDPOINTS PERIODIC SCHEDULES ===" -ForegroundColor Cyan
Write-Host ""

# 1. Login
Write-Host "1. Authentification..." -ForegroundColor Yellow
try {
    $loginBody = @{
        email = $email
        password = $password
    } | ConvertTo-Json

    $loginResponse = Invoke-RestMethod -Uri "$baseUrl/auth/unified-login" -Method POST -Body $loginBody -ContentType "application/json"
    
    $token = $loginResponse.data.access_token
    if (-not $token) {
        throw "Token non trouvé dans la réponse"
    }
    
    $headers = @{
        "Authorization" = "Bearer $token"
        "Content-Type" = "application/json"
    }
    Write-Host "✅ Authentification réussie" -ForegroundColor Green
    Write-Host "   User Type: $($loginResponse.data.user_type)" -ForegroundColor Gray
    Write-Host "   Role: $($loginResponse.data.staff.role)" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Erreur d'authentification:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host $_.ErrorDetails.Message -ForegroundColor Yellow
    }
    exit 1
}

# 2. Obtenir les départements
Write-Host "2. Récupération des départements..." -ForegroundColor Yellow
try {
    $departmentsResponse = Invoke-RestMethod -Uri "$baseUrl/department" -Method GET -Headers $headers
    if ($departmentsResponse.data) {
        $departments = $departmentsResponse.data
    } elseif ($departmentsResponse -is [Array]) {
        $departments = $departmentsResponse
    } else {
        $departments = @($departmentsResponse)
    }
    
    Write-Host "✅ Départements récupérés: $($departments.Count) départements" -ForegroundColor Green
    
    # Afficher les départements disponibles
    Write-Host "   Départements disponibles:" -ForegroundColor Gray
    foreach ($dept in $departments) {
        Write-Host "     - ID: $($dept.id) | $($dept.name) ($($dept.code))" -ForegroundColor DarkGray
        if ($dept.hasSurgicalBlock) {
            Write-Host "       🏥 Bloc opératoire disponible" -ForegroundColor DarkGray
        }
    }
    
    $departmentId = $departments[0].id
    $selectedDept = $departments[0]
    Write-Host ""
    Write-Host "   ✅ Département sélectionné: $($selectedDept.name) (ID: $departmentId)" -ForegroundColor Green
    if ($selectedDept.hasSurgicalBlock) {
        Write-Host "   🏥 Ce département a un bloc opératoire" -ForegroundColor Cyan
    }
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la récupération des départements:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
}

# 3. Obtenir le staff (avec tous les détails)
Write-Host "3. Récupération du staff..." -ForegroundColor Yellow
try {
    $staffResponse = Invoke-RestMethod -Uri "$baseUrl/staff?limit=100" -Method GET -Headers $headers
    
    # Gérer différentes structures de réponse
    if ($staffResponse.data) {
        $staffList = $staffResponse.data
    } elseif ($staffResponse.items) {
        $staffList = $staffResponse.items
    } elseif ($staffResponse -is [Array]) {
        $staffList = $staffResponse
    } else {
        $staffList = @($staffResponse)
    }
    
    Write-Host "✅ Staff récupéré: $($staffList.Count) membres" -ForegroundColor Green
    Write-Host ""
    
    # Afficher les staff disponibles
    Write-Host "   Staff disponibles:" -ForegroundColor Gray
    $index = 0
    foreach ($s in $staffList) {
        $index++
        Write-Host "     $index. ID: $($s.id) | $($s.nom) $($s.prenom) | Role: $($s.role)" -ForegroundColor DarkGray
        if ($s.speciality) {
            Write-Host "        Spécialité: $($s.speciality)" -ForegroundColor DarkGray
        }
    }
    Write-Host ""
    
    # Sélectionner un médecin chef (de préférence un médecin)
    $medecinChef = $staffList | Where-Object { $_.role -like "*MEDECIN*" -or $_.role -like "*ADMIN*" } | Select-Object -First 1
    if (-not $medecinChef) {
        $medecinChef = $staffList[0]
    }
    $medecinChefId = $medecinChef.id
    
    # Sélectionner des permanents (au moins 2)
    $permanents = $staffList | Where-Object { $_.id -ne $medecinChefId } | Select-Object -First 2
    if ($permanents.Count -lt 2) {
        $permanents = $staffList | Select-Object -First 2
    }
    
    # Sélectionner des gardiens (au moins 2)
    $gardiens = $staffList | Where-Object { $_.id -ne $medecinChefId -and $_.id -notin $permanents.id } | Select-Object -First 2
    if ($gardiens.Count -lt 2) {
        $gardiens = $staffList | Where-Object { $_.id -notin ($permanents.id + $medecinChefId) } | Select-Object -First 2
    }
    
    Write-Host "   ✅ Médecin chef sélectionné:" -ForegroundColor Green
    Write-Host "      ID: $medecinChefId | $($medecinChef.nom) $($medecinChef.prenom) | $($medecinChef.role)" -ForegroundColor Gray
    
    Write-Host "   ✅ Permanents sélectionnés ($($permanents.Count)):" -ForegroundColor Green
    foreach ($p in $permanents) {
        Write-Host "      - ID: $($p.id) | $($p.nom) $($p.prenom)" -ForegroundColor Gray
    }
    
    Write-Host "   ✅ Gardiens sélectionnés ($($gardiens.Count)):" -ForegroundColor Green
    foreach ($g in $gardiens) {
        Write-Host "      - ID: $($g.id) | $($g.nom) $($g.prenom)" -ForegroundColor Gray
    }
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la récupération du staff:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host $_.ErrorDetails.Message -ForegroundColor Yellow
    }
    exit 1
}

# 4. Créer un programme périodique (WEEKLY) - PERMANENCE
Write-Host "4. Création d'un programme périodique (WEEKLY - PERMANENCE)..." -ForegroundColor Yellow
try {
    $startDate = (Get-Date).ToString("yyyy-MM-dd")
    $endDate = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
    
    $createBody = @{
        periodType = "WEEKLY"
        startDate = $startDate
        endDate = $endDate
        type = "PERMANENCE"
        departmentId = $departmentId
        notes = "Programme de test hebdomadaire - PERMANENCE - Créé le $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
    } | ConvertTo-Json

    Write-Host "   Données envoyées:" -ForegroundColor Gray
    Write-Host "     - periodType: WEEKLY" -ForegroundColor DarkGray
    Write-Host "     - startDate: $startDate" -ForegroundColor DarkGray
    Write-Host "     - endDate: $endDate" -ForegroundColor DarkGray
    Write-Host "     - type: PERMANENCE" -ForegroundColor DarkGray
    Write-Host "     - departmentId: $departmentId" -ForegroundColor DarkGray
    Write-Host "     - notes: $(($createBody | ConvertFrom-Json).notes)" -ForegroundColor DarkGray
    Write-Host ""
    
    $schedule = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules" -Method POST -Body $createBody -Headers $headers
    
    # Gérer la structure de réponse
    if ($schedule.data) {
        $scheduleData = $schedule.data
    } else {
        $scheduleData = $schedule
    }
    
    $scheduleId = $scheduleData.id
    Write-Host "✅ Programme créé avec succès" -ForegroundColor Green
    Write-Host "   ID: $scheduleId" -ForegroundColor Gray
    Write-Host "   Public ID: $($scheduleData.publicId)" -ForegroundColor Gray
    Write-Host "   Type: $($scheduleData.periodType) - $($scheduleData.type)" -ForegroundColor Gray
    Write-Host "   Période: $($scheduleData.startDate) → $($scheduleData.endDate)" -ForegroundColor Gray
    Write-Host "   Statut: $($scheduleData.status)" -ForegroundColor Gray
    Write-Host "   Département: $($scheduleData.department.name)" -ForegroundColor Gray
    if ($scheduleData.notes) {
        Write-Host "   Notes: $($scheduleData.notes)" -ForegroundColor Gray
    }
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la création du programme:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $errorJson = $_.ErrorDetails.Message | ConvertFrom-Json
        Write-Host "  Message: $($errorJson.message)" -ForegroundColor Yellow
        Write-Host "  Status: $($errorJson.statusCode)" -ForegroundColor Yellow
    }
    exit 1
}

# 5. Ajouter une assignation journalière (PERMANENCE)
Write-Host "5. Ajout d'une assignation journalière (PERMANENCE)..." -ForegroundColor Yellow
try {
    $assignmentDate = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
    
    $permanentsBody = @()
    foreach ($p in $permanents) {
        $permanentsBody += @{
            staffId = $p.id
            shiftType = "JOURNEE_COMPLETE"
            notes = "Permanent assigné"
        }
    }
    
    $assignmentBody = @{
        date = $assignmentDate
        medecinChefId = $medecinChefId
        permanents = $permanentsBody
    } | ConvertTo-Json -Depth 10

    Write-Host "   Données envoyées:" -ForegroundColor Gray
    Write-Host "     - date: $assignmentDate" -ForegroundColor DarkGray
    Write-Host "     - medecinChefId: $medecinChefId" -ForegroundColor DarkGray
    Write-Host "     - permanents: $($permanentsBody.Count) membres" -ForegroundColor DarkGray
    Write-Host ""
    
    $assignment = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/days" -Method POST -Body $assignmentBody -Headers $headers
    
    Write-Host "✅ Assignation ajoutée avec succès" -ForegroundColor Green
    Write-Host "   Date: $assignmentDate" -ForegroundColor Gray
    Write-Host "   Médecin chef: $medecinChefId ($($medecinChef.nom) $($medecinChef.prenom))" -ForegroundColor Gray
    Write-Host "   Permanents: $($permanentsBody.Count)" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de l'ajout de l'assignation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "Détails:" -ForegroundColor Yellow
        $errorJson = $_.ErrorDetails.Message | ConvertFrom-Json
        Write-Host "  Message: $($errorJson.message)" -ForegroundColor Yellow
    }
}

# 6. Récupérer les détails du programme
Write-Host "6. Récupération des détails du programme $scheduleId..." -ForegroundColor Yellow
try {
    $scheduleDetails = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId" -Method GET -Headers $headers
    
    if ($scheduleDetails.data) {
        $details = $scheduleDetails.data
    } else {
        $details = $scheduleDetails
    }
    
    Write-Host "✅ Détails récupérés" -ForegroundColor Green
    Write-Host "   Département: $($details.department.name)" -ForegroundColor Gray
    Write-Host "   Assignations journalières: $($details.dailyAssignments.Count)" -ForegroundColor Gray
    if ($details.dailyAssignments.Count -gt 0) {
        $firstAssignment = $details.dailyAssignments[0]
        Write-Host "   Première assignation:" -ForegroundColor Gray
        Write-Host "     - Date: $($firstAssignment.date)" -ForegroundColor DarkGray
        if ($firstAssignment.medecinChef) {
            Write-Host "     - Médecin chef: $($firstAssignment.medecinChef.nom) $($firstAssignment.medecinChef.prenom)" -ForegroundColor DarkGray
        }
        if ($firstAssignment.staffAssignments) {
            Write-Host "     - Staff assignés: $($firstAssignment.staffAssignments.Count)" -ForegroundColor DarkGray
        }
    }
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la récupération des détails:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# 7. Lister tous les programmes
Write-Host "7. Liste de tous les programmes périodiques..." -ForegroundColor Yellow
try {
    $schedules = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules?page=1&limit=10" -Method GET -Headers $headers
    
    if ($schedules.data) {
        $schedulesList = $schedules.data
        $meta = $schedules.meta
    } elseif ($schedules -is [Array]) {
        $schedulesList = $schedules
        $meta = $null
    } else {
        $schedulesList = @($schedules)
        $meta = $null
    }
    
    Write-Host "✅ Programmes récupérés: $($schedulesList.Count) programmes" -ForegroundColor Green
    if ($meta) {
        Write-Host "   Total: $($meta.total) | Page: $($meta.page)/$($meta.totalPages)" -ForegroundColor Gray
    }
    foreach ($s in $schedulesList) {
        Write-Host "   - ID: $($s.id) | $($s.type) | $($s.status) | $($s.startDate) → $($s.endDate)" -ForegroundColor Gray
    }
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la récupération des programmes:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}

# 8. Confirmer le programme
Write-Host "8. Confirmation du programme $scheduleId..." -ForegroundColor Yellow
try {
    $confirmResponse = Invoke-RestMethod -Uri "$baseUrl/periodic-schedules/$scheduleId/status?status=CONFIRMED" -Method PATCH -Headers $headers
    
    if ($confirmResponse.data) {
        $confirmed = $confirmResponse.data
    } else {
        $confirmed = $confirmResponse
    }
    
    Write-Host "✅ Programme confirmé avec succès" -ForegroundColor Green
    Write-Host "   Nouveau statut: $($confirmed.status)" -ForegroundColor Gray
    Write-Host ""
} catch {
    Write-Host "❌ Erreur lors de la confirmation:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host $_.ErrorDetails.Message -ForegroundColor Yellow
    }
}

Write-Host "=== TESTS TERMINÉS ===" -ForegroundColor Cyan
Write-Host ""

