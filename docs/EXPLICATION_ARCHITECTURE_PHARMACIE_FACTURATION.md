# 📚 Explication Détaillée : Architecture Pharmacie et Facturation

## 🎯 Vue d'Ensemble

Ce document explique en détail l'architecture proposée pour intégrer deux nouveaux modules critiques dans votre application AppMed : **Pharmacie** et **Facturation**. Ces modules complètent le workflow médical existant en gérant les stocks de médicaments et la facturation des prestations.

---

## 1️⃣ Pourquoi Ces Modules ?

### Contexte Médical Complet

Dans une structure de santé, après une consultation médicale, le workflow typique est :

```
Patient arrive → Consultation → Diagnostic → Prescription (Ordonnance) 
→ Dispensation de médicaments → Facturation → Paiement
```

**Actuellement**, votre application gère :
- ✅ Consultations
- ✅ Ordonnances (prescriptions)
- ✅ Examens
- ✅ Hospitalisations

**Manque** :
- ❌ Gestion des stocks de médicaments
- ❌ Dispensation des médicaments prescrits
- ❌ Facturation des prestations
- ❌ Gestion des paiements

### Objectifs des Nouveaux Modules

1. **Module Pharmacie** :
   - Gérer l'inventaire des médicaments et consommables
   - Suivre les entrées/sorties de stock
   - Dispenser les médicaments prescrits aux patients
   - Alerter sur les stocks faibles

2. **Module Facturation** :
   - Générer des factures pour les prestations médicales
   - Gérer les paiements (espèces, chèque, mobile money, etc.)
   - Appliquer des remises et gérer les assurances
   - Produire des rapports financiers

---

## 2️⃣ Architecture Générale

### 2.1 Principe de Design : Domain-Driven Design (DDD)

**Pourquoi DDD ?**
- Votre application gère des domaines métier complexes (médical, pharmaceutique, financier)
- Chaque domaine a ses propres règles et contraintes
- DDD permet de séparer clairement les responsabilités

**Bounded Contexts (Contextes Délimités)** :

```
┌─────────────────────────────────────┐
│  CONTEXT MÉDICAL (existant)        │
│  - Consultation                     │
│  - Ordonnance                       │
│  - Examen                           │
└─────────────────────────────────────┘
           │
           ├──────────────────────────┐
           │                           │
┌──────────▼──────────┐    ┌──────────▼──────────┐
│ CONTEXT PHARMACIE   │    │ CONTEXT FACTURATION│
│ - Médicament        │    │ - Facture          │
│ - Stock             │    │ - Paiement         │
│ - Dispensation      │    │ - Remise           │
└─────────────────────┘    └────────────────────┘
```

Chaque contexte est **indépendant** mais peut **communiquer** via des événements ou des références.

### 2.2 Multi-Tenancy (Multi-Location)

**Concept** : Chaque structure de santé (User) a ses propres données isolées.

```
Structure A (Hôpital Central)
├── Patients A
├── Médicaments A
├── Stocks A
└── Factures A

Structure B (Clinique Privée)
├── Patients B
├── Médicaments B
├── Stocks B
└── Factures B
```

**Implémentation** : Toutes les tables ont un `user_id` qui filtre automatiquement les données.

---

## 3️⃣ Module Pharmacie - Explication Détaillée

### 3.1 Les Entités Principales

#### 3.1.1 Medicament (Médicament)

**Qu'est-ce que c'est ?**
Le catalogue de tous les médicaments disponibles dans la structure.

**Informations stockées** :
- **Identification** : Nom commercial, DCI (nom scientifique), forme (comprimé, sirop, etc.)
- **Classification** : Type (médicament, consommable, matériel), catégorie (antibiotique, analgésique, etc.)
- **Réglementation** : Stupéfiant ? Psychotrope ? Prescription obligatoire ?
- **Prix** : Prix d'achat (pour calculer les marges) et prix de vente (pour facturer)

