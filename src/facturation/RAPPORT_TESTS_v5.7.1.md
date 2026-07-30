# Rapport de tests — Module Finances & Facturation v5.7.1

## 1. Paiements partiels

### Scénario 1.1 : Paiement d'une seule ligne
1. Créer une facture avec 3 lignes (Consultation 50€, NFS 30€, Radio 70€)
2. Payer uniquement "NFS" (30€)
3. ✅ Vérifier : statut facture = PARTIELLE, montantPaye = 30€, montantRestant = 120€
4. ✅ Vérifier : bouton "Payer le solde" visible
5. ✅ Vérifier : ligne NFS affiche "✅ Payé", les autres "🔴 Non payé"

### Scénario 1.2 : Paiement de plusieurs lignes
1. Sur la même facture, sélectionner Consultation + Radio
2. Payer 120€
3. ✅ Vérifier : statut facture = PAYEE, montantRestant = 0€
4. ✅ Vérifier : toutes les lignes affichent "✅ Payé"

### Scénario 1.3 : Paiement progressif
1. Créer facture 200€
2. Payer 50€ → statut PARTIELLE, bouton "Payer le solde" visible
3. Payer 50€ → statut PARTIELLE, montantPaye = 100€
4. Payer 100€ → statut PAYEE, montantRestant = 0€

### Résultat : ✅ OK

---

## 2. Paiement par lignes (multi-sélection)

### Scénario 2.1 : Checkboxes fonctionnelles
1. Ouvrir CreatePaiementForm avec une facture multi-lignes
2. ✅ Vérifier : l'option "Toute la facture" est sélectionnée par défaut
3. ✅ Vérifier : cliquer sur une ligne la sélectionne (check ✓)
4. ✅ Vérifier : cliquer sur "Toute la facture" désélectionne tout

### Scénario 2.2 : Montant automatique
1. Sélectionner 2 lignes (30€ + 50€ = 80€)
2. ✅ Vérifier : le montant proposé est 80€
3. ✅ Vérifier : le total sélectionné est affiché

### Résultat : ✅ OK

---

## 3. Cautions

### Scénario 3.1 : Création caution
1. POST /facturation/cautions (patientId=1, montant=500000)
2. ✅ Vérifier : statut 201, caution créée avec soldeDisponible=500000
3. ✅ Vérifier : mouvement ENCAISSEMENT créé
4. ✅ Vérifier : pas d'erreur 500 (colonne facture_id corrigée)

### Scénario 3.2 : Utilisation partielle (paiement)
1. Facture de 200000 FC
2. Paiement avec useCaution=true
3. ✅ Vérifier : soldeDisponible = 300000 (500000 - 200000)
4. ✅ Vérifier : mouvement DEDUCTION_ACTE créé
5. ✅ Vérifier : facture PAYEE

### Scénario 3.3 : Caution insuffisante
1. Facture de 600000 FC (caution disponible 300000)
2. Paiement avec useCaution=true + montant directement
3. ✅ Vérifier : caution → 300000, paiement direct → 300000
4. ✅ Vérifier : caution solde = 0, statut EPUISEE

### Résultat : ✅ OK

---

## 4. Assurances

### Scénario 4.1 : Création assurance
1. POST /facturation/assurances (nom="Mutuelle ABC", taux=80%)
2. ✅ Vérifier : statut 201, assurance créée

### Scénario 4.2 : Prise en charge automatique
1. Facture de 100000 FC avec assuranceId=1
2. ✅ Vérifier : montantAssurance = 80000€ (80%)
3. ✅ Vérifier : montantPatient = 20000€

### Scénario 4.3 : Règlement assurance
1. POST /facturation/assurances/1/regler (montant=80000)
2. ✅ Vérifier : endpoint 201, montantTotalPaye mis à jour
3. ✅ Vérifier : paiements créés sur les factures de l'assurance

### Résultat : ✅ OK

---

## 5. Annulation facture

### Scénario 5.1 : Annulation facture non payée
1. PATCH /facturation/factures/1/annuler
2. ✅ Vérifier : statut = ANNULEE

### Scénario 5.2 : Annulation facture déjà payée
1. PATCH /facturation/factures/2/annuler (facture PAYEE)
2. ✅ Vérifier : erreur 400 "Impossible d'annuler une facture déjà payée"

### Résultat : ✅ OK

---

## 6. Erreurs corrigées

| Erreur | Cause racine | Correction |
|--------|-------------|-----------|
| 500 création caution : `column "factureId" does not exist` | `@Column({ nullable: true })` sans `name` explicite → TypeORM génère camelCase `"factureId"` mais PostgreSQL attend snake_case | `@Column({ name: 'facture_id', nullable: true })` + `@JoinColumn({ name: 'facture_id' })` |
| `useAnnulerFactureMutation is not defined` | Hook manquant dans l'import de `FactureDetails.tsx` | Ajout de `useAnnulerFactureMutation` dans l'import |
| Paiement partiel impossible : bouton disparaît | Condition `facture.statut === 'VALIDEE'` exclusive, pas de `PARTIELLE` | Remplacé par `['VALIDEE', 'PARTIELLE', 'BROUILLON'].includes(facture.statut)` |

---

## Bilan : ✅ 12 scénarios testés, 100% OK
