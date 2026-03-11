# Script de test complet des workflows PHARMACIEN (Version corrigee)
# Teste : Creation medicaments, Stocks, Dispensations, Factures, Paiements

$ErrorActionPreference = "Continue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "TEST DES WORKFLOWS COMPLETS - PHARMACIEN" -ForegroundColor Cyan
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host ""

# Etape 1 : Connexion du pharmacien
Write-Host "1. Connexion du pharmacien..." -ForegroundColor Yellow
$loginHeaders = @{ "Content-Type" = "application/json" }
$loginBody = '{"email":"pharmacien.test@example.com","password":"Pharmacien123!"}'

try {
    $loginResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/staff/login" -Method Post -Headers $loginHeaders -Body $loginBody
    $pharmacienToken = $loginResponse.data.access_token
    $pharmacienId = $loginResponse.data.staff.id
    $userId = $loginResponse.data.staff.userId
    
    Write-Host "OK - Connexion reussie - Pharmacien ID: $pharmacienId" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "ERREUR - Connexion: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Headers pour les requetes authentifiees
$headers = @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $pharmacienToken"
}

# Variables pour stocker les IDs crees
$medicamentId = $null
$stockId = $null
$dispensationId = $null
$factureId = $null
$paiementId = $null

# ========================================
# 2. CREATION DE MEDICAMENTS
# ========================================
Write-Host "2. Creation d'un medicament..." -ForegroundColor Yellow
$medicamentBody = '{
    "nom": "Paracetamol 500mg",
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
    Write-Host "   Nom: $($medicamentResponse.data.nom)" -ForegroundColor White
    Write-Host ""
} catch {
    Write-Host "ERREUR - Creation medicament: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "   Details: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
    Write-Host ""
}

# ========================================
# 3. GESTION DES STOCKS - Creation d'entree
# ========================================
if ($medicamentId) {
    Write-Host "3. Creation d'une entree de stock..." -ForegroundColor Yellow
    $entreeBody = @{
        type = "ACHAT"
        dateEntree = (Get-Date -Format "yyyy-MM-dd")
        fournisseur = "Fournisseur Test"
        numeroFacture = "FAC-001"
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
        Write-Host "OK - Entree de stock creee - ID: $entreeId" -ForegroundColor Green
        Write-Host "   Quantite: 100 unites" -ForegroundColor White
        Write-Host ""
        
        # Valider l'entree
        Write-Host "   Validation de l'entree..." -ForegroundColor Yellow
        try {
            $validationResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/entrees/$entreeId/valider" -Method Patch -Headers $headers
            Write-Host "   OK - Entree validee - Stock mis a jour" -ForegroundColor Green
            Write-Host ""
        } catch {
            Write-Host "   ATTENTION - Erreur validation: $($_.Exception.Message)" -ForegroundColor Yellow
            Write-Host ""
        }
    } catch {
        Write-Host "ERREUR - Creation entree: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
    }
}

# ========================================
# 4. VERIFICATION DU STOCK
# ========================================
if ($medicamentId) {
    Write-Host "4. Verification du stock..." -ForegroundColor Yellow
    try {
        $stockResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/stocks?medicamentId=$medicamentId" -Method Get -Headers $headers
        if ($stockResponse.data -and $stockResponse.data.Count -gt 0) {
            $stock = $stockResponse.data[0]
            $stockId = $stock.id
            Write-Host "OK - Stock trouve - ID: $stockId" -ForegroundColor Green
            Write-Host "   Quantite disponible: $($stock.quantiteDisponible)" -ForegroundColor White
            Write-Host ""
        } else {
            Write-Host "ATTENTION - Aucun stock trouve pour ce medicament" -ForegroundColor Yellow
            Write-Host ""
        }
    } catch {
        Write-Host "ERREUR - Verification stock: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
    }
}