**Exemple** :
```typescript
{
  nom: "Paracétamol 500mg",
  dci: "Paracétamol",
  forme: "Comprimé",
  dosage: "500mg",
  type: "MEDICAMENT",
  categorie: "ANALGESIQUE",
  prixAchat: 500.00,  // Acheté à 500 FCFA
  prixVente: 750.00   // Vendu à 750 FCFA
}
```

#### 3.1.2 Stock (Stock)

**Qu'est-ce que c'est ?**
La quantité réelle disponible d'un médicament dans la pharmacie.

**Quantités gérées** :
- `quantiteDisponible` : Stock réellement disponible (peut être dispensé)
- `quantiteReservee` : Stock réservé pour des dispensations en cours
- `quantiteEnCommande` : Quantité commandée mais pas encore reçue

**Seuils d'alerte** :
- `seuilMinimum` : Si stock ≤ seuil → alerte "stock faible"
- `seuilMaximum` : Stock maximum recommandé

**Exemple** :
```typescript
{
  medicament: Paracétamol 500mg,
  quantiteDisponible: 150,      // 150 comprimés disponibles
  quantiteReservee: 20,          // 20 réservés pour une dispensation
  seuilMinimum: 50,              // Alerte si ≤ 50
  seuilMaximum: 500              // Stock max recommandé
}
```

#### 3.1.3 EntreeStock (Entrée de Stock)

**Qu'est-ce que c'est ?**
Un document qui enregistre l'arrivée de médicaments (achat, don, retour, etc.).

**Workflow** :
1. **BROUILLON** : L'entrée est créée mais n'affecte pas encore les stocks
2. **VALIDEE** : L'entrée est validée → les stocks sont mis à jour automatiquement

**Exemple** :
```typescript
{
  type: "ACHAT",
  dateEntree: "2024-01-15",
  fournisseur: "Pharmacie Centrale",
  numeroFacture: "FAC-2024-001",
  lignes: [
    {
      medicament: Paracétamol 500mg,
      quantite: 100,              // 100 comprimés achetés
      prixUnitaire: 500.00,
      lot: "LOT-2024-001",
      datePeremption: "2026-12-31"
    }
  ]
}
```

**Lors de la validation** :
- `stock.quantiteDisponible += 100` (ajoute 100 au stock)

#### 3.1.4 Dispensation (Dispensation)

**Qu'est-ce que c'est ?**
Le processus de remise des médicaments prescrits à un patient.

**Workflow** :
1. **Création** : Depuis une ordonnance, création automatique d'une dispensation
2. **Vérification stock** : Le système vérifie si les médicaments sont disponibles
3. **Dispensation** :
   - Si stock suffisant → dispensation complète
   - Si stock insuffisant → dispensation partielle (quantité disponible) + quantités en attente

**Exemple** :
```typescript
// Ordonnance prescrit 20 comprimés de Paracétamol
{
  ordonnanceId: 123,
  patientId: 456,
  lignes: [
    {
      medicament: Paracétamol 500mg,
      quantitePrescrite: 20,        // Prescrit : 20
      quantiteDispensée: 20,         // Dispensé : 20 (stock suffisant)
      quantiteEnAttente: 0,          // En attente : 0
      prixUnitaire: 750.00,
      prixTotal: 15000.00            // 20 × 750
    }
  ]
}
```

**Si stock insuffisant** :
```typescript
{
  quantitePrescrite: 20,
  quantiteDispensée: 10,            // Seulement 10 disponibles
  quantiteEnAttente: 10             // 10 en attente (à dispenser plus tard)
}
```

**Impact sur le stock** :
- Lors de la dispensation → création automatique d'une sortie de stock
- `stock.quantiteDisponible -= quantiteDispensée`

#### 3.1.5 Inventaire (Inventaire)

**Qu'est-ce que c'est ?**
Un comptage physique des stocks pour vérifier la cohérence avec le système.

**Workflow** :
1. **Création** : Création d'un inventaire (complet ou partiel)
2. **Saisie** : Pour chaque médicament, saisie de la quantité réelle comptée
3. **Terminaison** : Calcul automatique des écarts (réel - théorique)
4. **Validation** : Ajustement automatique des stocks selon les écarts

