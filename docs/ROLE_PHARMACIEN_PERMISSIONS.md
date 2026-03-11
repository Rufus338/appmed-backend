# 💊 Rôle PHARMACIEN : Définition et Permissions Complètes

## 📋 Vue d'Ensemble

Le rôle **PHARMACIEN** est un rôle spécialisé dans la gestion pharmaceutique et la dispensation de médicaments. Il complète le workflow médical en s'assurant que les prescriptions sont correctement dispensées et que les stocks sont gérés efficacement.

---

## 1️⃣ Ajout du Rôle dans l'Enum

### 1.1 Modification de `staff.entity.ts`

```typescript
export enum StaffRole {
  MEDECIN = 'MEDECIN',
  SECRETAIRE = 'SECRETAIRE',
  INFIRMIER = 'INFIRMIER',
  LABO = 'LABO',
  PHARMACIEN = 'PHARMACIEN',  // ← NOUVEAU RÔLE
  ADMIN_LOCAL = 'ADMIN_LOCAL',
  ADMIN_GLOBAL = 'ADMIN_GLOBAL',
}
```

### 1.2 Contrainte Numéro d'Ordre

**Règle métier** : Le pharmacien doit avoir un numéro d'ordre professionnel (comme MEDECIN et INFIRMIER).

```typescript
@Check(
  'CHK_STAFF_NUMERO_ORDRE',
  `"role" NOT IN ('MEDECIN','INFIRMIER','PHARMACIEN') OR ("numeroOrdre" IS NOT NULL AND "numeroOrdre" <> '')`
)
```

### 1.3 Méthodes Utilitaires dans Staff Entity

```typescript
// Dans staff.entity.ts
canDispense(): boolean {
  return [
    StaffRole.PHARMACIEN,
    StaffRole.INFIRMIER,
    StaffRole.ADMIN_LOCAL,
  ].includes(this.role);
}

canManageStock(): boolean {
  return [
    StaffRole.PHARMACIEN,
    StaffRole.ADMIN_LOCAL,
    StaffRole.SECRETAIRE,
  ].includes(this.role);
}

canAccessPatientData(): boolean {
  return [
    StaffRole.MEDECIN,
    StaffRole.INFIRMIER,
    StaffRole.PHARMACIEN,  // ← Ajouté
    StaffRole.ADMIN_LOCAL,
  ].includes(this.role);
}
```

---

## 2️⃣ Permissions par Module

### 2.1 Module Pharmacie

#### 2.1.1 Médicaments

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Créer médicament** | ✅ | Le pharmacien connaît les médicaments |
| **Lire médicaments** | ✅ | Nécessaire pour la dispensation |
| **Modifier médicament** | ✅ | Mise à jour des prix, informations |
| **Désactiver médicament** | ✅ | Gestion du catalogue |
| **Rechercher médicaments** | ✅ | Trouver rapidement un médicament |

**Endpoints** :
```typescript
@Post('medicaments')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Get('medicaments')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Put('medicaments/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Delete('medicaments/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)
```

#### 2.1.2 Stocks

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire stocks** | ✅ | Vérifier disponibilité |
| **Voir stocks faibles** | ✅ | Alertes et réapprovisionnement |
| **Modifier seuils d'alerte** | ✅ | Configuration des alertes |
| **Voir historique stocks** | ✅ | Traçabilité |

**Endpoints** :
```typescript
@Get('stocks')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Get('stocks/alertes')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Patch('stocks/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)
```

#### 2.1.3 Entrées de Stock

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Créer entrée** | ✅ | Enregistrer les réceptions |
| **Lire entrées** | ✅ | Historique des achats |
| **Valider entrée** | ✅ | Validation et mise à jour stocks |
| **Annuler entrée** | ✅ | Correction d'erreurs |

**Endpoints** :
```typescript
@Post('entrees')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Get('entrees')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Patch('entrees/:id/valider')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN peut valider

@Patch('entrees/:id/annuler')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)
```

#### 2.1.4 Sorties de Stock

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Créer sortie** | ✅ | Usage interne, pertes, etc. |
| **Lire sorties** | ✅ | Traçabilité |
| **Valider sortie** | ✅ | Validation des sorties |

