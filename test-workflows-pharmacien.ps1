# Script de test complet des workflows PHARMACIEN
# Teste : Création médicaments, Stocks, Dispensations, Factures, Paiements

Write-Host "🧪 TEST DES WORKFLOWS COMPLETS - PHARMACIEN" -ForegroundColor Cyan
Write-Host "=" * 60 -ForegroundColor Cyan
Write-Host ""

# Étape 1 : Connexion du pharmacien
Write-Host "1️⃣ Connexion du pharmacien..." -ForegroundColor Yellow
$loginHeaders = @{ "Content-Type" = "application/json" }
$loginBody = @{
    email = "pharmacien.test@example.com"
    password = "Pharmacien123!"
} | ConvertTo-Json

try {
    $loginResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/staff/login" -Method Post -Headers $loginHeaders -Body $loginBody
    $pharmacienToken = $loginResponse.data.access_token
    $pharmacienId = $loginResponse.data.staff.id
    $userId = $loginResponse.data.staff.userId
    
    Write-Host "✅ Connexion réussie - Pharmacien ID: $pharmacienId" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "❌ Erreur de connexion: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
}

# Headers pour les requêtes authentifiées
$headers = @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $pharmacienToken"
}

# Variables pour stocker les IDs créés
$medicamentId = $null
$stockId = $null
$dispensationId = $null
$factureId = $null
$paiementId = $null

# ========================================
# 2. CRÉATION DE MÉDICAMENTS
# ========================================
Write-Host "2️⃣ Création d'un médicament..." -ForegroundColor Yellow
$medicamentBody = @{
    nom = "Paracétamol 500mg"
    dci = "Paracetamol"
    forme = "Comprimé"
    dosage = "500mg"
    unite = "comprimé"
    type = "MEDICAMENT"
    categorie = "Antalgique"
    voieAdministration = "Orale"
    prescriptionObligatoire = $false
    prixAchat = 500
    prixVente = 1000
    isActive = $true
} | ConvertTo-Json

try {
    $medicamentResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/medicaments" -Method Post -Headers $headers -Body $medicamentBody
    $medicamentId = $medicamentResponse.data.id
    Write-Host "✅ Médicament créé - ID: $medicamentId" -ForegroundColor Green
    Write-Host "   Nom: $($medicamentResponse.data.nom)" -ForegroundColor White
    Write-Host ""
} catch {
    Write-Host "❌ Erreur création médicament: $($_.Exception.Message)" -ForegroundColor Red
    if ($_.ErrorDetails.Message) {
        Write-Host "   Détails: $($_.ErrorDetails.Message)" -ForegroundColor Red
    }
    Write-Host ""
}

# ========================================
# 3. GESTION DES STOCKS - Création d'entrée
# ========================================
if ($medicamentId) {
    Write-Host "3️⃣ Création d'une entrée de stock..." -ForegroundColor Yellow
    $entreeBody = @{
        type = "ACHAT"
        dateEntree = (Get-Date -Format "yyyy-MM-dd")
        fournisseur = "Fournisseur Test"
        numeroFacture = "FAC-001"
        statut = "BROUILLON"
        lignes = @(
            @{
                medicamentId = $medicamentId
                quantite = 100
                prixUnitaire = 500
                prixTotal = 50000
            }
        )
    } | ConvertTo-Json

    try {
        $entreeResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/entrees" -Method Post -Headers $headers -Body $entreeBody
        $entreeId = $entreeResponse.data.id
        Write-Host "✅ Entrée de stock créée - ID: $entreeId" -ForegroundColor Green
        Write-Host "   Quantité: 100 unités" -ForegroundColor White
        Write-Host ""
        
        # Valider l'entrée
        Write-Host "   Validation de l'entrée..." -ForegroundColor Yellow
        try {
            $validationResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/entrees/$entreeId/valider" -Method Patch -Headers $headers
            Write-Host "   ✅ Entrée validée - Stock mis à jour" -ForegroundColor Green
            Write-Host ""
        } catch {
            Write-Host "   ⚠️ Erreur validation: $($_.Exception.Message)" -ForegroundColor Yellow
            Write-Host ""
        }
    } catch {
        Write-Host "❌ Erreur création entrée: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
    }
}