**Exemple** :
```typescript
{
  dateInventaire: "2024-01-31",
  lignes: [
    {
      medicament: Paracétamol 500mg,
      quantiteTheorique: 150,       // Selon le système
      quantiteReelle: 145,           // Comptée physiquement
      ecart: -5                      // Manque 5 comprimés
    }
  ]
}
```

**Lors de la validation** :
- `stock.quantiteDisponible = 145` (ajuste au réel)

### 3.2 Workflow Complet : De la Prescription à la Dispensation

```
1. MÉDECIN prescrit une ordonnance
   └─> Ordonnance créée avec médicaments

2. PHARMACIEN/INFIRMIER crée une dispensation
   └─> Système récupère automatiquement les médicaments de l'ordonnance
   └─> Vérification des stocks pour chaque médicament

3. DISPENSATION
   ├─> Si stock suffisant
   │   └─> Dispensation complète
   │   └─> Sortie de stock automatique
   │   └─> Calcul du prix total
   │
   └─> Si stock insuffisant
       └─> Dispensation partielle
       └─> Quantités en attente enregistrées
       └─> Notification pour réapprovisionnement

4. FACTURATION (optionnel)
   └─> Génération automatique d'une facture pour les médicaments dispensés
```

---

## 4️⃣ Module Facturation - Explication Détaillée

### 4.1 Les Entités Principales

#### 4.1.1 Facture (Facture)

**Qu'est-ce que c'est ?**
Un document qui liste toutes les prestations facturées à un patient.

**Structure** :
- **En-tête** : Patient, date, numéro de facture, échéance
- **Lignes** : Chaque prestation (consultation, examen, médicament, etc.)
- **Totaux** : Montants HT, TVA, TTC, remises, net à payer
- **Paiements** : Montant payé, restant à payer

**Exemple** :
```typescript
{
  numeroFacture: "FACT-2024-00001",
  patient: "Jean Dupont",
  dateFacture: "2024-01-15",
  lignes: [
    {
      type: "CONSULTATION",
      description: "Consultation générale",
      quantite: 1,
      prixUnitaire: 5000.00,
      montantHT: 5000.00,
      montantTVA: 900.00,      // 18% de TVA
      montantTTC: 5900.00
    },
    {
      type: "MEDICAMENT",
      description: "Paracétamol 500mg - 20 comprimés",
      quantite: 20,
      prixUnitaire: 750.00,
      montantHT: 15000.00,
      montantTVA: 2700.00,
      montantTTC: 17700.00
    }
  ],
  montantHT: 20000.00,
  montantTVA: 3600.00,
  montantTTC: 23600.00,
  montantRemise: 0,
  montantNet: 23600.00,        // TTC - remise
  montantPaye: 0,
  montantRestant: 23600.00
}
```

**Statuts** :
- `BROUILLON` : Facture en cours de création (modifiable)
- `VALIDEE` : Facture validée (non modifiable, numéro généré)
- `ENVOYEE` : Facture envoyée au patient
- `PAYEE` : Facture entièrement payée
- `PARTIELLE` : Paiement partiel effectué
- `IMPAYEE` : Facture en retard de paiement

#### 4.1.2 LigneFacture (Ligne de Facture)

**Qu'est-ce que c'est ?**
Chaque prestation facturée (une ligne = un service/médicament).

**Types de lignes** :
- `CONSULTATION` : Consultation médicale
- `EXAMEN_LABO` : Examen de laboratoire
- `EXAMEN_IMAGERIE` : Radiographie, scanner, etc.
- `ACTE_CHIRURGICAL` : Intervention chirurgicale
- `HOSPITALISATION` : Séjour à l'hôpital (par jour)
- `MEDICAMENT` : Médicament dispensé
- `CONSOMMABLE` : Seringues, compresses, etc.

**Calcul automatique** :
```typescript
montantHT = quantite × prixUnitaire
montantTVA = montantHT × (tauxTVA / 100)
montantTTC = montantHT + montantTVA
```

#### 4.1.3 Paiement (Paiement)

**Qu'est-ce que c'est ?**
Un enregistrement de paiement effectué par le patient.