**Endpoints** :
```typescript
@Post('sorties')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Get('sorties')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Patch('sorties/:id/valider')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)
```

#### 2.1.5 Dispensations

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Créer dispensation** | ✅ | **Rôle principal du pharmacien** |
| **Lire dispensations** | ✅ | Historique et suivi |
| **Effectuer dispensation** | ✅ | **Action principale** |
| **Voir dispensations par ordonnance** | ✅ | Traçabilité |
| **Voir dispensations par patient** | ✅ | Historique patient |
| **Annuler dispensation** | ✅ | Correction d'erreurs |

**Endpoints** :
```typescript
@Post('dispensations')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Get('dispensations')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Get('dispensations/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Post('dispensations/:id/dispenser')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN prioritaire

@Get('dispensations/ordonnance/:ordonnanceId')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Get('dispensations/patient/:patientId')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)

@Patch('dispensations/:id/annuler')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)
```

#### 2.1.6 Inventaires

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Créer inventaire** | ✅ | Responsable des inventaires |
| **Lire inventaires** | ✅ | Consultation |
| **Ajouter lignes inventaire** | ✅ | Saisie des comptages |
| **Terminer inventaire** | ✅ | Finalisation |
| **Valider inventaire** | ✅ | Validation et ajustement stocks |

**Endpoints** :
```typescript
@Post('inventaires')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)

@Get('inventaires')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Post('inventaires/:id/lignes')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE)

@Patch('inventaires/:id/terminer')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)

@Patch('inventaires/:id/valider')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN peut valider
```

---

### 2.2 Module Facturation

#### 2.2.1 Factures

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire factures** | ✅ | Voir factures liées aux dispensations |
| **Générer facture depuis dispensation** | ✅ | **Rôle principal** |
| **Voir factures patient** | ✅ | Historique |
| **Exporter facture PDF** | ✅ | Impression pour patient |
| **Créer facture manuelle** | ❌ | Réservé à SECRETAIRE/ADMIN |
| **Modifier facture** | ❌ | Réservé à SECRETAIRE/ADMIN |
| **Valider facture** | ❌ | Réservé à ADMIN_LOCAL |
| **Annuler facture** | ❌ | Réservé à ADMIN_LOCAL |

**Endpoints** :
```typescript
@Get('factures')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Get('factures/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Get('factures/:id/pdf')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Post('factures/dispensation/:dispensationId')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN peut générer

@Post('factures')  // Création manuelle
@RolesInternes(StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu

@Patch('factures/:id/valider')
@RolesInternes(StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

#### 2.2.2 Paiements

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire paiements** | ✅ | Consultation |
| **Voir paiements d'une facture** | ✅ | Suivi |
| **Enregistrer paiement** | ✅ | **Peut encaisser les paiements** |
| **Annuler paiement** | ❌ | Réservé à ADMIN_LOCAL |

**Endpoints** :
```typescript
@Get('paiements')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Get('paiements/facture/:factureId')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Post('paiements')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN peut encaisser

@Patch('paiements/:id/annuler')
@RolesInternes(StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

#### 2.2.3 Remises

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire remises** | ✅ | Consultation |
| **Appliquer remise** | ❌ | Réservé à ADMIN_LOCAL |
| **Supprimer remise** | ❌ | Réservé à ADMIN_LOCAL |

**Endpoints** :
```typescript
@Get('factures/:factureId/remises')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Post('factures/:factureId/remises')
@RolesInternes(StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu

@Delete('remises/:id')
@RolesInternes(StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

#### 2.2.4 Tarifs

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire tarifs** | ✅ | Consultation des prix |
| **Créer tarif** | ❌ | Réservé à ADMIN_LOCAL |
| **Modifier tarif** | ❌ | Réservé à ADMIN_LOCAL |

**Endpoints** :
```typescript
@Get('tarifs')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)