# ========================================
# 4. VÉRIFICATION DU STOCK
# ========================================
if ($medicamentId) {
    Write-Host "4️⃣ Vérification du stock..." -ForegroundColor Yellow
    try {
        $stockResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/stocks?medicamentId=$medicamentId" -Method Get -Headers $headers
        if ($stockResponse.data -and $stockResponse.data.Count -gt 0) {
            $stock = $stockResponse.data[0]
            $stockId = $stock.id
            Write-Host "✅ Stock trouvé - ID: $stockId" -ForegroundColor Green
            Write-Host "   Quantité disponible: $($stock.quantiteDisponible)" -ForegroundColor White
            Write-Host ""
        } else {
            Write-Host "⚠️ Aucun stock trouvé pour ce médicament" -ForegroundColor Yellow
            Write-Host ""
        }
    } catch {
        Write-Host "❌ Erreur vérification stock: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
    }
}

# ========================================
# 5. CRÉATION D'UNE DISPENSATION
# ========================================
if ($medicamentId) {
    Write-Host "5️⃣ Création d'une dispensation..." -ForegroundColor Yellow
    
    # D'abord, récupérer un patient (on suppose qu'il existe au moins un patient)
    try {
        $patientsResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/patients" -Method Get -Headers $headers
        if ($patientsResponse.data -and $patientsResponse.data.Count -gt 0) {
            $patientId = $patientsResponse.data[0].id
            Write-Host "   Patient trouvé - ID: $patientId" -ForegroundColor White
            
            # Récupérer une ordonnance si elle existe
            $ordonnancesResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/ordonnances" -Method Get -Headers $headers
            $ordonnanceId = $null
            if ($ordonnancesResponse.data -and $ordonnancesResponse.data.items -and $ordonnancesResponse.data.items.Count -gt 0) {
                $ordonnanceId = $ordonnancesResponse.data.items[0].id
                Write-Host "   Ordonnance trouvée - ID: $ordonnanceId" -ForegroundColor White
            }
            
            $dispensationBody = @{
                patientId = $patientId
                ordonnanceId = $ordonnanceId
                dateDispensation = (Get-Date -Format "yyyy-MM-dd")
                lignes = @(
                    @{
                        medicamentId = $medicamentId
                        quantitePrescrite = 10
                        posologie = "1 comprimé 3 fois par jour"
                        duree = "5 jours"
                    }
                )
            } | ConvertTo-Json

            try {
                $dispensationResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/dispensations" -Method Post -Headers $headers -Body $dispensationBody
                $dispensationId = $dispensationResponse.data.id
                Write-Host "✅ Dispensation créée - ID: $dispensationId" -ForegroundColor Green
                Write-Host ""
                
                # Effectuer la dispensation
                Write-Host "   Effectuation de la dispensation..." -ForegroundColor Yellow
                $dispenserBody = @{
                    lignes = @(
                        @{
                            ligneDispensationId = $dispensationResponse.data.lignes[0].id
                            quantiteDispensee = 10
                        }
                    )
                } | ConvertTo-Json -Depth 10
                
                try {
                    $dispenserResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/pharmacie/dispensations/$dispensationId/dispenser" -Method Post -Headers $headers -Body $dispenserBody
                    Write-Host "   ✅ Dispensation effectuée" -ForegroundColor Green
                    Write-Host ""
                } catch {
                    Write-Host "   ⚠️ Erreur dispensation: $($_.Exception.Message)" -ForegroundColor Yellow
                    Write-Host ""
                }
            } catch {
                Write-Host "❌ Erreur création dispensation: $($_.Exception.Message)" -ForegroundColor Red
                if ($_.ErrorDetails.Message) {
                    Write-Host "   Détails: $($_.ErrorDetails.Message)" -ForegroundColor Red
                }
                Write-Host ""
            }
        } else {
            Write-Host "⚠️ Aucun patient trouvé - Impossible de créer une dispensation" -ForegroundColor Yellow
            Write-Host ""
        }
    } catch {
        Write-Host "❌ Erreur récupération patient: $($_.Exception.Message)" -ForegroundColor Red
        Write-Host ""
    }
}