**Modes de paiement** :
- `ESPECES` : Paiement en espèces
- `CHEQUE` : Chèque (référence obligatoire)
- `VIREMENT` : Virement bancaire (référence obligatoire)
- `CARTE_BANCAIRE` : Carte bancaire
- `MOBILE_MONEY` : Orange Money, M-Pesa, etc.
- `ASSURANCE` : Prise en charge par assurance

**Exemple** :
```typescript
{
  factureId: 789,
  datePaiement: "2024-01-15",
  montant: 23600.00,
  modePaiement: "MOBILE_MONEY",
  reference: "OM-2024-001234"
}
```

**Impact automatique** :
- `facture.montantPaye += 23600.00`
- `facture.montantRestant -= 23600.00`
- Si `montantRestant <= 0` → `facture.statut = "PAYEE"`

#### 4.1.4 Remise (Remise)

**Qu'est-ce que c'est ?**
Une réduction accordée sur une facture.

**Types** :
- `POURCENTAGE` : Remise en pourcentage (ex: 10%)
- `MONTANT_FIXE` : Remise en montant fixe (ex: 5000 FCFA)

**Exemple** :
```typescript
{
  type: "POURCENTAGE",
  valeur: 10,                    // 10%
  montant: 2360.00,              // 10% de 23600
  motif: "Remise patient fidèle"
}
```

**Impact** :
- `facture.montantNet = montantTTC - montantRemise`

#### 4.1.5 Assurance (Assurance)

**Qu'est-ce que c'est ?**
Une assurance santé qui prend en charge une partie des frais.

**Exemple** :
```typescript
{
  nom: "Assurance Santé Plus",
  tauxPriseEnCharge: 80          // 80% pris en charge
}
```

**Calcul automatique** :
```typescript
montantAssurance = montantNet × (tauxPriseEnCharge / 100)
montantPatient = montantNet - montantAssurance
```

**Exemple concret** :
- Facture : 23600 FCFA
- Assurance : 80% de prise en charge
- `montantAssurance = 23600 × 0.80 = 18880 FCFA`
- `montantPatient = 23600 - 18880 = 4720 FCFA`

#### 4.1.6 Tarif (Tarif)

**Qu'est-ce que c'est ?**
Le catalogue des prix des prestations médicales.

**Exemple** :
```typescript
{
  type: "CONSULTATION",
  code: "CONS-GEN",
  libelle: "Consultation générale",
  prixHT: 5000.00,
  tauxTVA: 18,
  prixTTC: 5900.00,
  dateDebut: "2024-01-01",
  dateFin: "2024-12-31",
  isActive: true
}
```

**Utilisation** :
- Lors de la génération automatique d'une facture, le système récupère le tarif actif
- Permet de gérer l'historique des prix (changement de tarif)

### 4.2 Workflow Complet : De la Consultation à la Facturation

```
1. CONSULTATION validée
   └─> Option : Génération automatique de facture

2. FACTURE générée
   ├─> Ligne : Consultation (prix depuis tarif)
   ├─> Lignes : Examens prescrits (si facturés)
   └─> Calcul automatique des montants

3. DISPENSATION complétée
   └─> Option : Génération automatique de facture pharmacie
   └─> Lignes : Médicaments dispensés (prix depuis dispensation)

4. FACTURE validée
   ├─> Numéro de facture généré
   ├─> Statut : VALIDEE
   └─> Notification patient (optionnel)

5. PAIEMENT enregistré
   ├─> Mise à jour montantPaye
   ├─> Mise à jour montantRestant
   └─> Si complet → statut PAYEE

6. ASSURANCE (si applicable)
   └─> Calcul automatique de la prise en charge
   └─> Montant patient = montantNet - montantAssurance
```

### 4.3 Génération Automatique de Factures

**Depuis Consultation** :
```typescript
POST /api/facturation/factures/consultation/:consultationId

// Le système :
1. Récupère la consultation
2. Crée une facture avec :
   - Ligne : Consultation (prix depuis tarif)
   - Lignes : Examens prescrits (si facturés)
3. Calcule automatiquement tous les montants
```

