# Test complet du workflow avec token ADMIN
# Teste : Medicament -> Stock -> Dispensation -> Facture -> Paiement

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$adminToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJ1c2VySWQiOjEsInJvbGUiOiJBRE1JTl9MT0NBTCIsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2MzYyODQwNSwiZXhwIjoxNzYzNjMyMDA1LCJqdGkiOiI0OTEyOTlmZS1lODFlLTRmMjEtOGU5Ni00NTkyNzA5MjdkN2QifQ.MUDD40rZ4lomYH47sIo5pae_wzOyj6DRu91U3Wz7bN8"

Write-Host "TEST WORKFLOW COMPLET - ADMIN" -ForegroundColor Cyan
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host ""

$headers = @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $adminToken"
}

# Variables
$medicamentId = $null
$entreeId = $null
$dispensationId = $null
$factureId = $null
$paiementId = $null

# ========================================
# 1. CREATION MEDICAMENT
# ========================================
Write-Host "1. Creation medicament..." -ForegroundColor Yellow
$medicamentBody = '{
    "nom": "Paracetamol 500mg Test",
    "dci": "Paracetamol",
    "forme": "Comprime",
    "dosage": "500mg",
    "unite": "comprime",
    "type": "MEDICAMENT",
    "categorie": "ANALGESIQUE",
    "voieAdministration": "ORALE",
    "prescriptionObligatoire": false,
    "prixAchat": 500,
    "prixVente": 1000
}'