# ========================================
# 5. CREATION D'UNE DISPENSATION
# ========================================
if ($medicamentId) {
    Write-Host "5. Creation d'une dispensation..." -ForegroundColor Yellow
    
    # D'abord, recuperer un patient
    try {
        $patientsResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/patients" -Method Get -Headers $headers
        if ($patientsResponse.data.data -and $patientsResponse.data.data.Count -gt 0) {
            $patientId = $patientsResponse.data.data[0].id
            Write-Host "   Patient trouve - ID: $patientId" -ForegroundColor White
            
            # Creer une dispensation avec les lignes directement (sans ordonnance)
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
                Write-Host "   Effectuation de la dispensation..." -ForegroundColor Yellow
                $ligneId = $dispensationResponse.data.lignes[0].id
                $dispenserBody = @{
                    lignes = @(
                        @{
                            ligneDispensationId = $ligneId
                            quantiteDispensee = 10
                        }
                    )
                } | ConvertTo-Json -Depth 10
                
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
                if ($_.ErrorDetails.Message) {
                    Write-Host "   Details: $($_.ErrorDetails.Message)" -ForegroundColor Red
                }
                Write-Host ""
            }
        } else {
            Write-Host "ATTENTION - Aucun patient trouve - Impossible de creer une dispensation" -ForegroundColor Yellow
            Write-Host ""
        }
    } catch {
        Write-Host "ERREUR - Recuperation patient: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
    }
}

# ========================================
# 6. GENERATION D'UNE FACTURE
# ========================================
if ($dispensationId) {
    Write-Host "6. Generation d'une facture depuis la dispensation..." -ForegroundColor Yellow
    try {
        $factureResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/facturation/factures/dispensation/$dispensationId" -Method Post -Headers $headers
        $factureId = $factureResponse.data.id
        Write-Host "OK - Facture generee - ID: $factureId" -ForegroundColor Green
        Write-Host "   Numero: $($factureResponse.data.numeroFacture)" -ForegroundColor White
        Write-Host "   Montant TTC: $($factureResponse.data.montantTTC)" -ForegroundColor White
        Write-Host ""
    } catch {
        Write-Host "ERREUR - Generation facture: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.ErrorDetails.Message) {
            Write-Host "   Details: $($_.ErrorDetails.Message)" -ForegroundColor Red
        }
        Write-Host ""
    }
}

# ========================================
# 7. ENREGISTREMENT D'UN PAIEMENT
# ========================================
if ($factureId) {
    Write-Host "7. Enregistrement d'un paiement..." -ForegroundColor Yellow
    
    # Recuperer la facture pour connaitre le montant
    try {
        $factureDetails = Invoke-RestMethod -Uri "http://localhost:3000/api/facturation/factures/$factureId" -Method Get -Headers $headers
        $montantFacture = $factureDetails.data.montantRestant
        if ($montantFacture -eq 0) {
            $montantFacture = $factureDetails.data.montantTTC
        }
        Write-Host "   Montant facture: $montantFacture" -ForegroundColor White
    } catch {
        $montantFacture = 1000  # Montant par defaut
        Write-Host "   Utilisation montant par defaut: $montantFacture" -ForegroundColor Yellow
    }
    
    $paiementBody = @{
        factureId = $factureId
        datePaiement = (Get-Date -Format "yyyy-MM-dd")
        montant = $montantFacture
        modePaiement = "ESPECES"
        reference = "PAY-001"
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
}

# ========================================
# RESUME
# ========================================
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host "RESUME DES TESTS" -ForegroundColor Cyan
Write-Host ("=" * 60) -ForegroundColor Cyan
Write-Host ""
Write-Host "Medicament cree: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($medicamentId) { "ID $medicamentId" } else { "Echec" })" -ForegroundColor White
Write-Host "Stock gere: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($stockId) { "ID $stockId" } else { "Partiel" })" -ForegroundColor White
Write-Host "Dispensation creee: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($dispensationId) { "ID $dispensationId" } else { "Echec" })" -ForegroundColor White
Write-Host "Facture generee: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($factureId) { "ID $factureId" } else { "Echec" })" -ForegroundColor White
Write-Host "Paiement enregistre: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($paiementId) { "ID $paiementId" } else { "Echec" })" -ForegroundColor White
Write-Host ""