**Depuis Dispensation** :
```typescript
POST /api/facturation/factures/dispensation/:dispensationId

// Le système :
1. Récupère la dispensation
2. Crée une facture avec :
   - Lignes : Chaque médicament dispensé
   - Prix : Depuis ligneDispensation.prixTotal
3. Calcule automatiquement tous les montants
```

**Depuis Hospitalisation** :
```typescript
POST /api/facturation/factures/hospitalisation/:hospitalizationId

// Le système :
1. Récupère l'hospitalisation
2. Calcule le nombre de jours de séjour
3. Crée une facture avec :
   - Ligne : Hospitalisation (jours × tarif journalier)
   - Lignes : Consommables utilisés
   - Lignes : Examens réalisés
```

---

## 5️⃣ Intégrations avec les Modules Existants

### 5.1 Consultation → Facturation

**Hook** : Après validation d'une consultation
```typescript
// Dans ConsultationService.validerConsultation()
if (dto.autoFacturer) {
  await this.facturationService.genererFactureConsultation(
    consultation.id,
    userId,
    staff.id
  );
}
```

### 5.2 Ordonnance → Dispensation → Facturation

**Workflow** :
```
Ordonnance créée
  └─> Option : Création automatique dispensation
      └─> Dispensation complétée
          └─> Option : Génération automatique facture pharmacie
```

### 5.3 Hospitalisation → Facturation

**Hook** : Après sortie d'hospitalisation
```typescript
// Dans HospitalizationService.discharge()
await this.facturationService.genererFactureHospitalisation(
  hospitalization.id,
  userId,
  staff.id
);
```

---

## 6️⃣ Sécurité et Permissions

### 6.1 Rôles et Accès

**ADMIN_LOCAL** (Administrateur de la structure) :
- ✅ Accès complet à tous les modules
- ✅ Validation/annulation de factures
- ✅ Application de remises
- ✅ Gestion des tarifs et assurances

**PHARMACIEN** (Responsable de la pharmacie) ⭐ **NOUVEAU** :
- ✅ **Gestion complète de la pharmacie** (médicaments, stocks, entrées/sorties, inventaires)
- ✅ **Dispensation des médicaments** (rôle principal)
- ✅ **Génération de factures** depuis dispensations
- ✅ **Encaissement des paiements** pour factures pharmacie
- ✅ Validation des entrées/sorties de stock
- ✅ Effectuer des inventaires
- ❌ Pas de validation/annulation de factures (réservé à ADMIN_LOCAL)
- ❌ Pas d'application de remises (réservé à ADMIN_LOCAL)
- ❌ Pas de prescription (réservé à MEDECIN)

**SECRETAIRE** :
- ✅ Création et modification de factures
- ✅ Enregistrement de paiements
- ✅ Gestion des stocks (entrées/sorties)
- ❌ Pas de validation/annulation

**MEDECIN** :
- ✅ Lecture des factures
- ✅ Création de dispensations
- ❌ Pas de modification de factures

**INFIRMIER** :
- ✅ Dispensation de médicaments (autorisé mais pas principal)
- ✅ Lecture des stocks
- ❌ Pas de gestion complète des stocks
- ❌ Pas de gestion financière

### 6.2 Isolation Multi-Tenant

**Principe** : Chaque structure ne voit que ses propres données.

**Implémentation** :
```typescript
// TOUJOURS filtrer par user_id
const factures = await this.factureRepo.find({
  where: { user: { id: userId } }  // ← Filtre obligatoire
});
```

---

## 7️⃣ Points Critiques et Solutions

### 7.1 Cohérence des Stocks

**Problème** : Risque de stocks négatifs si deux dispensations simultanées.

**Solution** : Transactions avec verrous pessimistes
```typescript
await this.dataSource.transaction(async (manager) => {
  // Verrou sur le stock
  const stock = await manager.findOne(Stock, {
    where: { id: stockId },
    lock: { mode: 'pessimistic_write' }  // ← Verrou exclusif
  });
  
  // Vérification
  if (stock.quantiteDisponible < quantite) {
    throw new BadRequestException('Stock insuffisant');
  }
  
  // Mise à jour
  stock.quantiteDisponible -= quantite;
  await manager.save(stock);
});
```

