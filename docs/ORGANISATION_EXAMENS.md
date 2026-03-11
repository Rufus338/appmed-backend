# Organisation des Champs d'Examens

## Vue d'ensemble

L'entité `Examen` est organisée en **4 sections logiques** pour une meilleure lisibilité et maintenance du code.

## 📝 SECTION CRÉATION

Champs relatifs à la prescription et à la configuration initiale de l'examen.

### Relations
- `consultationId` - Consultation associée (obligatoire)
- `patientId` - Patient concerné (obligatoire)
- `prescripteurId` - Médecin prescripteur (optionnel)
- `technicienId` - Technicien/biologiste (optionnel)

### Configuration
- `type` - Spécialité médicale (ExamenType)
- `nature` - Nature de l'examen avec abréviations (ExamenNature)
- `description` - Description détaillée

### Statut et Planification
- `status` - Statut de l'examen (EN_ATTENTE, EN_COURS, etc.)
- `priorite` - Priorité (BASSE, NORMALE, ELEVEE, etc.)
- `datePrescription` - Date de prescription
- `datePrevue` - Date prévue de réalisation

### Instructions et Préparations
- `instructions` - Instructions spéciales
- `contreIndications` - Contre-indications (array)
- `preparations` - Préparations nécessaires (array)

### Métadonnées
- `tags` - Tags pour catégorisation (array)
- `notesInternes` - Notes internes
- `coutEstime` - Coût estimé
- `codeFacturation` - Code de facturation

## 📊 SECTION RÉSULTATS

Champs relatifs aux résultats et à la validation de l'examen.

### Dates de Réalisation
- `dateRealisation` - Date de réalisation effective
- `dateReceptionResultats` - Date de réception des résultats

### Résultats
- `resultatsStructures` - Résultats structurés selon le type
- `resultats` - Résultats textuels (compatibilité)
- `fichiers` - Fichiers associés (PDF, images)
- `fichier` - Ancien champ fichier (compatibilité)

### Validation Humaine
- `isValidated` - Validation par le médecin
- `validatedById` - Médecin validateur
- `validatedAt` - Date de validation
- `commentaireValidation` - Commentaire de validation

### Diagnostics et Prise en Charge
- `diagnosticsConfirmes` - Diagnostics confirmés (array)
- `priseEnChargeManuelle` - Prise en charge manuelle
- `examensComplementairesValides` - Examens complémentaires validés
- `ordonnanceValidee` - Ordonnance validée

## 🤖 SECTION INTERPRÉTATION IA

Champs relatifs à l'intelligence artificielle et à l'analyse automatisée.

### Interprétation IA
- `interpretationIA` - Interprétation IA enrichie et structurée
  - Métadonnées de l'analyse
  - Évaluation clinique
  - Anomalies détectées
  - Diagnostics suggérés
  - Examens complémentaires recommandés
  - Ordonnance proposée
  - Surveillance recommandée
  - Corrélations avec l'historique
  - Limitations et réserves

## 📋 SECTION AUDIT ET MÉTADONNÉES

Champs relatifs à l'audit et au suivi des modifications.

### Historique
- `historiqueModifications` - Historique des modifications
  - Date, utilisateur, action
  - Champ modifié, ancienne/nouvelle valeur
  - Commentaire

### Audit
- `audit` - Métadonnées d'audit
  - Créateur, dernier modificateur
  - Version, checksum

### Timestamps
- `createdAt` - Date de création
- `updatedAt` - Date de dernière modification

## 🔄 Flux de Données

```
CRÉATION → RÉSULTATS → INTERPRÉTATION IA → AUDIT
    ↓           ↓              ↓            ↓
Prescription → Réalisation → Analyse IA → Traçabilité
```

## 📋 Avantages de cette Organisation

1. **Lisibilité** : Champs regroupés par fonction
2. **Maintenance** : Facilite les modifications par section
3. **Documentation** : Structure claire et compréhensible
4. **Évolutivité** : Ajout facile de nouveaux champs par section
5. **Validation** : Logique de validation par étape

## 🎯 Utilisation par Section

### Phase de Création
- Remplir les champs de la section CRÉATION
- Définir le type, la nature, les instructions

### Phase de Réalisation
- Mettre à jour les champs de la section RÉSULTATS
- Saisir les résultats, fichiers, dates

### Phase d'Analyse
- Utiliser la section INTERPRÉTATION IA
- Générer automatiquement les analyses

### Phase d'Audit
- Consulter la section AUDIT ET MÉTADONNÉES
- Suivre l'historique des modifications 