try {
    $medicamentResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/medicaments" -Method Post -Headers $headers -Body $medicamentBody
    $medicamentId = $medicamentResponse.data.id
    Write-Host "OK - Medicament cree - ID: $medicamentId" -ForegroundColor Green
    Write-Host "   Prix vente: $($medicamentResponse.data.prixVente)" -ForegroundColor White
    Write-Host ""
} catch {
    Write-Host "ERREUR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ========================================
# 2. CREATION ENTREE STOCK
# ========================================
Write-Host "2. Creation entree stock..." -ForegroundColor Yellow
$entreeBody = @{
    type = "ACHAT"
    dateEntree = (Get-Date -Format "yyyy-MM-dd")
    fournisseur = "Fournisseur Test"
    numeroFacture = "FAC-TEST-001"
    lignes = @(
        @{
            medicamentId = $medicamentId
            quantite = 100
            prixUnitaire = 500
        }
    )
} | ConvertTo-Json -Depth 10

try {
    $entreeResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/entrees" -Method Post -Headers $headers -Body $entreeBody
    $entreeId = $entreeResponse.data.id
    Write-Host "OK - Entree creee - ID: $entreeId" -ForegroundColor Green
    Write-Host ""
    
    # Valider l'entree
    Write-Host "   Validation entree..." -ForegroundColor Yellow
    $validationResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/entrees/$entreeId/valider" -Method Patch -Headers $headers
    Write-Host "   OK - Entree validee" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "ERREUR: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ========================================
# 3. CREATION DISPENSATION
# ========================================
Write-Host "3. Creation dispensation..." -ForegroundColor Yellow

# Recuperer un patient
try {
    $patientsResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/patients" -Method Get -Headers $headers
    if (-not $patientsResponse.data.data -or $patientsResponse.data.data.Count -eq 0) {
        Write-Host "ERREUR - Aucun patient trouve" -ForegroundColor Red
        exit 1
    }
    $patientId = $patientsResponse.data.data[0].id
    Write-Host "   Patient trouve - ID: $patientId" -ForegroundColor White
} catch {
    Write-Host "ERREUR - Recuperation patient: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

$dispensationBody = @{
    patientId = $patientId
    lignes = @(
        @{
            medicamentId = $medicamentId
            quantitePrescrite = 10
            posologie = "1 comprime 3 fois par jour"
            duree = "5 jours"
        }
    )
} | ConvertTo-Json -Depth 10

try {
    $dispensationResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/dispensations" -Method Post -Headers $headers -Body $dispensationBody
    $dispensationId = $dispensationResponse.data.id
    Write-Host "OK - Dispensation creee - ID: $dispensationId" -ForegroundColor Green
    Write-Host ""
    
    # Effectuer la dispensation
    Write-Host "   Effectuation dispensation..." -ForegroundColor Yellow
    $ligneId = $dispensationResponse.data.lignes[0].id
    $dispenserBody = "{`"lignes`":[{`"ligneDispensationId`":$ligneId,`"quantiteDispensée`":10}]}"
    
    try {
        $dispenserResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/dispensations/$dispensationId/dispenser" -Method Post -Headers $headers -Body $dispenserBody
        Write-Host "   OK - Dispensation effectuee" -ForegroundColor Green
        Write-Host ""
    } catch {
        Write-Host "   ATTENTION - Erreur dispensation: $($_.Exception.Message)" -ForegroundColor Yellow
        Write-Host ""
    }
} catch {
    Write-Host "ERREUR - Creation dispensation: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# ========================================
# 4. GENERATION FACTURE
# ========================================
Write-Host "4. Generation facture depuis dispensation..." -ForegroundColor Yellow
try {
    $factureResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/facturation/factures/dispensation/$dispensationId" -Method Post -Headers $headers
    $factureId = $factureResponse.data.id
    Write-Host "OK - Facture generee - ID: $factureId" -ForegroundColor Green
    Write-Host "   Numero: $($factureResponse.data.numeroFacture)" -ForegroundColor White
    Write-Host "   Montant HT: $($factureResponse.data.montantHT)" -ForegroundColor White
    Write-Host "   Montant TVA: $($factureResponse.data.montantTVA)" -ForegroundColor White
    Write-Host "   Montant TTC: $($factureResponse.data.montantTTC)" -ForegroundColor White
    Write-Host "   Montant Restant: $($factureResponse.data.montantRestant)" -ForegroundColor White
    Write-Host ""
    
    if ($factureResponse.data.montantTTC -eq 0) {
        Write-Host "   ATTENTION - Montant TTC est 0!" -ForegroundColor Yellow
        Write-Host ""
    }
} catch {
    Write-Host "ERREUR - Generation facture: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "   Details: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
    Write-Host ""
    exit 1
}

# ========================================
# 5. ENREGISTREMENT PAIEMENT
# ========================================
if ($factureResponse.data.montantTTC -gt 0) {
    Write-Host "5. Enregistrement paiement..." -ForegroundColor Yellow
    $montantPaiement = $factureResponse.data.montantTTC
    $paiementBody = @{
        factureId = $factureId
        datePaiement = (Get-Date -Format "yyyy-MM-dd")
        montant = $montantPaiement
        modePaiement = "ESPECES"
        reference = "PAY-TEST-001"
    } | ConvertTo-Json

    try {
        $paiementResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/facturation/paiements" -Method Post -Headers $headers -Body $paiementBody
        $paiementId = $paiementResponse.data.id
        Write-Host "OK - Paiement enregistre - ID: $paiementId" -ForegroundColor Green
        Write-Host "   Montant: $($paiementResponse.data.montant)" -ForegroundColor White
        Write-Host "   Mode: $($paiementResponse.data.modePaiement)" -ForegroundColor White
        Write-Host ""
    } catch {
        Write-Host "ERREUR - Enregistrement paiement: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.ErrorDetails.Message) {
            Write-Host "   Details: $($_.ErrorDetails.Message)" -ForegroundColor Red
        }
        Write-Host ""
    }
} else {
    Write-Host "5. Paiement - SKIP (montant facture = 0)" -ForegroundColor Yellow
    Write-Host ""
}

# ========================================
# RESUME
# ========================================
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host "RESUME FINAL" -ForegroundColor Cyan
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host ""
Write-Host "Medicament: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($medicamentId) { "ID $medicamentId" } else { "Echec" })" -ForegroundColor White
Write-Host "Entree stock: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($entreeId) { "ID $entreeId (validee)" } else { "Echec" })" -ForegroundColor White
Write-Host "Dispensation: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($dispensationId) { "ID $dispensationId" } else { "Echec" })" -ForegroundColor White
Write-Host "Facture: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($factureId) { "ID $factureId - Montant: $($factureResponse.data.montantTTC)" } else { "Echec" })" -ForegroundColor White
Write-Host "Paiement: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($paiementId) { "ID $paiementId" } else { "Echec" })" -ForegroundColor White
Write-Host ""