### 7.2 Calculs de Factures

**Problème** : Risque de désynchronisation des montants.

**Solution** : Recalcul systématique
```typescript
// Après chaque modification de ligne
facture.calculerMontants();  // Recalcule TOUS les montants
await this.factureRepo.save(facture);
```

### 7.3 Numérotation des Factures

**Problème** : Risque de doublons en cas de création simultanée.

**Solution** : Séquence PostgreSQL ou verrou
```typescript
async genererNumeroFacture(userId: number): Promise<string> {
  const year = new Date().getFullYear();
  // Utiliser une séquence PostgreSQL pour garantir l'unicité
  const nextNum = await this.getNextSequenceValue(`facture_${userId}_${year}`);
  return `FACT-${year}-${String(nextNum).padStart(5, '0')}`;
}
```

---

## 8️⃣ Performance et Optimisations

### 8.1 Index de Base de Données

**Index critiques** :
- `(user_id, numeroFacture)` sur facture → Recherche rapide
- `(medicament_id, user_id)` sur stock → Recherche rapide
- `(patient_id, dateFacture)` sur facture → Historique patient

### 8.2 Pagination

**Toutes les listes sont paginées** :
```typescript
GET /api/pharmacie/medicaments?page=1&limit=10&search=paracétamol
```

### 8.3 Cache

**Cache des données fréquentes** :
- Tarifs actifs (TTL: 1 heure)
- Stocks faibles (TTL: 15 minutes)

---

## 9️⃣ Exemples Concrets d'Utilisation

### Scénario 1 : Consultation avec Prescription

```
1. Dr. Martin consulte M. Dupont
   └─> Consultation créée

2. Dr. Martin prescrit :
   - Paracétamol 500mg : 20 comprimés
   └─> Ordonnance créée

3. M. Dupont va à la pharmacie
   └─> PHARMACIEN crée dispensation depuis ordonnance
   └─> PHARMACIEN vérifie stock : 150 comprimés disponibles ✅
   └─> PHARMACIEN effectue dispensation complète : 20 comprimés
   └─> Stock mis à jour : 150 - 20 = 130

4. PHARMACIEN génère la facture automatiquement :
   - Consultation : 5000 FCFA
   - Paracétamol (20) : 15000 FCFA
   - Total : 20000 FCFA

5. M. Dupont paie en espèces
   └─> PHARMACIEN enregistre le paiement : 20000 FCFA
   └─> Facture marquée PAYEE
```

### Scénario 2 : Stock Insuffisant

```
1. Ordonnance prescrit 50 comprimés de Paracétamol

2. PHARMACIEN crée dispensation
   └─> Système vérifie stock : 30 comprimés disponibles ❌

3. PHARMACIEN effectue dispensation partielle :
   - Dispensé : 30 comprimés (stock disponible)
   - En attente : 20 comprimés (à dispenser plus tard)

4. Notification automatique :
   └─> "Stock faible : Paracétamol 500mg (30 restants, seuil: 50)"
   └─> PHARMACIEN planifie le réapprovisionnement

5. PHARMACIEN reçoit livraison
   └─> PHARMACIEN crée entrée de stock : 100 comprimés
   └─> PHARMACIEN valide l'entrée
   └─> Stock mis à jour : 30 + 100 = 130

6. PHARMACIEN dispense les 20 restants
   └─> Dispensation complétée
```

### Scénario 3 : Facture avec Assurance

```
1. Facture générée : 50000 FCFA

2. Patient a une assurance (80% de prise en charge)
   └─> montantAssurance = 50000 × 0.80 = 40000 FCFA
   └─> montantPatient = 50000 - 40000 = 10000 FCFA

3. Patient paie sa part : 10000 FCFA
   └─> Paiement enregistré
   └─> Facture marquée PAYEE
   └─> Assurance facturée séparément (40 000 FCFA)
```

