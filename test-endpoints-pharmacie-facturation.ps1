# Script de test complet pour les endpoints Pharmacie et Facturation
# Utilise les tokens ADMIN_LOCAL et PHARMACIEN fournis

$adminToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEyLCJ1c2VySWQiOjEsInJvbGUiOiJBRE1JTl9MT0NBTCIsInR5cGUiOiJzdGFmZiIsImVtYWlsIjoidHJ5cGhlbWFzYW5rQGdtYWlsLmNvbSIsImlhdCI6MTc2MzY0NjYwMCwiZXhwIjoxNzYzNjUwMjAwLCJqdGkiOiIxNWFkYzMyNS01MDZjLTQ2YjYtYTUxMi1kMjc1OTM5NTliYjgifQ.sw99LBMfaB2XYSy_NKxKsRVEuzdF1YQ15LwHpmxUN-0"
$pharmacienToken = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEzLCJ1c2VySWQiOjEsInJvbGUiOiJQSEFSTUFDSUVOIiwidHlwZSI6InN0YWZmIiwiZW1haWwiOiJwaGFybWFjaWVuLnRlc3RAZXhhbXBsZS5jb20iLCJpYXQiOjE3NjM2NDY4NDMsImV4cCI6MTc2MzY1MDQ0MywianRpIjoiOGZiNzc1MTgtMTU1YS00YTEzLWI3OWEtOGU3ODZhMDgwOTE2In0.P0eJXlkYdloXnB_L92sSAXRW5t4MJ2ySjhhwqU3djFY"

$baseUrl = "http://localhost:3000/api"

# Variables pour stocker les IDs créés
$medicamentId = $null
$entreeId = $null
$dispensationId = $null
$factureId = $null
$patientId = $null

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "TEST COMPLET - PHARMACIE & FACTURATION" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Fonction helper pour les requêtes
function Test-Endpoint {
    param(
        [string]$Method,
        [string]$Url,
        [string]$Token,
        [object]$Body = $null,
        [string]$Description
    )
    
    Write-Host "Test: $Description" -ForegroundColor Yellow
    Write-Host "   $Method $Url" -ForegroundColor Gray
    
    $headers = @{
        "Authorization" = "Bearer $Token"
        "Content-Type" = "application/json"
    }
    
    try {
        if ($Body) {
            $bodyJson = $Body | ConvertTo-Json -Depth 10
            $response = Invoke-RestMethod -Uri $Url -Method $Method -Headers $headers -Body $bodyJson
        } else {
            $response = Invoke-RestMethod -Uri $Url -Method $Method -Headers $headers
        }
        
        Write-Host "   OK - SUCCES" -ForegroundColor Green
        if ($response) {
            $response | ConvertTo-Json -Depth 5 | Write-Host
        }
        Write-Host ""
        return $response
    } catch {
        Write-Host "   ERREUR: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.ErrorDetails.Message) {
            Write-Host "   Détails: $($_.ErrorDetails.Message)" -ForegroundColor Red
        }
        Write-Host ""
        return $null
    }
}

# ========================================
# MODULE PHARMACIE
# ========================================

Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host "MODULE PHARMACIE" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# 1. Récupérer un patient existant pour les tests
Write-Host "Etape 1: Recuperer un patient existant..." -ForegroundColor Yellow
$patientsResponse = Test-Endpoint -Method "GET" -Url "$baseUrl/patients?page=1`&limit=1" -Token $adminToken -Description "GET /patients (pour obtenir un patientId)"
if ($patientsResponse -and $patientsResponse.data -and $patientsResponse.data.Count -gt 0) {
    $patientId = $patientsResponse.data[0].id
    Write-Host "   OK - Patient ID recupere: $patientId" -ForegroundColor Green
} else {
    Write-Host "   ATTENTION - Aucun patient trouve, creation d'un patient de test..." -ForegroundColor Yellow
    $newPatient = @{
        firstName = "Test"
        lastName = "Pharmacie"
        dateOfBirth = "1990-01-01"
        gender = "male"
        phone = "+243900000999"
        address = "Adresse test"
    }
    $patientResponse = Test-Endpoint -Method "POST" -Url "$baseUrl/patients" -Token $adminToken -Body $newPatient -Description "POST /patients (créer patient test)"
    if ($patientResponse -and $patientResponse.id) {
        $patientId = $patientResponse.id
        Write-Host "   OK - Patient cree avec ID: $patientId" -ForegroundColor Green
    }
}
Write-Host ""