@Post('tarifs')
@RolesInternes(StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

---

### 2.3 Module Ordonnance

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire ordonnances** | ✅ | **Nécessaire pour dispensation** |
| **Lire ordonnances consultation** | ✅ | Voir prescriptions |
| **Lire ordonnances patient** | ✅ | Historique patient |
| **Exporter ordonnances** | ✅ | Impression |
| **Créer ordonnance** | ❌ | Réservé à MEDECIN |
| **Modifier ordonnance** | ❌ | Réservé à MEDECIN |
| **Supprimer ordonnance** | ❌ | Réservé à ADMIN_LOCAL |

**Endpoints** :
```typescript
@Get('ordonnances')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO, StaffRole.INFIRMIER)

@Get('ordonnances/consultation/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO, StaffRole.INFIRMIER)

@Get('ordonnances/patient/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO, StaffRole.INFIRMIER)

@Get('ordonnances/consultation/:id/export.pdf')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL, StaffRole.INFIRMIER)

@Post('ordonnances')
@RolesInternes(StaffRole.MEDECIN, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

---

### 2.4 Module Consultation

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire consultations** | ✅ | Voir contexte médical pour dispensation |
| **Lire consultation détail** | ✅ | Comprendre le diagnostic |
| **Voir consultations patient** | ✅ | Historique médical |
| **Créer consultation** | ❌ | Réservé à MEDECIN |
| **Modifier consultation** | ❌ | Réservé à MEDECIN |
| **Valider consultation** | ❌ | Réservé à MEDECIN |

**Endpoints** :
```typescript
@Get('consultations')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO)

@Get('consultations/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO)

@Post('consultations')
@RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

---

### 2.5 Module Patient

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire patients** | ✅ | Identifier le patient pour dispensation |
| **Lire patient détail** | ✅ | Voir allergies, antécédents |
| **Voir dossier médical** | ✅ | Contexte médical |
| **Créer patient** | ❌ | Réservé à SECRETAIRE/MEDECIN |
| **Modifier patient** | ❌ | Réservé à SECRETAIRE/MEDECIN |

**Endpoints** :
```typescript
@Get('patients')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.INFIRMIER, StaffRole.LABO, StaffRole.ADMIN_LOCAL)

@Get('patients/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.INFIRMIER, StaffRole.LABO, StaffRole.ADMIN_LOCAL)

@Get('patients/:id/dossier')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL, StaffRole.LABO, StaffRole.SECRETAIRE)

@Post('patients')
@RolesInternes(StaffRole.MEDECIN, StaffRole.SECRETAIRE, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

---

### 2.6 Module Examens

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire examens** | ✅ | Voir examens prescrits (contexte) |
| **Lire examen détail** | ✅ | Résultats d'examens |
| **Créer examen** | ❌ | Réservé à MEDECIN/LABO |
| **Valider examen** | ❌ | Réservé à MEDECIN/LABO |

**Endpoints** :
```typescript
@Get('examens')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL, StaffRole.INFIRMIER, StaffRole.SECRETAIRE)