---

## 🔟 Plan d'Implémentation Progressive

### Phase 1 : Module Pharmacie (Base)
- ✅ Entités : Medicament, Stock
- ✅ CRUD médicaments
- ✅ Gestion des stocks (lecture)

### Phase 2 : Entrées/Sorties
- ✅ Entités : EntreeStock, SortieStock
- ✅ Workflow entrées de stock
- ✅ Validation et mise à jour automatique des stocks

### Phase 3 : Dispensations
- ✅ Entités : Dispensation, LigneDispensation
- ✅ Création depuis ordonnance
- ✅ Vérification stock et dispensation

### Phase 4 : Module Facturation (Base)
- ✅ Entités : Facture, LigneFacture
- ✅ CRUD factures
- ✅ Calculs automatiques

### Phase 5 : Paiements et Finitions
- ✅ Entités : Paiement, Remise, Assurance
- ✅ Enregistrement paiements
- ✅ Génération automatique depuis autres modules
- ✅ Rapports

---

## 📝 Conclusion

Cette architecture propose une **intégration complète et cohérente** des modules Pharmacie et Facturation dans votre application AppMed existante. Elle :

1. **Respecte** l'architecture NestJS/TypeORM actuelle
2. **S'intègre** naturellement avec les modules existants
3. **Garantit** la sécurité (multi-tenant, permissions)
4. **Assure** l'intégrité des données (transactions, contraintes)
5. **Optimise** les performances (index, pagination, cache)

Le workflow complet **Patient → Consultation → Prescription → Dispensation → Facturation → Paiement** est maintenant entièrement couvert ! 🎉

---

## 📊 Tableau Récapitulatif : Rôle PHARMACIEN

### Permissions par Module

| Module | Créer | Lire | Modifier | Supprimer | Valider | Actions Spéciales |
|--------|-------|------|----------|-----------|---------|-------------------|
| **Pharmacie - Médicaments** | ✅ | ✅ | ✅ | ✅ | - | Gestion complète catalogue |
| **Pharmacie - Stocks** | - | ✅ | ✅ (seuils) | - | - | Alertes, surveillance |
| **Pharmacie - Entrées** | ✅ | ✅ | ✅ | ✅ | ✅ | Validation → mise à jour stocks |
| **Pharmacie - Sorties** | ✅ | ✅ | ✅ | ✅ | ✅ | Validation → déduction stocks |
| **Pharmacie - Dispensations** | ✅ | ✅ | ✅ | ✅ | ✅ | ⭐ **Rôle principal** |
| **Pharmacie - Inventaires** | ✅ | ✅ | ✅ | ✅ | ✅ | Ajustement stocks |
| **Facturation - Factures** | ❌ (auto depuis dispensation) | ✅ | ❌ | ❌ | ❌ | Génération depuis dispensation ✅ |
| **Facturation - Paiements** | ✅ | ✅ | ❌ | ❌ | - | ⭐ **Encaissement** |
| **Facturation - Remises** | ❌ | ✅ | ❌ | ❌ | - | - |
| **Facturation - Tarifs** | ❌ | ✅ | ❌ | ❌ | - | Consultation uniquement |
| **Ordonnance** | ❌ | ✅ | ❌ | ❌ | - | Lecture pour dispensation |
| **Consultation** | ❌ | ✅ | ❌ | ❌ | ❌ | Contexte médical |
| **Patient** | ❌ | ✅ | ❌ | ❌ | - | Identification, allergies |
| **Examens** | ❌ | ✅ | ❌ | ❌ | ❌ | Contexte médical |
| **Hospitalisation** | ❌ | ✅ | ❌ | ❌ | ❌ | Contexte médical |

### Légende
- ✅ = Autorisé
- ❌ = Interdit
- ⭐ = Rôle principal / Action principale du PHARMACIEN

---

## 📖 Document Complémentaire

Pour plus de détails sur le rôle PHARMACIEN, consultez :
**`docs/ROLE_PHARMACIEN_PERMISSIONS.md`** - Documentation complète des permissions du PHARMACIEN pour tous les modules.