# 2. MEDICAMENTS
Write-Host "SECTION MEDICAMENTS" -ForegroundColor Magenta
Write-Host ""

# 2.1 Créer un médicament (PHARMACIEN)
$medicamentBody = @{
    nom = "Paracétamol 500mg"
    dci = "Paracétamol"
    forme = "Comprimé"
    dosage = "500mg"
    unite = "comprimé"
    type = "MEDICAMENT"
    categorie = "ANALGESIQUE"
    voieAdministration = "ORALE"
    prescriptionObligatoire = $false
    prixAchat = 50
    prixVente = 100
    laboratoire = "Labo Test"
}
$medicamentResponse = Test-Endpoint -Method "POST" -Url "$baseUrl/pharmacie/medicaments" -Token $pharmacienToken -Body $medicamentBody -Description "POST /pharmacie/medicaments (créer médicament)"
if ($medicamentResponse -and $medicamentResponse.id) {
    $medicamentId = $medicamentResponse.id
    Write-Host "   Medicament ID: $medicamentId" -ForegroundColor Cyan
}

# 2.2 Lister les médicaments
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/medicaments?page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/medicaments (liste paginée)"

# 2.3 Rechercher des médicaments
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/medicaments?page=1`&limit=10`&search=paracetamol" -Token $pharmacienToken -Description "GET /pharmacie/medicaments?search=paracetamol"

# 2.4 Obtenir un médicament par ID
if ($medicamentId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/medicaments/$medicamentId" -Token $pharmacienToken -Description "GET /pharmacie/medicaments/:id"
}

# 3. STOCKS
Write-Host "SECTION STOCKS" -ForegroundColor Magenta
Write-Host ""

# 3.1 Lister les stocks
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/stocks?page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/stocks (liste paginée)"

# 3.2 Stocks avec filtre
if ($medicamentId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/stocks?medicamentId=$medicamentId" -Token $pharmacienToken -Description "GET /pharmacie/stocks?medicamentId=X"
}

# 3.3 Stocks faibles (alertes)
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/stocks/alertes" -Token $pharmacienToken -Description "GET /pharmacie/stocks/alertes"

# 3.4 Stocks faibles avec filtre
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/stocks?stockFaible=true" -Token $pharmacienToken -Description "GET /pharmacie/stocks?stockFaible=true"

# 4. ENTREES DE STOCK
Write-Host "SECTION ENTREES DE STOCK" -ForegroundColor Magenta
Write-Host ""

# 4.1 Créer une entrée de stock
if ($medicamentId) {
    $entreeBody = @{
        type = "ACHAT"
        dateEntree = (Get-Date -Format "yyyy-MM-dd")
        fournisseur = "Fournisseur ABC"
        numeroFacture = "FAC-2024-001"
        numeroBonReception = "BR-2024-001"
        lignes = @(
            @{
                medicamentId = $medicamentId
                quantite = 100
                prixUnitaire = 50
                lot = "LOT-2024-001"
                datePeremption = "2025-12-31"
                emplacement = "A1-B2"
            }
        )
        notes = "Entrée de test"
    }
    $entreeResponse = Test-Endpoint -Method "POST" -Url "$baseUrl/pharmacie/entrees" -Token $pharmacienToken -Body $entreeBody -Description "POST /pharmacie/entrees (créer entrée)"
    if ($entreeResponse -and $entreeResponse.id) {
        $entreeId = $entreeResponse.id
        Write-Host "   Entree ID: $entreeId" -ForegroundColor Cyan
    }
}

# 4.2 Valider une entrée (ADMIN_LOCAL)
if ($entreeId) {
    Test-Endpoint -Method "PATCH" -Url "$baseUrl/pharmacie/entrees/$entreeId/valider" -Token $adminToken -Description "PATCH /pharmacie/entrees/:id/valider"
}

# 5. DISPENSATIONS
Write-Host "SECTION DISPENSATIONS" -ForegroundColor Magenta
Write-Host ""