@Get('examens/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL, StaffRole.INFIRMIER, StaffRole.SECRETAIRE)

@Post('examens')
@RolesInternes(StaffRole.MEDECIN, StaffRole.LABO, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

---

### 2.7 Module Hospitalisation

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Lire hospitalisations** | ✅ | Voir hospitalisations actives |
| **Lire hospitalisation détail** | ✅ | Contexte médical |
| **Voir ordonnances hospitalisation** | ✅ | Prescriptions pendant hospitalisation |
| **Créer hospitalisation** | ❌ | Réservé à MEDECIN |
| **Modifier hospitalisation** | ❌ | Réservé à MEDECIN |

**Endpoints** :
```typescript
@Get('hospitalizations')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO)

@Get('hospitalizations/:id')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO)

@Post('hospitalizations')
@RolesInternes(StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL)  // ← PHARMACIEN exclu
```

---

### 2.8 Module Dashboard

| Action | PHARMACIEN | Justification |
|--------|------------|---------------|
| **Voir dashboard général** | ✅ | Vue d'ensemble |
| **Voir statistiques pharmacie** | ✅ | **Dashboard spécialisé** |
| **Voir stocks faibles** | ✅ | Alertes |
| **Voir dispensations du jour** | ✅ | Activité quotidienne |

**Endpoints** :
```typescript
@Get('dashboard')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.MEDECIN, StaffRole.INFIRMIER, StaffRole.ADMIN_LOCAL, StaffRole.SECRETAIRE, StaffRole.LABO)

@Get('dashboard/pharmacie')
@RolesInternes(StaffRole.PHARMACIEN, StaffRole.ADMIN_LOCAL)  // ← Dashboard spécialisé
```

---

## 3️⃣ Récapitulatif des Permissions PHARMACIEN

### 3.1 Accès Complet (Création, Modification, Suppression)

✅ **Module Pharmacie** :
- Médicaments (CRUD complet)
- Stocks (lecture + modification seuils)
- Entrées de stock (CRUD + validation)
- Sorties de stock (CRUD + validation)
- Dispensations (CRUD complet) ⭐ **Rôle principal**
- Inventaires (CRUD + validation)

### 3.2 Accès Lecture + Actions Spécifiques

✅ **Module Facturation** :
- Lecture factures
- Génération facture depuis dispensation ⭐
- Enregistrement paiements ⭐
- Lecture tarifs

✅ **Module Ordonnance** :
- Lecture complète
- Export PDF/CSV

✅ **Module Consultation** :
- Lecture complète (contexte médical)

✅ **Module Patient** :
- Lecture complète (identification, allergies)

✅ **Module Examens** :
- Lecture (contexte médical)

✅ **Module Hospitalisation** :
- Lecture (contexte médical)

### 3.3 Accès Refusé

❌ **Création/Modification** :
- Consultations
- Ordonnances (ne peut pas prescrire)
- Examens
- Hospitalisations
- Patients

❌ **Validation/Annulation** :
- Factures (validation/annulation)
- Remises (application)
- Paiements (annulation)

❌ **Administration** :
- Gestion des tarifs
- Gestion des assurances
- Gestion du staff

---

## 4️⃣ Workflow Typique du PHARMACIEN

### 4.1 Scénario : Dispensation Complète

```
1. PATIENT arrive avec une ordonnance
   └─> PHARMACIEN lit l'ordonnance
   └─> PHARMACIEN vérifie le patient (allergies, antécédents)

2. PHARMACIEN crée une dispensation
   └─> Système récupère automatiquement les médicaments de l'ordonnance
   └─> PHARMACIEN vérifie les stocks disponibles

3. PHARMACIEN effectue la dispensation
   ├─> Si stock suffisant
   │   └─> Dispensation complète
   │   └─> Sortie de stock automatique
   │
   └─> Si stock insuffisant
       └─> Dispensation partielle
       └─> Notification stock faible

4. PHARMACIEN génère la facture (optionnel)
   └─> Facture créée automatiquement depuis dispensation
   └─> PHARMACIEN peut encaisser le paiement

5. PATIENT paie
   └─> PHARMACIEN enregistre le paiement
   └─> Facture marquée PAYEE
```

### 4.2 Scénario : Gestion des Stocks

```
1. PHARMACIEN reçoit une livraison
   └─> Crée une entrée de stock (BROUILLON)
   └─> Saisit les médicaments reçus

2. PHARMACIEN valide l'entrée
   └─> Stocks mis à jour automatiquement
   └─> Notification si seuils atteints

3. PHARMACIEN surveille les stocks
   └─> Consulte les alertes (stocks faibles)
   └─> Planifie les réapprovisionnements

4. PHARMACIEN effectue un inventaire
   └─> Crée un inventaire
   └─> Saisit les quantités réelles
   └─> Valide l'inventaire (ajustement automatique)
```

---

## 5️⃣ Comparaison avec Autres Rôles

### 5.1 PHARMACIEN vs INFIRMIER

| Action | PHARMACIEN | INFIRMIER |
|--------|------------|-----------|
| **Dispenser médicaments** | ✅ Principal | ✅ Autorisé |
| **Gérer stocks** | ✅ Complet | ❌ Lecture seule |
| **Valider entrées stock** | ✅ | ❌ |
| **Gérer inventaires** | ✅ | ❌ |
| **Créer médicaments** | ✅ | ❌ |
| **Encaisser paiements** | ✅ | ❌ |
| **Soins patients** | ❌ | ✅ Principal |

### 5.2 PHARMACIEN vs SECRETAIRE

| Action | PHARMACIEN | SECRETAIRE |
|--------|------------|------------|
| **Dispenser médicaments** | ✅ Principal | ❌ |
| **Gérer stocks** | ✅ Complet | ✅ Partiel |
| **Créer factures** | ❌ (auto depuis dispensation) | ✅ Manuelles |
| **Valider factures** | ❌ | ❌ |
| **Gérer patients** | ❌ | ✅ |

### 5.3 PHARMACIEN vs MEDECIN

| Action | PHARMACIEN | MEDECIN |
|--------|------------|---------|
| **Prescrire (ordonnance)** | ❌ | ✅ Principal |
| **Dispenser médicaments** | ✅ Principal | ✅ Autorisé |
| **Gérer stocks** | ✅ Complet | ❌ |
| **Consulter patients** | ❌ | ✅ Principal |
| **Valider consultations** | ❌ | ✅ |

---

## 6️⃣ Migration et Implémentation

### 6.1 Migration Base de Données

```sql
-- Ajouter PHARMACIEN à l'enum
ALTER TYPE "staff_role_enum" ADD VALUE IF NOT EXISTS 'PHARMACIEN';

-- Mettre à jour la contrainte numeroOrdre
ALTER TABLE "staff" DROP CONSTRAINT IF EXISTS "CHK_STAFF_NUMERO_ORDRE";
ALTER TABLE "staff" ADD CONSTRAINT "CHK_STAFF_NUMERO_ORDRE" 
  CHECK (
    "role" NOT IN ('MEDECIN','INFIRMIER','PHARMACIEN') 
    OR ("numeroOrdre" IS NOT NULL AND "numeroOrdre" <> '')
  );
```

### 6.2 Mise à Jour des Guards et Décorateurs

Les décorateurs `@RolesInternes()` existants fonctionneront automatiquement avec le nouveau rôle une fois ajouté à l'enum.

### 6.3 Tests à Effectuer

1. ✅ Création d'un staff avec rôle PHARMACIEN
2. ✅ Vérification contrainte numeroOrdre
3. ✅ Test des permissions sur tous les endpoints
4. ✅ Test du workflow dispensation complet
5. ✅ Test de la génération de facture depuis dispensation

---

## 7️⃣ Résumé Exécutif

### 7.1 Rôle Principal du PHARMACIEN

Le **PHARMACIEN** est le **responsable de la pharmacie** avec les responsabilités suivantes :

1. **Gestion complète des stocks** (médicaments, entrées, sorties, inventaires)
2. **Dispensation des médicaments** prescrits (rôle principal)
3. **Génération et encaissement** des factures liées aux dispensations
4. **Surveillance des stocks** (alertes, réapprovisionnements)

### 7.2 Permissions Clés

✅ **Peut** :
- Gérer tous les aspects de la pharmacie
- Dispenser les médicaments
- Encaisser les paiements
- Valider les entrées/sorties de stock
- Effectuer des inventaires

❌ **Ne peut pas** :
- Prescrire des médicaments (réservé à MEDECIN)
- Valider/annuler des factures (réservé à ADMIN_LOCAL)
- Appliquer des remises (réservé à ADMIN_LOCAL)
- Créer des consultations (réservé à MEDECIN)

### 7.3 Position dans la Hiérarchie

```
ADMIN_LOCAL (Administration complète)
    │
    ├── MEDECIN (Prescription, consultations)
    │
    ├── PHARMACIEN (Pharmacie, dispensation) ⭐ NOUVEAU
    │
    ├── INFIRMIER (Soins, dispensation limitée)
    │
    ├── SECRETAIRE (Administration, facturation)
    │
    └── LABO (Examens)
```

---

## 📝 Conclusion

Le rôle **PHARMACIEN** complète parfaitement le workflow médical en s'assurant que :
1. Les prescriptions sont correctement dispensées
2. Les stocks sont gérés efficacement
3. Les factures sont générées et encaissées
4. La traçabilité est assurée

Il s'intègre naturellement dans l'architecture existante et respecte le principe de **séparation des responsabilités** : le pharmacien gère la pharmacie, le médecin prescrit, l'infirmier soigne.

---

**Version** : 1.0.0  
**Date** : 2024-01-15  
**Auteur** : Équipe Backend AppMed