# ========================================
# 6. GÉNÉRATION D'UNE FACTURE
# ========================================
if ($dispensationId) {
    Write-Host "6️⃣ Génération d'une facture depuis la dispensation..." -ForegroundColor Yellow
    try {
        $factureResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/facturation/factures/dispensation/$dispensationId" -Method Post -Headers $headers
        $factureId = $factureResponse.data.id
        Write-Host "✅ Facture générée - ID: $factureId" -ForegroundColor Green
        Write-Host "   Numéro: $($factureResponse.data.numeroFacture)" -ForegroundColor White
        Write-Host "   Montant TTC: $($factureResponse.data.montantTTC)" -ForegroundColor White
        Write-Host ""
    } catch {
        Write-Host "❌ Erreur génération facture: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.ErrorDetails.Message) {
            Write-Host "   Détails: $($_.ErrorDetails.Message)" -ForegroundColor Red
        }
        Write-Host ""
    }
}

# ========================================
# 7. ENREGISTREMENT D'UN PAIEMENT
# ========================================
if ($factureId) {
    Write-Host "7️⃣ Enregistrement d'un paiement..." -ForegroundColor Yellow
    $paiementBody = @{
        factureId = $factureId
        datePaiement = (Get-Date -Format "yyyy-MM-dd")
        montant = 10000
        modePaiement = "ESPECES"
        reference = "PAY-001"
    } | ConvertTo-Json

    try {
        $paiementResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/facturation/paiements" -Method Post -Headers $headers -Body $paiementBody
        $paiementId = $paiementResponse.data.id
        Write-Host "✅ Paiement enregistré - ID: $paiementId" -ForegroundColor Green
        Write-Host "   Montant: $($paiementResponse.data.montant)" -ForegroundColor White
        Write-Host "   Mode: $($paiementResponse.data.modePaiement)" -ForegroundColor White
        Write-Host ""
    } catch {
        Write-Host "❌ Erreur enregistrement paiement: $($_.Exception.Message)" -ForegroundColor Red
        if ($_.ErrorDetails.Message) {
            Write-Host "   Détails: $($_.ErrorDetails.Message)" -ForegroundColor Red
        }
        Write-Host ""
    }
}

# ========================================
# RÉSUMÉ
# ========================================
Write-Host "=" * 60 -ForegroundColor Cyan
Write-Host "📊 RÉSUMÉ DES TESTS" -ForegroundColor Cyan
Write-Host "=" * 60 -ForegroundColor Cyan
Write-Host ""
Write-Host "✅ Médicament créé: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($medicamentId) { "ID $medicamentId" } else { "❌ Échec" })" -ForegroundColor White
Write-Host "✅ Stock géré: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($stockId) { "ID $stockId" } else { "⚠️ Partiel" })" -ForegroundColor White
Write-Host "✅ Dispensation créée: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($dispensationId) { "ID $dispensationId" } else { "❌ Échec" })" -ForegroundColor White
Write-Host "✅ Facture générée: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($factureId) { "ID $factureId" } else { "❌ Échec" })" -ForegroundColor White
Write-Host "✅ Paiement enregistré: " -NoNewline -ForegroundColor Green
Write-Host "$(if ($paiementId) { "ID $paiementId" } else { "Echec" })" -ForegroundColor White
Write-Host ""