# 5.1 Créer une dispensation
if ($patientId -and $medicamentId) {
    $dispensationBody = @{
        patientId = $patientId
        lignes = @(
            @{
                medicamentId = $medicamentId
                quantitePrescrite = 10
                posologie = "1 comprimé 3 fois par jour"
                duree = "5 jours"
            }
        )
        notes = "Dispensation de test"
    }
    $dispensationResponse = Test-Endpoint -Method "POST" -Url "$baseUrl/pharmacie/dispensations" -Token $pharmacienToken -Body $dispensationBody -Description "POST /pharmacie/dispensations (créer dispensation)"
    if ($dispensationResponse -and $dispensationResponse.id) {
        $dispensationId = $dispensationResponse.id
        Write-Host "   Dispensation ID: $dispensationId" -ForegroundColor Cyan
        
        # 5.2 Effectuer la dispensation
        if ($dispensationResponse.lignes -and $dispensationResponse.lignes.Count -gt 0) {
            $ligneId = $dispensationResponse.lignes[0].id
            $dispenserBody = @{
                lignes = @(
                    @{
                        ligneDispensationId = $ligneId
                        'quantiteDispensée' = 10
                        notes = "Dispensation effectuee"
                    }
                )
            }
            Test-Endpoint -Method "POST" -Url "$baseUrl/pharmacie/dispensations/$dispensationId/dispenser" -Token $pharmacienToken -Body $dispenserBody -Description "POST /pharmacie/dispensations/:id/dispenser"
        }
    }
}

# 5.3 Lister les dispensations
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/dispensations?page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/dispensations (liste paginée)"

# 5.4 Dispensations par patient
if ($patientId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/dispensations/patient/$patientId" -Token $pharmacienToken -Description "GET /pharmacie/dispensations/patient/:id"
}

# 5.5 Dispensations avec filtres
Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/dispensations?statut=COMPLETE`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/dispensations?statut=COMPLETE"

# 6. INVENTAIRES
Write-Host "SECTION INVENTAIRES" -ForegroundColor Magenta
Write-Host ""

Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/inventaires?page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/inventaires (liste paginée)"

Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/inventaires?statut=EN_COURS`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/inventaires?statut=EN_COURS"

# 7. SORTIES
Write-Host "SECTION SORTIES" -ForegroundColor Magenta
Write-Host ""

Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/sorties?page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/sorties (liste paginée)"

Test-Endpoint -Method "GET" -Url "$baseUrl/pharmacie/sorties?type=DISPENSATION`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /pharmacie/sorties?type=DISPENSATION"

# ========================================
# MODULE FACTURATION
# ========================================

Write-Host ""
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host "MODULE FACTURATION" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""

# 8. FACTURES
Write-Host "SECTION FACTURES" -ForegroundColor Magenta
Write-Host ""

# 8.1 Créer une facture manuelle (ADMIN_LOCAL ou SECRETAIRE)
if ($patientId) {
    $factureBody = @{
        patientId = $patientId
        dateFacture = (Get-Date -Format "yyyy-MM-dd")
        dateEcheance = (Get-Date).AddDays(30).ToString("yyyy-MM-dd")
        lignes = @(
            @{
                type = "CONSULTATION"
                description = "Consultation médicale"
                quantite = 1
                prixUnitaire = 5000
                tauxTVA = 0
            },
            @{
                type = "MEDICAMENT"
                description = "Paracétamol 500mg"
                quantite = 10
                prixUnitaire = 100
                tauxTVA = 0
            }
        )
        notes = "Facture de test"
        conditionsPaiement = "Paiement à réception"
    }
    $factureResponse = Test-Endpoint -Method "POST" -Url "$baseUrl/facturation/factures" -Token $adminToken -Body $factureBody -Description "POST /facturation/factures (créer facture manuelle)"
    if ($factureResponse -and $factureResponse.id) {
        $factureId = $factureResponse.id
        Write-Host "   Facture ID: $factureId" -ForegroundColor Cyan
    }
}

# 8.2 Générer facture depuis dispensation (PHARMACIEN)
if ($dispensationId) {
    $factureDispResponse = Test-Endpoint -Method "POST" -Url "$baseUrl/facturation/factures/dispensation/$dispensationId" -Token $pharmacienToken -Description "POST /facturation/factures/dispensation/:id"
    if ($factureDispResponse -and $factureDispResponse.id) {
        if (-not $factureId) {
            $factureId = $factureDispResponse.id
        }
        Write-Host "   Facture depuis dispensation ID: $($factureDispResponse.id)" -ForegroundColor Cyan
    }
}

