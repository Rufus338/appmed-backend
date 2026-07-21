# 🏥 AUDIT COMPLET — Module Pharmacie MediQora

> **Date :** 2026-07-21  
> **Périmètre :** Backend (NestJS/TypeORM) + Frontend (React)  
> **Référence :** Standards SIH/HMIS — OpenMRS, Bahmni, OpenEMR, ERPNext Healthcare, Cerner, Epic, TrakCare

---

## 📑 TABLE DES MATIÈRES

1. [État des lieux — Fonctionnalités présentes](#1-état-des-lieux--fonctionnalités-présentes)
2. [Fonctionnalités manquantes — Classées par criticité](#2-fonctionnalités-manquantes--classées-par-criticité)
3. [Analyse d'intégration inter-modules](#3-analyse-dintégration-inter-modules)
4. [Gestion avancée des stocks](#4-gestion-avancée-des-stocks)
5. [Circuit complet du médicament](#5-circuit-complet-du-médicament)
6. [Traçabilité et audit](#6-traçabilité-et-audit)
7. [Sécurité et permissions RBAC](#7-sécurité-et-permissions-rbac)
8. [Architecture technique cible](#8-architecture-technique-cible)
9. [UX/UI — Interface pharmacien](#9-uxui--interface-pharmacien)
10. [Benchmark international](#10-benchmark-international)
11. [Plan d'implémentation par phases](#11-plan-dimplémentation-par-phases)
12. [Livrables détaillés](#12-livrables-détaillés)

---

## 1. ÉTAT DES LIEUX — Fonctionnalités présentes

### 1.1 Entités existantes

| Entité | Rôle | État |
|---|---|---|
| `Medicament` | Catalogue de médicaments | ✅ Présent |
| `Stock` | Niveau de stock par médicament | ✅ Présent |
| `EntreeStock` + `LigneEntree` | Entrées en stock (achat, don, retour, transfert) | ✅ Présent |
| `SortieStock` + `LigneSortie` | Sorties de stock (dispensation, perte, expiration) | ✅ Présent |
| `Dispensation` + `LigneDispensation` | Dispensation aux patients | ✅ Présent |
| `Inventaire` + `LigneInventaire` | Inventaires physiques | ✅ Présent |

### 1.2 Endpoints API existants

| Méthode | Route | Fonction |
|---|---|---|
| `POST` | `/pharmacie/medicaments` | Créer médicament |
| `GET` | `/pharmacie/medicaments` | Lister (pagination cursor-based) |
| `GET` | `/pharmacie/medicaments/:id` | Détail médicament |
| `PUT` | `/pharmacie/medicaments/:id` | Modifier médicament |
| `DELETE` | `/pharmacie/medicaments/:id` | Supprimer médicament |
| `GET` | `/pharmacie/stocks` | Lister les stocks |
| `GET` | `/pharmacie/stocks/alertes` | Stocks faibles |
| `POST` | `/pharmacie/entrees` | Créer entrée stock |
| `PATCH` | `/pharmacie/entrees/:id/valider` | Valider entrée |
| `POST` | `/pharmacie/dispensations` | Créer dispensation |
| `POST` | `/pharmacie/dispensations/:id/dispenser` | Effectuer dispensation |
| `GET` | `/pharmacie/dispensations` | Lister dispensations |
| `GET` | `/pharmacie/dispensations/:id` | Détail dispensation |
| `GET` | `/pharmacie/dispensations/ordonnance/:id` | Dispensations par ordonnance |
| `GET` | `/pharmacie/dispensations/patient/:id` | Historique patient |
| `GET` | `/pharmacie/inventaires` | Lister inventaires |
| `GET` | `/pharmacie/sorties` | Lister sorties |
| `GET` | `/pharmacie/stats/overview` | Statistiques globales |
| `GET` | `/pharmacie/stats/ruptures` | Ruptures de stock |
| `GET` | `/pharmacie/stats/peremptions` | Péremptions proches |
| `GET` | `/pharmacie/stats/top-dispensations` | Top dispensations |

### 1.3 Sécurité et architecture

| Aspect | État |
|---|---|
| Authentification JWT | ✅ `SecureAuthGuard` |
| RBAC (rôles) | ✅ `RoleBasedGuard` |
| Multi-tenant | ✅ `TenantIsolationGuard` (userId) |
| Contrôle abonnement | ✅ `PharmacyGuard` |
| Cache Redis | ✅ versionné avec `CacheKeys` |
| Pagination cursor-based | ✅ `CursorPaginationService` |
| Isolation départementale | ✅ `DepartmentScopeGuard` |

---

## 2. FONCTIONNALITÉS MANQUANTES — Classées par criticité

### 🔴 CRITIQUE (Blocage clinique/métier — À implémenter en priorité)

| # | Fonctionnalité | Justification | Impact |
|---|---|---|---|
| **C1** | **Gestion des lots (batch/lot number)** | Obligatoire pour la traçabilité pharmaceutique réglementaire. Sans lots, impossible de faire un rappel de lot en cas de défaut. | Sécurité patient |
| **C2** | **Lien ordonnance → dispensation structuré** | Actuellement `Ordonnance.medicaments` est un JSON libre (`simple-json`). Aucune correspondance stricte ordonnance/ligne→dispensation. Impossible de savoir quelle ligne a été totalement/partiellement délivrée. | Workflow clinique |
| **C3** | **Gestion FEFO/FIFO** | Sans cela, les médicaments proches de la péremption risquent de ne pas être délivrés en priorité → pertes financières et risque patient. | Sécurité + Finance |
| **C4** | **Gestion multi-dépôts / multi-pharmacies** | Un hôpital a souvent plusieurs dépôts : pharmacie centrale, pharmacie des urgences, dépôt de service. Actuellement un seul stock par médicament. | Architecture |
| **C5** | **Workflow de validation clinique des dispensations** | Aucune validation pharmaceutique n'est modélisée. Le pharmacien doit pouvoir valider/invalider/modifier une dispensation avant délivrance. | Sécurité patient |

### 🟠 IMPORTANTE (Qualité/Productivité — À implémenter en phase 2)

| # | Fonctionnalité | Justification |
|---|---|---|
| **I1** | **Équivalents thérapeutiques / substitutions** | Permettre au pharmacien de proposer un générique ou un équivalent en cas de rupture. |
| **I2** | **Alerte interactions médicamenteuses** | Détection automatique des interactions dangereuses lors de la dispensation. |
| **I3** | **Alerte allergies patient** | Vérification croisée ordonnance vs allergies connues du patient. |
| **I4** | **Planification des traitements chroniques** | Pour les patients hospitalisés ou chroniques, planifier les prochaines délivrances. |
| **I5** | **Facturation automatique** | Génération automatique de `LigneFacture` lors de la dispensation (l'entité `LigneFacture` référence déjà `Dispensation`). |
| **I6** | **Gestion des assurances** | Distinction médicament couvert/non couvert, ticket modérateur. |
| **I7** | **Scan code-barres / QR Code** | Saisie rapide et fiable du médicament lors de la dispensation. |
| **I8** | **Transferts inter-dépôts** | Transfert de stock entre la pharmacie centrale et les dépôts de service. |
| **I9** | **Réapprovisionnement automatique** | Suggestions de commandes basées sur seuils minimum et historique de consommation. |
| **I10** | **Gestion des stupéfiants et psychotropes** | Registre spécial, double signature, traçabilité renforcée. |

### 🟡 OPTIONNELLE (Confort/Excellence — Phase 3)

| # | Fonctionnalité | Justification |
|---|---|---|
| **O1** | **Dashboard pharmacie temps réel** | Vue consolidée : stocks, alertes, dispensations du jour, ordonnances en attente. |
| **O2** | **Rapports et analytics** | Consommation par service, par médecin, par pathologie. |
| **O3** | **Intégration fournisseurs** | API ou EDI pour commandes automatiques. |
| **O4** | **Gestion des retours fournisseurs** | Médicaments périmés, défectueux retournés au fournisseur. |
| **O5** | **Préparation des piluliers** | Pour les services de soins, préparation journalière par patient. |
| **O6** | **Gestion des essais cliniques** | Stock séparé, traçabilité spécifique. |
| **O7** | **Notifications mobiles** | Alertes stock faible, péremption, ordonnance à valider. |

---

## 3. ANALYSE D'INTÉGRATION INTER-MODULES

### 3.1 Tableau des intégrations actuelles vs cibles

| Module lié | État actuel | Cible | Priorité |
|---|---|---|---|
| **Patients** | ✅ `Dispensation.patientId` | 🔧 Ajouter vue complète : dossier médical, allergies, hospitalisation en cours, médecin traitant | 🟠 I3 |
| **Ordonnances** | ⚠️ JSON libre `medicaments[]` sur `Ordonnance` | 🔴 Créer `LigneOrdonnance` et lier chaque ligne à `LigneDispensation` | 🔴 C2 |
| **Consultations** | ✅ `Dispensation.consultationId` | 🟠 Ajouter vue stocks temps réel + équivalents dans l'interface consultation | 🟠 I1 |
| **Hospitalisation** | ✅ `Dispensation.hospitalizationId` | 🟠 Planification quotidienne, suivi continu, piluliers | 🟠 I4 |
| **Facturation** | 🟡 `LigneFacture` référence `Dispensation` (entité prête) | 🔴 Implémenter création auto `LigneFacture` à la dispensation | 🔴 I5 |
| **Dossier Médical** | ❌ Aucun lien | 🟠 Enregistrer chaque dispensation dans le dossier médical | 🟠 I4 |
| **Staff/Personnel** | ✅ `prescripteurMembershipId`, `dispensateurMembershipId` | ✅ Déjà présent | ✅ |

### 3.2 Schéma des relations cibles

```
┌──────────────┐     ┌─────────────────┐     ┌──────────────────┐
│   PATIENT    │────▶│   ORDONNANCE    │────▶│ LIGNE_ORDONNANCE │
│              │     │                 │     │  - medicamentId  │
│  - allergies │     │  - validatedAt  │     │  - dosage        │
│  - dossierId │     │  - statut       │     │  - frequence     │
└──────┬───────┘     └────────┬────────┘     │  - duree         │
       │                      │              │  - qtePrescrite  │
       │                      │              │  - qteDelivree   │
       ▼                      ▼              └────────┬─────────┘
┌──────────────┐     ┌─────────────────┐              │
│ HOSPITALISAT.│     │  DISPENSATION   │◀─────────────┤
│              │     │                 │              │
│  - service   │     │  - statut       │              │
│  - chambre   │     │  - date         │              │
└──────────────┘     │  - pharmacienId │              │
                     └───────┬─────────┘              │
                             │                        │
                             ▼                        ▼
                     ┌─────────────────┐     ┌──────────────────┐
                     │ LIGNE_DISPENSAT.│────▶│   LIGNE_FACTURE  │
                     │  - lotNumber    │     │  - prixUnitaire  │
                     │  - datePerempt. │     │  - montantTTC    │
                     │  - qteDelivree  │     │  - couvertAssur. │
                     └───────┬─────────┘     └──────────────────┘
                             │
                             ▼
                     ┌─────────────────┐
                     │     STOCK       │
                     │  - depotid      │
                     │  - lotNumber    │
                     │  - qteDispo     │
                     │  - datePerempt. │
                     └─────────────────┘
```

---

## 4. GESTION AVANCÉE DES STOCKS

### 4.1 État actuel vs Cible

| Fonctionnalité | Actuel | Cible | Priorité |
|---|---|---|---|
| Entrées en stock | ✅ Achat, Don, Retour, Transfert, Inventaire, Autre | ✅ OK | — |
| Sorties de stock | ✅ Dispensation, Usage interne, Perdu, Expiré, Transfert, Autre | 🔧 Ajouter : Rappel lot, Destruction | 🟠 |
| Inventaires | ✅ Complet, Partiel, Cyclique | 🔧 Ajouter reconciliation automatique | 🟠 |
| Transferts inter-dépôts | ❌ | 🔴 Créer entité `TransfertStock` | 🔴 C4 |
| Multi-dépôts | ❌ | 🔴 Ajouter `Depot` entity, lier à `Stock` | 🔴 C4 |
| Stock minimum | ✅ `Stock.seuilMinimum` | ✅ OK | — |
| Stock maximum | ✅ `Stock.seuilMaximum` | ✅ OK | — |
| Seuil d'alerte | ✅ `Stock.isStockFaible()` | 🔧 Ajouter notifications push/email | 🟠 |
| Péremptions | ⚠️ `Stock.datePeremption` (une seule date par stock) | 🔴 Gérer les dates par LOT (plusieurs lots = plusieurs dates) | 🔴 C3 |
| FEFO | ❌ | 🔴 Algorithme FEFO pour choisir le lot à délivrer | 🔴 C3 |
| FIFO | ❌ | 🔴 Algorithme FIFO en fallback | 🔴 C3 |
| Numéros de lot | ⚠️ `Stock.lot` (un seul lot par ligne) | 🔴 `Lot` entity dédiée avec qte, date peremption, numéro | 🔴 C1 |
| Rappel de lots | ❌ | 🔴 Pouvoir marquer un lot comme « rappelé » et bloquer sa dispensation | 🔴 C1 |

### 4.2 Nouvelle entité `Depot`

```typescript
@Entity('depot')
export class Depot {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  nom: string; // "Pharmacie Centrale", "Dépôt Urgences", "Dépôt Pédiatrie"

  @Column({ length: 50 })
  code: string; // "PH-CENTRALE", "DEP-URG"

  @Column({ length: 200, nullable: true })
  emplacement?: string;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ManyToOne(() => User)
  user: User;

  @Column()
  userId: number;
}
```

### 4.3 Nouvelle entité `Lot`

```typescript
@Entity('lot_medicament')
@Index('IDX_lot_numero', ['numeroLot'])
@Index('IDX_lot_peremption', ['datePeremption'])
export class LotMedicament {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ length: 100 })
  numeroLot: string;

  @ManyToOne(() => Medicament)
  medicament: Medicament;

  @ManyToOne(() => Depot)
  depot: Depot;

  @Column({ type: 'int' })
  quantiteInitiale: number;

  @Column({ type: 'int' })
  quantiteDisponible: number;

  @Column({ type: 'date' })
  datePeremption: Date;

  @Column({ type: 'date' })
  dateReception: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  prixAchatUnitaire?: number;

  @Column({ length: 100, nullable: true })
  fournisseur?: string;

  @Column({ type: 'varchar', length: 20, default: 'ACTIF' })
  statut: 'ACTIF' | 'EPUISE' | 'RAPPELE' | 'PERIME';

  @Column({ type: 'text', nullable: true })
  motifRappel?: string;

  @ManyToOne(() => User)
  user: User;

  @Column()
  userId: number;
}
```

---

## 5. CIRCUIT COMPLET DU MÉDICAMENT

### 5.1 Workflow métier

```
┌──────────────┐    ┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│  PRESCRIPTION │───▶│  VALIDATION   │───▶│ PRÉPARATION  │───▶│ DISPENSATION │
│  (Médecin)    │    │  (Pharmacien) │    │  (Préparateur)│    │  (Pharmacien)│
└──────────────┘    └──────────────┘    └──────────────┘    └──────────────┘
       │                    │                   │                   │
       ▼                    ▼                   ▼                   ▼
  Ordonnance          Validation         Attribution lot       Sortie stock
  créée               pharmaceutique     FEFO/FIFO             LigneFacture
  (BROUILLON)         (VALIDEE)          (EN_PREPARATION)      (COMPLETE)
                                                                     │
┌──────────────┐    ┌──────────────┐    ┌──────────────┐             │
│  ARCHIVAGE   │◀───│  FACTURATION │◀───│ ADMINISTRATION│◀────────────┘
│  (Dossier)   │    │  (Comptable) │    │  (Infirmier)  │
└──────────────┘    └──────────────┘    └──────────────┘
```

### 5.2 États et transitions

| État | Acteur | Action suivante | État suivant |
|---|---|---|---|
| `BROUILLON` | Médecin | Créer ordonnance | `EN_ATTENTE_VALIDATION` |
| `EN_ATTENTE_VALIDATION` | Pharmacien | Valider | `VALIDEE` |
| `EN_ATTENTE_VALIDATION` | Pharmacien | Refuser (avec motif) | `REFUSEE` |
| `VALIDEE` | Préparateur | Préparer (attribuer lots) | `EN_PREPARATION` |
| `EN_PREPARATION` | Pharmacien | Dispenser | `COMPLETE` |
| `EN_PREPARATION` | Pharmacien | Dispenser partiellement | `PARTIELLE` |
| `COMPLETE` | Infirmier | Administrer | `ADMINISTREE` |
| `COMPLETE` | Système | Facturer | `FACTUREE` |
| `REFUSEE` | Médecin | Modifier et resoumettre | `EN_ATTENTE_VALIDATION` |
| `REFUSEE` | Médecin | Annuler | `ANNULEE` |

### 5.3 Événements métier générés

Chaque transition émet un événement TypeORM (`@AfterInsert`, `@AfterUpdate`) ou NestJS `EventEmitter` :

| Événement | Déclencheur | Consommateur |
|---|---|---|
| `ordonnance.creee` | Création ordonnance | Dashboard pharmacie, notification pharmacien |
| `ordonnance.validee` | Validation pharmaceutique | Préparateur, mise à jour planning |
| `dispensation.initiee` | Début préparation | Notification infirmier |
| `dispensation.completee` | Dispensation effectuée | Facturation (`FacturationService`), Dossier Médical |
| `stock.seuilAtteint` | Stock passe sous le seuil | Alertes, suggestion réapprovisionnement |
| `lot.rappele` | Lot marqué comme rappelé | Blocage dispensations, notification services |
| `lot.perime` | Date péremption dépassée | Inventaire, mise en quarantaine |

---

## 6. TRAÇABILITÉ ET AUDIT

### 6.1 État actuel

| Aspect | État |
|---|---|
| Audit des accès | ✅ `AuditInterceptor` global |
| Audit des actions | ⚠️ Partiel (headers X-Audit-*) |
| Historique des stocks | ❌ Aucun historique des modifications de stock |
| Traçabilité des lots | ❌ |
| Soft-delete | ❌ Pas de suppression logique |

### 6.2 Cible — Table d'historique des mouvements

```typescript
@Entity('mouvement_stock_historique')
export class MouvementStockHistorique {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 30 })
  type: 'ENTREE' | 'SORTIE' | 'TRANSFERT' | 'AJUSTEMENT' | 'INVENTAIRE';

  @ManyToOne(() => Medicament)
  medicament: Medicament;

  @ManyToOne(() => LotMedicament, { nullable: true })
  lot?: LotMedicament;

  @ManyToOne(() => Depot)
  depot: Depot;

  @Column({ type: 'int' })
  quantiteAvant: number;

  @Column({ type: 'int' })
  quantiteApres: number;

  @Column({ type: 'int' })
  quantiteMouvement: number; // positif=entrée, négatif=sortie

  @Column({ type: 'text', nullable: true })
  motif?: string;

  @Column({ type: 'uuid' })
  effectueParMembershipId: string;

  @ManyToOne(() => StaffMembership)
  effectueParMembership: StaffMembership;

  @Column({ length: 50, nullable: true })
  adresseIP?: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => User)
  user: User;

  @Column()
  userId: number;
}
```

---

## 7. SÉCURITÉ ET PERMISSIONS RBAC

### 7.1 Grille des permissions cibles

| Action | PHARMACIEN | PREPARATEUR | RESP_PHARMA | MEDECIN | INFIRMIER | ADMIN | DIRECTEUR |
|---|---|---|---|---|---|---|---|
| Lire médicaments | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Créer médicament | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Modifier médicament | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Supprimer médicament | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| Voir stocks | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gérer entrées stock | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Valider entrée | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Créer dispensation | ✅ | ✅ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Effectuer dispensation | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Gérer inventaires | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Valider ordonnance | ✅ | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ |
| Gérer stupéfiants | ❌ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Gérer transferts | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |
| Rapports/Statistiques | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ | ✅ |

### 7.2 Nouveaux groupes de rôles à créer

```typescript
// src/staff/permissions/role-groups.ts

export const PHARMACIE_ADMIN_ROLES = [
  StaffRole.PHARMACIEN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

export const PHARMACIE_VALIDATION_ROLES = [
  StaffRole.PHARMACIEN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];

export const STUPEFIANTS_ROLES = [
  StaffRole.PHARMACIEN, // Avec double signature obligatoire
  StaffRole.ADMIN_HOPITAL,
];

export const INVENTAIRE_ROLES = [
  StaffRole.PHARMACIEN,
  StaffRole.ADMIN_HOPITAL,
  StaffRole.MEDECIN_DIRECTEUR,
];
```

---

## 8. ARCHITECTURE TECHNIQUE CIBLE

### 8.1 Nouvelles entités à créer

| Entité | Table | Justification |
|---|---|---|
| `LotMedicament` | `lot_medicament` | Traçabilité réglementaire |
| `Depot` | `depot` | Multi-dépôts hospitaliers |
| `LigneOrdonnance` | `ligne_ordonnance` | Remplace le JSON libre sur `Ordonnance` |
| `TransfertStock` | `transfert_stock` | Transferts inter-dépôts |
| `MouvementStockHistorique` | `mouvement_stock_historique` | Audit trail complet |
| `AlerteStock` | `alerte_stock` | File d'alertes (stock faible, péremption) |
| `SubstitutionMedicament` | `substitution_medicament` | Règles d'équivalence thérapeutique |

### 8.2 Modifications d'entités existantes

| Entité | Modification |
|---|---|
| `Stock` | Ajouter `depotId`, supprimer `lot` et `datePeremption` (délégués à `LotMedicament`) |
| `LigneDispensation` | Ajouter `lotMedicamentId` (FK → LotMedicament) |
| `Ordonnance` | Supprimer `medicaments` (JSON), ajouter relation `@OneToMany → LigneOrdonnance` |
| `Dispensation` | Ajouter `statutValidation` (EN_ATTENTE, VALIDEE, REFUSEE) |

### 8.3 Nouveaux services

| Service | Responsabilité |
|---|---|
| `LotService` | CRUD lots, FEFO/FIFO, rappels |
| `DepotService` | Gestion des dépôts |
| `OrdonnancePharmacieService` | Lien ordonnance ↔ pharmacie |
| `FacturationPharmacieService` | Création auto LigneFacture |
| `MouvementHistoriqueService` | Enregistrement de tous les mouvements |
| `AlertePharmacieService` | Génération et gestion des alertes |
| `StupefiantService` | Gestion spéciale stupéfiants |
| `SubstitutionService` | Règles de substitution |

### 8.4 Nouveaux endpoints API

```
# === LOTS ===
POST   /pharmacie/lots                    # Créer lot
GET    /pharmacie/lots                    # Lister lots
GET    /pharmacie/lots/:id                # Détail lot
PATCH  /pharmacie/lots/:id/rappeler       # Rappel de lot

# === DÉPÔTS ===
POST   /pharmacie/depots
GET    /pharmacie/depots
GET    /pharmacie/depots/:id
PUT    /pharmacie/depots/:id

# === TRANSFERTS ===
POST   /pharmacie/transferts
GET    /pharmacie/transferts
PATCH  /pharmacie/transferts/:id/valider

# === ORDONNANCES (depuis pharmacie) ===
GET    /pharmacie/ordonnances             # Ordonnances en attente de validation
GET    /pharmacie/ordonnances/:id         # Détail ordonnance (format pharmacie)
PATCH  /pharmacie/ordonnances/:id/valider # Validation pharmaceutique
PATCH  /pharmacie/ordonnances/:id/refuser # Refus avec motif

# === SUBSTITUTIONS ===
GET    /pharmacie/medicaments/:id/equivalent  # Équivalents thérapeutiques

# === ALERTES ===
GET    /pharmacie/alertes                 # File d'alertes
PATCH  /pharmacie/alertes/:id/acquitter   # Acquitter une alerte

# === STUPÉFIANTS ===
GET    /pharmacie/stupefiants/registre    # Registre stupéfiants
POST   /pharmacie/stupefiants/mouvement   # Enregistrer mouvement stupéfiant

# === RAPPORTS ===
GET    /pharmacie/rapports/consommation   # Par service, médecin, période
GET    /pharmacie/rapports/valorisation   # Valeur du stock
GET    /pharmacie/rapports/mouvements     # Journal des mouvements
```

### 8.5 Architecture modulaire NestJS

```
src/pharmacie/
├── pharmacie.module.ts
├── pharmacie.controller.ts          # Endpoints existants (refactor)
├── pharmacie.service.ts             # Service existant (refactor)
├── medicament.entity.ts             # ✅ Existant
├── stock.entity.ts                  # 🔧 Modifié (ajout depotId)
├── lot-medicament.entity.ts         # 🆕
├── depot.entity.ts                  # 🆕
├── transfert-stock.entity.ts        # 🆕
├── mouvement-historique.entity.ts   # 🆕
├── alerte-stock.entity.ts           # 🆕
├── substitution.entity.ts           # 🆕
├── dispensation.entity.ts           # 🔧 Modifié (validation)
├── ligne-dispensation.entity.ts     # 🔧 Modifié (lotId)
├── entree-stock.entity.ts           # ✅ Existant
├── sortie-stock.entity.ts           # ✅ Existant
├── inventaire.entity.ts             # ✅ Existant
├── services/
│   ├── lot.service.ts               # 🆕
│   ├── depot.service.ts             # 🆕
│   ├── transfert.service.ts         # 🆕
│   ├── ordonnance-pharmacie.service.ts  # 🆕
│   ├── facturation-pharmacie.service.ts # 🆕
│   ├── mouvement-historique.service.ts  # 🆕
│   ├── alerte-pharmacie.service.ts      # 🆕
│   ├── substitution.service.ts          # 🆕
│   └── stupefiant.service.ts            # 🆕
├── controllers/
│   ├── pharmacie.controller.ts      # 🔧 Refactor
│   ├── lot.controller.ts            # 🆕
│   ├── depot.controller.ts          # 🆕
│   ├── transfert.controller.ts      # 🆕
│   ├── ordonnance-pharmacie.controller.ts  # 🆕
│   ├── alerte.controller.ts         # 🆕
│   └── rapport.controller.ts        # 🆕
├── dto/
│   ├── create-medicament.dto.ts     # ✅ Existant
│   ├── create-lot.dto.ts            # 🆕
│   ├── create-depot.dto.ts          # 🆕
│   ├── create-transfert.dto.ts      # 🆕
│   ├── validation-ordonnance.dto.ts # 🆕
│   ├── substitution.dto.ts          # 🆕
│   └── rapport-filtres.dto.ts       # 🆕
└── events/
    ├── ordonnance-validee.event.ts   # 🆕
    ├── dispensation-completee.event.ts  # 🆕
    └── stock-seuil-atteint.event.ts     # 🆕
```

---

## 9. UX/UI — INTERFACE PHARMACIEN

### 9.1 Écrans à créer / améliorer

| Écran | Composants clés | Priorité |
|---|---|---|
| **Dashboard Pharmacie** | Cartes : Ordonnances en attente, Alertes stock, Dispensations du jour, Top médicaments | 🟡 O1 |
| **Validation ordonnances** | Liste des ordonnances en attente, vue détaillée par ligne avec stocks disponibles, boutons Valider/Refuser/Substituer | 🔴 C2 |
| **Préparation/Dispensation** | Scan code-barres, sélection lot (FEFO), validation pharmacien, impression étiquette | 🔴 C5 |
| **Gestion des stocks** | Vue multi-dépôts, filtres par lot/péremption, alertes visuelles | 🔴 C4 |
| **Fiche médicament** | Infos complètes, stocks par dépôt, historique mouvements, équivalents | 🟠 I1 |
| **Historique patient** | Timeline des dispensations, ordonnances associées, allergies | 🟠 I3 |
| **Registre stupéfiants** | Double signature, journal horodaté, export PDF | 🟠 I10 |
| **Rapports** | Consommation, valorisation, mouvements, export Excel/PDF | 🟡 O2 |

### 9.2 Composants React partagés à créer

```
src/features/pharmacie/components/
├── PharmacieDashboard.tsx       # 🆕 Dashboard
├── OrdonnanceValidationList.tsx  # 🆕 Validation ordonnances
├── OrdonnanceDetail.tsx         # 🆕 Vue détaillée ordonnance
├── DispensationForm.tsx         # 🔧 Amélioré (scan, FEFO, lot)
├── LotSelector.tsx              # 🆕 Sélecteur de lot avec FEFO
├── StockAlertBadge.tsx          # 🆕 Badge alerte stock
├── PeremptionWarning.tsx        # 🆕 Avertissement péremption
├── SubstitutionDialog.tsx       # 🆕 Dialogue substitution
├── MedicamentQuickSearch.tsx    # 🆕 Recherche rapide avec scan
├── PatientDispensationHistory.tsx # 🆕 Historique patient
├── StupefiantRegister.tsx       # 🆕 Registre stupéfiants
├── BarcodeScanner.tsx           # 🆕 Scanner code-barres
└── PharmacieReports.tsx         # 🆕 Rapports
```

---

## 10. BENCHMARK INTERNATIONAL

Comparaison avec les solutions de référence :

| Fonctionnalité | MediQora Actuel | OpenMRS | Bahmni | ERPNext HC | Cerner/Epic |
|---|---|---|---|---|---|
| Catalogue médicaments | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gestion des stocks | ✅ Basique | ✅ | ✅ | ✅ | ✅ |
| **Gestion des lots** | ❌ | ✅ | ✅ | ✅ | ✅ |
| **FEFO/FIFO** | ❌ | ✅ | ✅ | ✅ | ✅ |
| **Multi-dépôts** | ❌ | ✅ | ✅ | ✅ | ✅ |
| Validation pharmaceutique | ❌ | ✅ | ✅ | ✅ | ✅ |
| Substitutions | ❌ | ✅ | ✅ | ❌ | ✅ |
| Interactions médicamenteuses | ❌ | ❌ | ❌ | ❌ | ✅ |
| Allergies patient | ❌ | ✅ | ✅ | ❌ | ✅ |
| Scan code-barres | ❌ | ✅ | ✅ | ✅ | ✅ |
| Facturation intégrée | 🟡 Partiel | ✅ | ✅ | ✅ | ✅ |
| Registre stupéfiants | ❌ | ❌ | ❌ | ❌ | ✅ |
| Rapports analytics | ❌ | ✅ | ✅ | ✅ | ✅ |
| Circuit complet tracé | ❌ | ✅ | ✅ | ✅ | ✅ |

**Fonctionnalités indispensables à intégrer (basées sur le benchmark) :**

1. Gestion des lots + FEFO/FIFO (tous les systèmes l'ont)
2. Validation pharmaceutique des ordonnances (standard hospitalier)
3. Multi-dépôts (tout hôpital > 50 lits en a besoin)
4. Traçabilité complète (obligation réglementaire)
5. Facturation intégrée (déjà initiée avec `LigneFacture.dispensationId`)
6. Substitutions/équivalents (qualité de service)

---

## 11. PLAN D'IMPLÉMENTATION PAR PHASES

### 📦 PHASE 0 — Fondations (1-2 semaines)
**Objectif :** Stabiliser et préparer le terrain sans casser l'existant.

| Tâche | Effort |
|---|---|
| ✅ Correction du bug PharmacyGuard (fait) | ✅ Done |
| 🔧 Ajouter `LigneOrdonnance` entity (migration du JSON) | 2j |
| 🔧 Ajouter `LotMedicament` entity | 1j |
| 🔧 Ajouter `Depot` entity | 1j |
| 🔧 Ajouter `MouvementStockHistorique` entity | 1j |
| 🔧 Migrations PostgreSQL | 1j |
| 🔧 Mise à jour `PharmacieModule` (nouveaux imports) | 0.5j |

### 📦 PHASE 1 — Lots & Multi-dépôts (2-3 semaines)
**Objectif :** Fondations réglementaires et architecturales.

| Tâche | Effort |
|---|---|
| 🔴 `LotService` + `LotController` | 2j |
| 🔴 `DepotService` + `DepotController` | 1j |
| 🔴 Algorithme FEFO/FIFO dans `LotService` | 2j |
| 🔴 Modifier `Stock` pour supporter `depotId` | 1j |
| 🔴 `MouvementHistoriqueService` (audit trail) | 2j |
| 🔴 Endpoints API lots + dépôts | 1j |
| 🧪 Tests unitaires lots/FEFO/dépôts | 2j |
| 🧪 Tests intégration (workflow entrée → lot → dispensation) | 2j |

### 📦 PHASE 2 — Circuit ordonnance ↔ pharmacie (3-4 semaines)
**Objectif :** Validation pharmaceutique et lien structuré.

| Tâche | Effort |
|---|---|
| 🔴 Migrer `Ordonnance.medicaments` JSON → `LigneOrdonnance` | 3j |
| 🔴 `OrdonnancePharmacieService` (validation, refus) | 3j |
| 🔴 Modifier `Dispensation` (statut validation, lien ligne ordonnance) | 2j |
| 🔴 Workflow Prescription → Validation → Dispensation | 3j |
| 🔴 `SubstitutionService` (équivalents thérapeutiques) | 2j |
| 🔴 `AlertePharmacieService` (stock faible, péremption, ordonnance en attente) | 2j |
| 🧪 Tests unitaires workflow complet | 3j |
| 🧪 Tests end-to-end (médecin prescrit → pharmacien valide → dispense) | 2j |

### 📦 PHASE 3 — Intégration clinique & facturation (2-3 semaines)
**Objectif :** Intégration complète avec le reste du SIH.

| Tâche | Effort |
|---|---|
| 🟠 `FacturationPharmacieService` (création auto `LigneFacture`) | 2j |
| 🟠 Intégration allergies patient (vérification croisée) | 1j |
| 🟠 Intégration Hospitalisation (planification, piluliers) | 3j |
| 🟠 `StupefiantService` + registre | 2j |
| 🟠 Enregistrement dans Dossier Médical | 1j |
| 🟠 Événements métier (EventEmitter) | 1j |
| 🧪 Tests intégration cross-module | 3j |

### 📦 PHASE 4 — UX/UI & Rapports (2-3 semaines)
**Objectif :** Interface moderne et analytics.

| Tâche | Effort |
|---|---|
| 🟡 Dashboard Pharmacie | 2j |
| 🟡 Validation ordonnances (UI) | 2j |
| 🟡 Scan code-barres (composant React) | 1j |
| 🟡 Historique patient | 1j |
| 🟡 Rapports et analytics | 2j |
| 🟡 Notifications (stock, péremption) | 1j |
| 🧪 Tests UI (React Testing Library) | 2j |
| 🧪 Tests end-to-end (Cypress) | 2j |

---

## 12. LIVRABLES DÉTAILLÉS

### 12.1 Nouvelles tables PostgreSQL

```sql
-- Table: lot_medicament
CREATE TABLE lot_medicament (
  id SERIAL PRIMARY KEY,
  numero_lot VARCHAR(100) NOT NULL,
  medicament_id INT NOT NULL REFERENCES medicament(id),
  depot_id INT NOT NULL REFERENCES depot(id),
  quantite_initiale INT NOT NULL,
  quantite_disponible INT NOT NULL,
  date_peremption DATE NOT NULL,
  date_reception DATE NOT NULL,
  prix_achat_unitaire DECIMAL(10,2),
  fournisseur VARCHAR(100),
  statut VARCHAR(20) DEFAULT 'ACTIF',
  motif_rappel TEXT,
  user_id INT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: depot
CREATE TABLE depot (
  id SERIAL PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  code VARCHAR(50) NOT NULL,
  emplacement VARCHAR(200),
  is_active BOOLEAN DEFAULT TRUE,
  user_id INT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: ligne_ordonnance
CREATE TABLE ligne_ordonnance (
  id SERIAL PRIMARY KEY,
  ordonnance_id INT NOT NULL REFERENCES ordonnance(id),
  medicament_id INT REFERENCES medicament(id),
  nom_medicament VARCHAR(200),
  dosage VARCHAR(100),
  frequence VARCHAR(100),
  duree VARCHAR(100),
  voie_administration VARCHAR(50),
  quantite_prescrite INT NOT NULL,
  quantite_delivree INT DEFAULT 0,
  statut VARCHAR(20) DEFAULT 'EN_ATTENTE',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Table: mouvement_stock_historique
CREATE TABLE mouvement_stock_historique (
  id SERIAL PRIMARY KEY,
  type VARCHAR(30) NOT NULL,
  medicament_id INT NOT NULL REFERENCES medicament(id),
  lot_id INT REFERENCES lot_medicament(id),
  depot_id INT NOT NULL REFERENCES depot(id),
  quantite_avant INT NOT NULL,
  quantite_apres INT NOT NULL,
  quantite_mouvement INT NOT NULL,
  motif TEXT,
  effectue_par_membership_id UUID REFERENCES staff_membership(id),
  adresse_ip VARCHAR(50),
  user_id INT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Table: alerte_stock
CREATE TABLE alerte_stock (
  id SERIAL PRIMARY KEY,
  type VARCHAR(30) NOT NULL, -- STOCK_FAIBLE, PEREMPTION, RUPTURE
  medicament_id INT NOT NULL REFERENCES medicament(id),
  depot_id INT REFERENCES depot(id),
  message TEXT NOT NULL,
  acquittee BOOLEAN DEFAULT FALSE,
  acquittee_par_membership_id UUID REFERENCES staff_membership(id),
  acquittee_a TIMESTAMP,
  user_id INT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMP DEFAULT NOW()
);

-- Table: substitution_medicament
CREATE TABLE substitution_medicament (
  id SERIAL PRIMARY KEY,
  medicament_source_id INT NOT NULL REFERENCES medicament(id),
  medicament_cible_id INT NOT NULL REFERENCES medicament(id),
  type VARCHAR(30) DEFAULT 'GENERIQUE', -- GENERIQUE, EQUIVALENT, ALTERNATIF
  priorite INT DEFAULT 1,
  user_id INT NOT NULL REFERENCES "user"(id),
  created_at TIMESTAMP DEFAULT NOW()
);
```

### 12.2 Tests à mettre en place

| Type | Cible | Scénarios |
|---|---|---|
| **Unitaire** | `LotService` | FEFO sélectionne bon lot, FIFO fallback, rappel bloque dispensation |
| **Unitaire** | `PharmacieService` | Création médicament, invalidation cache, tenant isolation |
| **Unitaire** | `OrdonnancePharmacieService` | Validation pharmaceutique OK, refus avec motif, substitution |
| **Unitaire** | `AlertePharmacieService` | Génération alerte stock faible, péremption < 30j, acquittement |
| **Intégration** | `PharmacieController` | CRUD médicaments, stocks, dispensations (200, 403, 404) |
| **Intégration** | `LotController` | CRUD lots, rappel lot, FEFO |
| **Intégration** | Workflow complet | Prescription → Validation → Préparation → Dispensation → Facturation |
| **End-to-End** | UI Pharmacie | Dashboard, validation ordonnance, dispensation avec scan |
| **End-to-End** | Cross-module | Médecin prescrit → Pharmacien valide → Infirmier administre → Comptable facture |
| **Performance** | Liste médicaments | Pagination cursor-based avec 10 000 médicaments |
| **Performance** | FEFO | Sélection lot parmi 100 000 lots |

### 12.3 Schéma résumé des relations

```
┌──────────┐       ┌──────────────┐       ┌─────────────┐
│  USER    │──1:N──│  MEDICAMENT  │──1:N──│  LOT        │
│(structure)│      │              │       │  MEDICAMENT │
└──────────┘       └──────────────┘       └──────┬──────┘
       │                  │                      │
       │1:N               │1:N                   │1:N
       ▼                  ▼                      ▼
┌──────────┐       ┌──────────────┐       ┌──────────────┐
│  DEPOT   │──1:N──│    STOCK     │──N:1──│MOUVEMENT     │
│          │       │              │       │HISTORIQUE    │
└──────────┘       └──────────────┘       └──────────────┘

┌──────────┐       ┌──────────────┐       ┌──────────────┐
│ PATIENT  │──1:N──│  ORDONNANCE  │──1:N──│LIGNE         │
│          │       │              │       │ORDONNANCE    │
└────┬─────┘       └──────────────┘       └──────┬───────┘
     │                                           │
     │1:N                                        │1:1
     ▼                                           ▼
┌──────────────┐                        ┌──────────────┐
│ DISPENSATION │──1:N──LIGNE_DISP───────│LIGNE_FACTURE │
│              │                        │              │
└──────────────┘                        └──────────────┘
     │
     │1:N
     ▼
┌──────────────┐
│   ALERTE     │
│   STOCK      │
└──────────────┘
```

---

> **📌 Conclusion :** Le module Pharmacie actuel est une base solide mais couvre environ **30%** des fonctionnalités attendues d'un module pharmacie hospitalier. Les lacunes principales sont la **gestion des lots**, le **circuit ordonnance→pharmacie structuré**, l'**absence de validation pharmaceutique**, et la **gestion multi-dépôts**. L'implémentation par phases proposée permet d'atteindre **95%+** de couverture fonctionnelle en 3-4 mois sans régression.