# 8.3 Lister les factures
Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures?page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/factures (liste paginée)"

# 8.4 Factures avec filtres
if ($patientId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures?patientId=$patientId`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/factures?patientId=X"
}

Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures?statut=VALIDEE`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/factures?statut=VALIDEE"

# 8.5 Obtenir une facture par ID
if ($factureId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures/$factureId" -Token $pharmacienToken -Description "GET /facturation/factures/:id"
    
    # 8.6 Valider une facture (ADMIN_LOCAL uniquement)
    Test-Endpoint -Method "PATCH" -Url "$baseUrl/facturation/factures/$factureId/valider" -Token $adminToken -Description "PATCH /facturation/factures/:id/valider"
}

# 9. PAIEMENTS
Write-Host "SECTION PAIEMENTS" -ForegroundColor Magenta
Write-Host ""

# 9.1 Enregistrer un paiement
if ($factureId) {
    # D'abord récupérer la facture pour connaître le montant
    $factureDetails = Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures/$factureId" -Token $pharmacienToken -Description "GET /facturation/factures/:id (pour obtenir le montant)"
    
    if ($factureDetails -and $factureDetails.montantNet) {
        $paiementBody = @{
            factureId = $factureId
            datePaiement = (Get-Date -Format "yyyy-MM-dd")
            montant = [math]::Min($factureDetails.montantNet, 1000)  # Paiement partiel si montant > 1000
            modePaiement = "ESPECES"
            reference = "REF-PAY-001"
            notes = "Paiement de test"
        }
        Test-Endpoint -Method "POST" -Url "$baseUrl/facturation/paiements" -Token $pharmacienToken -Body $paiementBody -Description "POST /facturation/paiements (enregistrer paiement)"
    }
}

# 9.2 Paiements d'une facture
if ($factureId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/paiements/facture/$factureId" -Token $pharmacienToken -Description "GET /facturation/paiements/facture/:id"
}

# 10. REMISES
Write-Host "SECTION REMISES" -ForegroundColor Magenta
Write-Host ""

# 10.1 Appliquer une remise (ADMIN_LOCAL uniquement)
if ($factureId) {
    $remiseBody = @{
        type = "POURCENTAGE"
        valeur = 10
        motif = "Remise de test"
    }
    Test-Endpoint -Method "POST" -Url "$baseUrl/facturation/factures/$factureId/remises" -Token $adminToken -Body $remiseBody -Description "POST /facturation/factures/:id/remises (appliquer remise)"
    
    # 10.2 Lister les remises d'une facture
    Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures/$factureId/remises" -Token $pharmacienToken -Description "GET /facturation/factures/:id/remises"
}

# 11. TARIFS
Write-Host "SECTION TARIFS" -ForegroundColor Magenta
Write-Host ""

Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/tarifs?page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/tarifs (liste paginée)"

Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/tarifs?isActive=true`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/tarifs?isActive=true"

# 12. ASSURANCES
Write-Host "SECTION ASSURANCES" -ForegroundColor Magenta
Write-Host ""

Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/assurances?page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/assurances (liste paginée)"

Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/assurances?isActive=true`&page=1`&limit=10" -Token $pharmacienToken -Description "GET /facturation/assurances?isActive=true"

# 13. EXPORT PDF (TODO)
Write-Host "SECTION EXPORT PDF" -ForegroundColor Magenta
Write-Host ""

if ($factureId) {
    Test-Endpoint -Method "GET" -Url "$baseUrl/facturation/factures/$factureId/pdf" -Token $pharmacienToken -Description "GET /facturation/factures/:id/pdf (export PDF - TODO)"
}

# ========================================
# RÉSUMÉ
# ========================================

Write-Host ""
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host "RÉSUMÉ DES TESTS" -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════" -ForegroundColor Cyan
Write-Host ""
Write-Host "IDs créés pendant les tests:" -ForegroundColor Yellow
Write-Host "  - Patient ID: $patientId" -ForegroundColor White
Write-Host "  - Médicament ID: $medicamentId" -ForegroundColor White
Write-Host "  - Entrée ID: $entreeId" -ForegroundColor White
Write-Host "  - Dispensation ID: $dispensationId" -ForegroundColor White
Write-Host "  - Facture ID: $factureId" -ForegroundColor White
Write-Host ""
Write-Host "OK - Tests termines!" -ForegroundColor Green

