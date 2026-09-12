# Refonte RBAC / ABAC — Mediqora SIH

> Version : 2.0.0 — Document de conception
> Portée : rôles, permissions, cloisonnement clinique/administratif, tarification,
> piste d'audit des ventes et des changements de prix.
> Base : code existant (`src/staff/permissions/role-groups.ts`, `membership-role.entity.ts`,
> `src/audit/audit.entity.ts`) et modules réellement présents dans `src/`.

---

## 0. Synthèse exécutive

L'existant est un RBAC **par groupes de rôles** (`*_ROLES`) appliqué par `@RequiredRoles()`,
avec bypass `SUPER_ADMIN`. Trois écarts majeurs par rapport au besoin métier :

1. **Pas de rôles gestionnaires dédiés** Pharmacie / Labo-Imagerie. Aujourd'hui, c'est le
   `PHARMACIEN` opérationnel qui porte les droits de gestion (prix, facturation, stats) — or
   il ne doit **pas** voir les prix ni le CA.
2. **Aucune séparation « opérationnel » vs « gestionnaire »** ni masquage de champs
   financiers (prix d'achat/vente, marge, CA) : `BILLING_READ_ROLES` inclut
   `PHARMACIEN`, `CAISSIER`, `RECEPTIONNISTE`, `SECRETAIRE`; le catalogue examens exposé
   via `EXAM_READ_ROLES` (= `CLINICAL_READ_ROLES`) contient déjà les prix ; les stats
   globales (`STATS_GLOBAL_ROLES`) incluent `MEDECIN_CHEF_SERVICE`.
3. **Traçabilité des ventes/prix dispersée** : `audit_logs` existe (avec chaîne de hachage
   forensique) mais il n'y a pas de modèle dédié « vente » ni « historique de tarif »
   interrogeable (qui a vendu quoi, à quel prix, marge, patient).

La cible introduit **2 (+1) rôles gestionnaires**, un **masquage de champs au niveau
sérialisation (ABAC)**, une **portée département**, et **3 nouvelles tables d'audit**
adossées à la chaîne de hachage existante.

### ⚠️ Incident de sécurité immédiat (déjà corrigé)
Une clé API (`sk-…`) était écrite en clair à la fin de `src/facturation/DOCUMENTATION_RBAC.md`.
Elle a été **retirée** du fichier. **Action requise : révoquer/rotationner cette clé** dans le
fournisseur concerné et vérifier l'historique Git (`git log -p -- src/facturation/DOCUMENTATION_RBAC.md`).
Tout secret commité doit être considéré comme compromis.

---

## 1. Modèle de rôles cible

### 1.1 Rôles conservés (19)

| Pôle | Rôles |
|---|---|
| Système | `SUPER_ADMIN` |
| Direction | `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| Médecins | `MEDECIN_CHEF_SERVICE`, `MEDECIN_SUPERVISEUR`, `MEDECIN_SIMPLE`, `MEDECIN_STAGIAIRE` |
| Soins | `INFIRMIER_CHEF`, `INFIRMIER_SUPERVISEUR`, `INFIRMIER_SIMPLE`, `INFIRMIER_STAGIAIRE`, `AIDE_SOIGNANT` |
| Médico-technique | `PHARMACIEN`, `LABORANTIN`, `TECHNICIEN_LABO` |
| Administratif | `SECRETAIRE`, `RECEPTIONNISTE`, `CAISSIER`, `COMPTABLE` |

### 1.2 Nouveaux rôles (3)

| Rôle | Niveau | Nature | Rôle métier |
|---|---|---|---|
| `ADMIN_PHARMACIE` | 8 | Gestionnaire (non clinique) | Supervise le module Pharmacie : prix, tarifs, facturation/vente du périmètre pharmacie, stocks, inventaires, stats pharmacie |
| `ADMIN_LABO_IMAGERIE` | 8 | Gestionnaire (non clinique) | Supervise Labo + Imagerie : tarification des examens, émission/vente des bons, factures du département, stats du pôle |
| `TECHNICIEN_IMAGERIE` | 3 | Opérationnel clinique | Exécute les examens d'imagerie, saisit les résultats, pas d'accès prix/finance |

Niveau 8 volontairement **inférieur** à `MEDECIN_DIRECTEUR` (9) et `ADMIN_HOPITAL` (10), afin
qu'ils soient invitables par la direction mais qu'ils ne puissent pas inviter un pair ou un
supérieur (`canInviteRoles`).

> Alternative : `ADMIN_PHARMACIE`/`ADMIN_LABO_IMAGERIE` pourraient être portés par le même
> `Identity` que le `PHARMACIEN`/`LABORANTIN` via un **second membership** (multi-structures)
> ou un scope département, mais la règle « un seul rôle actif par membership » impose un
> choix : **un gestionnaire de pôle est un rôle distinct**, pas un cumul.

### 1.3 Matrice de privilège (anti-escalade)

```
SUPER_ADMIN 12
ADMIN_HOPITAL 10
MEDECIN_DIRECTEUR 9
ADMIN_PHARMACIE 8  |  ADMIN_LABO_IMAGERIE 8
MEDECIN_CHEF_SERVICE 7
MEDECIN_SUPERVISEUR 6 | INFIRMIER_CHEF 6
MEDECIN_SIMPLE 5 | INFIRMIER_SUPERVISEUR 5
INFIRMIER_SIMPLE 4 | PHARMACIEN 4 | LABORANTIN 4
TECHNICIEN_LABO 3 | TECHNICIEN_IMAGERIE 3 | SECRETAIRE 3 | RECEPTIONNISTE 3 | CAISSIER 3 | COMPTABLE 3
AIDE_SOIGNANT 2 | MEDECIN_STAGIAIRE 2
INFIRMIER_STAGIAIRE 1
```

`ADMIN_PHARMACIE`/`ADMIN_LABO_IMAGERIE` (8) peuvent inviter jusqu'au niveau 7 (médecins chefs,
infirmiers chefs) : c'est cohérent pour un responsable de pôle qui recrute son personnel
technique, mais **pas** un cadre médical.

---

## 2. Principes de contrôle (RBAC + ABAC)

### 2.1 RBAC — qui peut faire l'action
Inchangé : groupes centralisés dans `role-groups.ts`, `@RequiredRoles(...GROUPE)`, bypass
`SUPER_ADMIN`. **Interdit** de lister des rôles en dur dans un controller.

### 2.2 ABAC — sur quoi, avec quel niveau de détail
Nouvelle dimension, **indépendante du CRUD** : la *visibilité financière* et la *portée*.

| Attribut | Valeurs | Effet |
|---|---|---|
| `structureId` | UUID | Cloisonnement multi-tenant (déjà via staff guards) |
| `departmentId` | int | `@RequireDepartmentScope()` — accès restreint au département |
| `scope` (`MembershipRole`) | GLOBAL / DEPARTMENT / TEMPORARY / PROJECT | Réduit la portée d'un rôle |
| `dataClassification` | PUBLIC / INTERNAL / CONFIDENTIAL / RESTRICTED | Sensibilité ressource |
| `financialVisible` | booléen (dérivé du rôle) | Masque `prixAchat`, `prixVente`, `marge`, `CA` |
| `ownPoleOnly` | PHARMACIE / LABO_IMAGERIE / — | Le gestionnaire ne voit que les factures de son pôle |

**Règle d'or ABAC financière :** un rôle non listé dans `PRICE_VIEW_ROLES` reçoit des DTO
**sans** les champs de prix ; un rôle non listé dans `GLOBAL_FINANCE_ROLES` n'accède à
**aucun** agrégat de revenus, frais, marges ou statistiques globales.

### 2.3 Nouveaux groupes transverses à créer

```ts
// Visibilité des prix (masquage de champs)
export const PRICE_VIEW_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, MEDECIN_DIRECTEUR, COMPTABLE,
  ADMIN_PHARMACIE,      // prix pharmacie
  ADMIN_LABO_IMAGERIE,  // tarifs examens
  CAISSIER,             // montants transactionnels (pas les prix catalogue)
];

// Tarification / mise à jour des prix
export const PHARMACY_PRICE_MANAGE_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, ADMIN_PHARMACIE, COMPTABLE,
];
export const EXAM_PRICE_MANAGE_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, ADMIN_LABO_IMAGERIE, COMPTABLE,
];
export const TARIF_MANAGE_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, ADMIN_PHARMACIE, ADMIN_LABO_IMAGERIE,
];

// Finances GLOBALES (revenus, frais, marges, stats) — strict
export const GLOBAL_FINANCE_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, MEDECIN_DIRECTEUR,
];
export const GLOBAL_FINANCE_EXPORT_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE,
];

// Finances de pôle (factures du périmètre uniquement)
export const PHARMACY_FINANCE_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, MEDECIN_DIRECTEUR, ADMIN_PHARMACIE,
];
export const LAB_IMAGING_FINANCE_ROLES = [
  SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, MEDECIN_DIRECTEUR, ADMIN_LABO_IMAGERIE,
];
```

### 2.4 Reclassement des rôles opérationnels (ABAC/portée)

| Avant | Après |
|---|---|
| `PHARMACIEN` ∈ `BILLING_CREATE/READ/UPDATE_ROLES`, `MEDICATION_UPDATE_ROLES` | **Retiré** des groupes financiers. Conserve : dispensation, lecture stock **sans prix**, validation pharmaceutique. |
| `LABORANTIN`/`TECHNICIEN_LABO` ∈ `EXAM_UPDATE_ROLES` | **Conservé** pour les résultats. **Retiré** de toute gestion tarifaire. Catalogue lu **sans prix**. |
| `SECRETAIRE`/`RECEPTIONNISTE` ∈ `BILLING_*` | **Retiré** des lectures/écritures financières globales. Conserve encaissement de proximité **uniquement** via `CAISSIER`. |
| `CAISSIER` ∈ `BILLING_READ_ROLES` | Restreint aux **transactions qu'il traite** (montants, pas prix catalogue ni stats). |
| `MEDECIN_CHEF_SERVICE` ∈ `STATS_*` | **Retiré** des stats globales ; accès stats **de son département** uniquement. |

---

## 3. Matrice de contrôle d'accès détaillée (Rôles × Modules/Actions)

Légende : **L** lecture · **C** création · **M** modification · **S** suppression/archivage ·
**V** validation · **$** prix visibles · **€** finance globale · **—** interdit.

### 3.1 Matrice de synthèse par module

| Module | L | C | M | S | V | Notes |
|---|---|---|---|---|---|---|
| **Patients** | Rôles cliniques + admin | Médecins, IDE, secrétaires | Médecins, IDE, secrétaires | ADMIN/DIRECTION | — | Voir §7.1 (frontière clinique/admin) |
| **Rendez-vous** | Rôles cliniques + secrétaires | Idem + secrétaires | Idem | ADMIN/DIRECTION/SECRETAIRE | — | |
| **Consultations** | Cliniques | Médecins/IDE seniors | Idem | ADMIN/DIRECTION | Médecins seniors | |
| **Ordonnances** | Cliniques | Médecins/IDE seniors + PHARMACIEN | Idem | ADMIN/DIRECTION | Médecins | |
| **Examens (Labo/Imagerie)** | Cliniques | Médecins/IDE + **ADMIN_LABO_IMAGERIE** (catalogue) | Idem + TECH_LABO/TECH_IMAGERIE (résultats) | ADMIN/DIRECTION | LABORANTIN | **$** réservé `EXAM_PRICE_MANAGE_ROLES` |
| **Actes chirurgicaux** | Cliniques | Médecins | Médecins | SUPER_ADMIN | — | |
| **Hospitalisation** | Cliniques | Médecins | Médecins/IDE seniors | ADMIN/DIRECTION | — | |
| **Pharmacie — catalogue/stock** | PHARMACIEN, ADMIN_PHARMACIE, ADMIN/DIRECTION | ADMIN_PHARMACIE | ADMIN_PHARMACIE | SUPER_ADMIN | — | **$** réservé `PHARMACY_PRICE_MANAGE_ROLES` |
| **Pharmacie — dispensation** | Cliniques + PHARMACIEN | Cliniques + PHARMACIEN | PHARMACIEN | — | PHARMACIEN | Vente: voir §6 |
| **Facturation (global)** | `GLOBAL_FINANCE_ROLES` | CAISSIER/COMPTABLE | Idem | SUPER_ADMIN | CAISSIER/COMPTABLE | **€** strict |
| **Factures pharmacie** | `PHARMACY_FINANCE_ROLES` | ADMIN_PHARMACIE/CAISSIER | Idem | SUPER_ADMIN | — | Périmètre pharmacie uniquement |
| **Factures labo/imagerie** | `LAB_IMAGING_FINANCE_ROLES` | ADMIN_LABO_IMAGERIE/CAISSIER | Idem | SUPER_ADMIN | — | Périmètre pôle uniquement |
| **Statistiques globales** | `GLOBAL_FINANCE_ROLES` | — | — | — | — | **€** |
| **Dashboard** | Cliniques + secrétaires | — | — | — | — | Vue globale réservée direction |
| **Staff** | ADMIN/DIRECTION | ADMIN/DIRECTION | Idem | SUPER_ADMIN | — | |
| **Départements** | Cliniques | SUPER_ADMIN | SUPER_ADMIN | SUPER_ADMIN | — | |
| **Audit / Journal** | ADMIN/DIRECTION/COMPTABLE (financier) | — | — | — | — | Lecture seule |
| **Abonnements** | ADMIN/DIRECTION/SECRETAIRE | — | ADMIN | — | — | |
| **Planning** | Cliniques + secrétaires | Admin/Direction/Chefs | Idem | SUPER_ADMIN | — | |
| **Messagerie** | Cliniques + direction | Idem | Modération encadrement | — | — | |
| **IA & analytics** | Direction + médecins seniors | — | — | — | — | |

### 3.2 Matrice Patient (module pilote — détail §7)

| Action | Rôles autorisés (cible) | Exclus |
|---|---|---|
| Lire liste/recherche | Cliniques + SECRETAIRE + RECEPTIONNISTE | PHARMACIEN? → **lecture minimale** (voir §7.1) |
| Lire dossier clinique complet | Médecins, IDE, LABORANTIN, TECH_LABO, TECH_IMAGERIE | AIDE_SOIGNANT (vitals only), support admin |
| Créer | Médecins, IDE, SECRETAIRE | Pharmacien, labo, caisse |
| Modifier (identité/administratif) | SECRETAIRE, RECEPTIONNISTE, ADMIN_HOPITAL | Cliniques (sauf champs cliniques) |
| Modifier (clinique) | Médecins, IDE seniors | Support admin, caisse |
| Archiver/Supprimer | ADMIN_HOPITAL, MEDECIN_DIRECTEUR, SUPER_ADMIN | Tous les autres |
| Transférer | Médecins, IDE chefs | Support, caisse |
| Exporter (CSV) | `DATA_EXPORT_ROLES` moins support non habilité | Pharmacien, caisse, labo |
| Voir données de facturation du patient | `GLOBAL_FINANCE_ROLES` + CAISSIER (ses transactions) | Cliniques (hors direction), pharmacien op., labo |

---

## 4. Architecture de données — piste d'audit (ventes & tarifs)

### 4.1 Principe
- **Append-only**. Aucun `UPDATE`/`DELETE` applicatif sur les tables d'audit.
- Chaque enregistrement porte l'acteur (`identity_id`, `membership_id`), le contexte
  (structure, département, IP, corrélation) et l'horodatage serveur.
- Adossement à la **chaîne de hachage** existante (`audit_logs.previous_hash/current_hash/signature`)
  pour l'infalsifiabilité.

### 4.2 Nouvelles entités

#### `sales_transaction` — une vente/encaissement
| Colonne | Type | Note |
|---|---|---|
| `id` | uuid PK | |
| `structure_id` | uuid | tenant |
| `department_id` | int NULL | pôle/département |
| `module` | enum `PHARMACY, LAB, IMAGING, CONSULTATION, ACTE, HOSPITALIZATION, OTHER` | origine |
| `patient_id` | int NULL | patient concerné |
| `sold_by_identity_id` | uuid | qui a vendu |
| `sold_by_membership_id` | uuid | membership au moment de la vente |
| `cashier_identity_id` | uuid NULL | qui a encaissé (si distinct) |
| `facture_id` | int NULL | lien facture |
| `reference` | varchar | n° de vente unique par structure |
| `currency` | varchar(3) | XOF/CDF/USD… |
| `gross_amount` | numeric(14,2) | brut |
| `discount_amount` | numeric(14,2) | remises |
| `net_amount` | numeric(14,2) | net payé |
| `cost_amount` | numeric(14,2) NULL | coût (réservé financiers) |
| `margin_amount` | numeric(14,2) NULL | marge (réservé financiers) |
| `payment_method` | enum `CASH, CARD, MOBILE, INSURANCE, TRANSFER, OTHER` | |
| `status` | enum `DRAFT, CONFIRMED, CANCELLED, REFUNDED` | |
| `occurred_at` | timestamptz | date métier |
| `created_at` | timestamptz | date système |
| `correlation_id` | varchar(36) | traçage distribué |
| `audit_log_id` | bigint NULL | lien vers `audit_logs` |

Index : `(structure_id, occurred_at)`, `(module, occurred_at)`, `(patient_id)`,
`(sold_by_identity_id, occurred_at)`, unique `(structure_id, reference)`.

#### `sales_transaction_line` — détail par article
| Colonne | Type | Note |
|---|---|---|
| `id` | uuid PK | |
| `transaction_id` | uuid FK → sales_transaction (ON DELETE RESTRICT) | |
| `item_type` | enum `MEDICAMENT, EXAMEN, ACTE, CHAMBRE, CONSULTATION, AUTRE` | |
| `item_id` | int NULL | |
| `item_code` | varchar | code catalogue |
| `item_label` | varchar | libellé figé au moment de la vente |
| `quantity` | numeric(12,3) | |
| `unit_price` | numeric(14,2) | prix de vente appliqué |
| `unit_cost` | numeric(14,2) NULL | coût (masqué aux non-financiers) |
| `tva_rate` | numeric(5,2) NULL | |
| `total_amount` | numeric(14,2) | |
| `created_at` | timestamptz | |

#### `price_change_log` — historique des tarifs/prix
| Colonne | Type | Note |
|---|---|---|
| `id` | uuid PK | |
| `structure_id` | uuid | |
| `module` | enum (idem `sales_transaction.module`) | |
| `item_type` | enum (idem ligne) | |
| `item_id` | int | |
| `item_code` | varchar | |
| `field` | enum `PRIX_VENTE, PRIX_ACHAT, TARIF, TVA` | |
| `old_value` | numeric(14,2) NULL | |
| `new_value` | numeric(14,2) NULL | |
| `currency` | varchar(3) | |
| `changed_by_identity_id` | uuid | |
| `changed_by_membership_id` | uuid | |
| `reason` | text NULL | motif obligatoire pour hausse |
| `effective_from` | timestamptz | date d'effet |
| `approved_by_identity_id` | uuid NULL | double validation si seuil dépassé |
| `ip_address` | inet | |
| `correlation_id` | varchar(36) | |
| `created_at` | timestamptz | |

Index : `(structure_id, module, item_type, item_id, created_at)`,
`(changed_by_identity_id, created_at)`.

#### `access_audit` (optionnel, si besoin d'ABAC fin)
Lecture de dossier patient / export : déjà couvert par `audit_logs` (`action=READ/EXPORT`,
`resourceType=PATIENT`, `containsSensitiveData=true`). Pas de nouvelle table nécessaire.

### 4.3 Règles d'enregistrement (obligatoires)
1. **Toute dispensation/vendre un bon/examen** → 1 `sales_transaction` + N lignes +
   1 `audit_log` (`action=CREATE`, `resourceType=FACTURE/DISPENSATION`, `metadata={transactionId}`).
2. **Toute modification de prix/tarif** → 1 `price_change_log` + 1 `audit_log`
   (`action=UPDATE`, `resourceType=TARIF/MEDICAMENT`, `oldValues/newValues`).
3. **Tout encaissement** → 1 `audit_log` (`resourceType=PAIEMENT`) relié à la transaction.
4. Le `cost_amount`/`margin_amount`/`unit_cost` ne sont **jamais** renvoyés aux rôles hors
   `GLOBAL_FINANCE_ROLES`.
5. Rétention : vente 10 ans, tarifs 10 ans, RGPD : conservation légale comptable prioritaire.

### 4.4 Requêtes de contrôle (exemples attendus)
- « Qui a vendu/encaissé quoi, quand, à quel montant, pour quel patient » :
  `sales_transaction` jointe `sales_transaction_line` + `patient`.
- « Qui a modifié le prix X et quand » : `price_change_log` filtré par item.
- « Écart de caisse » : somme `sales_transaction` par `cashier` vs `paiement`.
- « Top ventes pharmacie / CA par exam » : réservé `GLOBAL_FINANCE_ROLES` (ou pôle).

---

## 5. Revue module par module

Pour chaque module : **lecture**, **écriture**, **exclusions**, et **frontière clinique/admin**.

### 5.1 Patients (pilote — détail §7)
- Lecture clinique : cliniques + labo/imagerie. Lecture administrative : secrétaires, accueil.
- Exclusions : aucun accès au dossier clinique pour CAISSIER, PHARMACIEN (hors lignes de
  dispensation), SECRETAIRE (données cliniques).
- Frontière : **l'identité/administratif** est éditable par le secrétariat ; **le contenu
  clinique** est éditable par les soignants. L'historique financier du patient est isolé.

### 5.2 Rendez-vous
- L : cliniques, secrétaires, accueil. C/M : cliniques, secrétaires. S : direction/secrétariat.
- Exclusion : pharmacie/labo/caisse (sauf lecture de leur propre agenda).

### 5.3 Consultations
- L : cliniques. C/M : médecins + IDE seniors. V : médecins seniors. S : direction.
- Exclusion : support administratif, caisse, pharmacie opérationnelle.

### 5.4 Ordonnances
- C/M : médecins, IDE seniors, PHARMACIEN (actes pharmaceutiques). L : cliniques.
- S : direction. Exclusion : secrétariat, caisse.

### 5.5 Examens (Labo + Imagerie)
- Catalogue : L sans prix pour opérationnels ; **L avec prix** pour `EXAM_PRICE_MANAGE_ROLES`.
- C : médecins/IDE ; ADMIN_LABO_IMAGERIE (catalogue). M résultats : LABORANTIN,
  TECH_LABO, TECH_IMAGERIE. V : LABORANTIN.
- Vente de bon d'examen : ADMIN_LABO_IMAGERIE / CAISSIER → `sales_transaction(module=LAB|IMAGING)`.
- Exclusion : pharmacien opérationnel, secrétariat non habilité.

### 5.6 Actes chirurgicaux
- C/M : médecins. L : cliniques. S : SUPER_ADMIN.
- Exclusion : support, caisse, pharmacie.

### 5.7 Hospitalisation & suivi
- L : cliniques. C : médecins. M : médecins + IDE seniors. S : direction.
- Exclusion : support non soignant.

### 5.8 Dossier médical / clinical-context
- L : soignants autorisés + direction. M : médecins/IDE. S : direction (destruction logique).
- Toute lecture de dossier marquée `containsSensitiveData=true` dans `audit_logs`.

### 5.9 Pharmacie (catalogue, stock, dispensation)
- Catalogue/stock L : PHARMACIEN, ADMIN_PHARMACIE, direction — **sans prix** pour PHARMACIEN.
- Catalogue/stock C/M : **ADMIN_PHARMACIE** (+ direction). S : SUPER_ADMIN.
- Dispensation : PHARMACIEN + IDE (dispense), C : cliniques + PHARMACIEN.
- Prix/CA pharmacie : **ADMIN_PHARMACIE**, direction, comptable (`PHARMACY_FINANCE_ROLES`).
- Exclusion : PHARMACIEN n'accède ni aux prix d'achat/vente, ni aux stats financières, ni au CA.

### 5.10 Laboratoire & Imagerie (pôle)
- Catalogue L : opérationnels **sans prix** ; C/M tarification : ADMIN_LABO_IMAGERIE.
- Bons d'examen : émission/vente by ADMIN_LABO_IMAGERIE ; encaissement CAISSIER.
- Factures du pôle : `LAB_IMAGING_FINANCE_ROLES` uniquement.
- Exclusion : LABORANTIN/TECH_LABO/TECH_IMAGERIE sur prix et factures.

### 5.11 Facturation / Paiement / Caisse
- Lecture globale & rapports : `GLOBAL_FINANCE_ROLES`. Export : `GLOBAL_FINANCE_EXPORT_ROLES`.
- Création facture/paiement : CAISSIER, COMPTABLE (+ direction). Validation : CAISSIER/COMPTABLE.
- Remboursement : direction + COMPTABLE. Suppression : SUPER_ADMIN.
- Vues de pôle : ADMIN_PHARMACIE / ADMIN_LABO_IMAGERIE (leur périmètre).
- Exclusion : cliniques (sauf MEDECIN_DIRECTEUR), secrétaires, pharmacien op, labo.

### 5.12 Statistiques & Dashboard
- Global (revenus, frais, marges, CA) : `GLOBAL_FINANCE_ROLES` uniquement.
- Par département : chefs de service limités à leur département.
- Dashboard opérationnel : cliniques + secrétaires (sans montants).

### 5.13 Audit / Observabilité
- L : ADMIN_HOPITAL, MEDECIN_DIRECTEUR, SUPER_ADMIN ; **COMPTABLE** pour le volet financier
  (`resourceType ∈ {FACTURE, PAIEMENT, TARIF}`).
- Aucune écriture/modification possible.

### 5.14 Staff / Départements / Abonnements / Planning
- Staff & départements : direction (départements = SUPER_ADMIN en gestion).
- Abonnements : ADMIN_HOPITAL (gestion), direction/lecture.
- Planning : création/modification réservées aux chefs + admin.

### 5.15 Messagerie / Notifications / IA / Print / Upload
- Messagerie : cliniques + direction ; modération encadrement.
- IA : direction + médecins seniors (+ IDE seniors pour l'aide à la décision).
- Print/Export : contrôlés par `DATA_EXPORT_ROLES` et la classification de la ressource.

### 5.16 Break-glass
- Réservé direction/médecins, tracé (`BREAK_GLASS_*` dans `audit_logs`), revue obligatoire.

---

## 6. Réorganisation rôle par rôle (cible)

| Rôle | Accès principaux | Restrictions clés |
|---|---|---|
| `SUPER_ADMIN` | Tout (bypass) | Doit rester traçé (break-glass / audit) |
| `ADMIN_HOPITAL` | Tous modules ; **€** finance globale ; tarifs ; staff | Pas d'acte clinique |
| `MEDECIN_DIRECTEUR` | Clinique complet + **€** finance globale + stats | Pas de gestion staff technique |
| `ADMIN_PHARMACIE` | Pharmacie : prix, vente, factures pôle, stocks, stats pôle | Pas d'accès clinique patient, pas de finance hors pôle |
| `ADMIN_LABO_IMAGERIE` | Labo/imagerie : tarifs, bons, factures pôle, stats pôle | Pas d'accès clinique patient, pas de finance hors pôle |
| `COMPTABLE` | **€** finance globale, factures, remboursements, audit financier | Pas de clinique, pas de tarifs catalogue hors facturation |
| `MEDECIN_CHEF_SERVICE` | Clinique + stats de son département | Pas de finance globale |
| `MEDECIN_SUPERVISEUR/SIMPLE` | Clinique | Pas de finance, pas de stats globales |
| `MEDECIN_STAGIAIRE` | Lecture + brouillon sous supervision | Pas de validation, pas de finance |
| `INFIRMIER_CHEF/SUPERVISEUR` | Clinique + encadrement soins | Pas de finance |
| `INFIRMIER_SIMPLE` | Soins, dispense | Pas de prix/finance |
| `INFIRMIER_STAGIAIRE`/`AIDE_SOIGNANT` | Soins de base, lecture limitée | Pas de prescription/validation |
| `PHARMACIEN` | Catalogue/stock **sans prix**, dispensation, validation pharma | **Aucun prix, CA, stat financière** |
| `LABORANTIN` | Examens : saisie + validation résultats | Pas de prix ni facture |
| `TECHNICIEN_LABO` | Saisie résultats | Pas de validation ni prix |
| `TECHNICIEN_IMAGERIE` | Saisie résultats imagerie | Pas de validation ni prix |
| `SECRETAIRE` | Patients (admin), RDV, planning | Pas de dossier clinique, pas de finance |
| `RECEPTIONNISTE` | Accueil, RDV, enregistrement patient | Pas de clinique, pas de finance |
| `CAISSIER` | Encaissement, transactions qu'il traite | Pas de prix catalogue, pas de stats |

---

## 7. Module pilote — Gestion des Patients (spécification)

### 7.1 Frontière vue clinique / vue administrative

| Dimension | Vue clinique | Vue administrative |
|---|---|---|
| Données | Diagnostic, antécédents, examens, prescriptions, constantes, allergies, notes | Identité, coordonnées, assurance, rendez-vous, documents administratifs |
| Rôles | Médecins, IDE, LABORANTIN, TECH_LABO, TECH_IMAGERIE | SECRETAIRE, RECEPTIONNISTE, ADMIN_HOPITAL |
| Actions | C/M contenu clinique, valider, prescrire | C/M identité & RDV, admettre, facturer (via module facturation) |
| Isolation | Le secrétariat **ne lit pas** le contenu clinique | Les soignants **ne modifient pas** l'identité administrative (sauf urgence tracée) |

### 7.2 Décision d'accès

| Rôle | Lecture identité | Lecture clinique | Création | Modif. admin | Modif. clinique | Archive | Export |
|---|:--:|:--:|:--:|:--:|:--:|:--:|:--:|
| SUPER_ADMIN | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| ADMIN_HOPITAL | ✅ | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ |
| MEDECIN_DIRECTEUR | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| MEDECIN_CHEF_SERVICE | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ |
| MEDECIN_SUPERVISEUR | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| MEDECIN_SIMPLE | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| MEDECIN_STAGIAIRE | ✅ | ✅ | ❌ | ❌ | ❌(brouillon) | ❌ | ❌ |
| INFIRMIER_CHEF | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| INFIRMIER_SUPERVISEUR | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ✅ |
| INFIRMIER_SIMPLE | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ |
| INFIRMIER_STAGIAIRE | ✅ | ✅ (limité) | ❌ | ❌ | ❌ | ❌ | ❌ |
| AIDE_SOIGNANT | ✅ | constantes only | ❌ | ❌ | constantes | ❌ | ❌ |
| PHARMACIEN | ✅ (minimale) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| LABORANTIN / TECH_LABO / TECH_IMAGERIE | ✅ (minimale) | ✅ (données d'examen liées) | ❌ | ❌ | ❌ | ❌ | ❌ |
| SECRETAIRE | ✅ | ❌ | ✅ | ✅ | ❌ | ❌ | ✅ (admin) |
| RECEPTIONNISTE | ✅ | ❌ | ✅ | ✅ (limité) | ❌ | ❌ | ❌ |
| CAISSIER | ✅ (minimale) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| COMPTABLE | ✅ (minimale) | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ (financier) |
| ADMIN_PHARMACIE / ADMIN_LABO_IMAGERIE | ✅ (minimale) | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |

« Minimale » = nom, identifiant patient, sexe/âge nécessaire au service — **jamais** le
dossier clinique.

### 7.3 Contrôles à implémenter pour Patients
- `@RequiredRoles(...PATIENT_READ_ROLES)` : retirer `PHARMACIEN`, `CAISSIER`, `COMPTABLE`,
  `SECRETAIRE`, `RECEPTIONNISTE` de la **lecture clinique** ; créer
  `PATIENT_CLINICAL_READ_ROLES` (soignants + direction) et `PATIENT_ADMIN_READ_ROLES`
  (secrétaires/accueil/direction), puis router `GET /patients/:id` vs `GET /patients/:id/clinical`.
- Sérialisation conditionnelle : endpoint `GET /patients/:id` renvoie un `PatientAdminView`
  pour support/admin et un `PatientClinicalView` pour soignants (jamais l'inverse).
- Toute lecture de dossier → `audit_logs` `action=READ`, `resourceType=PATIENT`,
  `containsSensitiveData=true`.
- Export CSV → `DATA_EXPORT_ROLES` **restreint** (direction + données habilitées).

---

## 8. Plan de mise en œuvre

| Phase | Contenu | Fichiers |
|---|---|---|
| 0 | **Rotation de la clé API exposée** + purge historique | hors code / Git |
| 1 | Ajout rôles `ADMIN_PHARMACIE`, `ADMIN_LABO_IMAGERIE`, `TECHNICIEN_IMAGERIE` | `membership-role.entity.ts` + migration `ALTER TYPE` |
| 2 | Nouveaux groupes `*_FINANCE_*`, `PRICE_*`, `PATIENT_*_READ_ROLES` | `staff/permissions/role-groups.ts` |
| 3 | Reclassement des groupes existants (retraits PHARMACIEN/LABO/support des `BILLING_*`, `STATS_*`, `EXAM_UPDATE`) | `role-groups.ts` + controllers |
| 4 | Masquage de champs (ABAC) : intercepteur/serializer `FinancialMaskInterceptor` | `common/interceptors/`, DTOs |
| 5 | Tables d'audit `sales_transaction`, `sales_transaction_line`, `price_change_log` | migration + entités `src/audit/` |
| 6 | Émission d'audit ventes/prix dans Pharmacie, Examens, Facturation | services concernés |
| 7 | Endpoints pôle (factures pharmacie / labo) filtrés par `departmentId` | `facturation`, `pharmacie`, `examens` |
| 8 | Sync frontend (enum, roleGroups, `usePermissions`, Sidebar) | `src/types/permissions.ts`, `roleGroups.ts` |
| 9 | Tests : matrices de rôles, masquage prix, audit ventes/prix, non-régression | `*.spec.ts` |

### Critères d'acceptation
- Un `PHARMACIEN` reçoit une réponse **sans** `prixAchat`/`prixVente`/`marge`/CA ; un
  `ADMIN_PHARMACIE` les reçoit pour la pharmacie uniquement.
- Un `LABORANTIN`/`TECH_*` ne voit aucun prix ; `ADMIN_LABO_IMAGERIE` gère les tarifs du pôle.
- Seuls `SUPER_ADMIN`, `ADMIN_HOPITAL`, `COMPTABLE`, `MEDECIN_DIRECTEUR` accèdent aux
  revenus/frais/marges/stats globales.
- Chaque vente/encaissement et chaque changement de prix est retrouvable avec
  acteur + horodatage + montant + patient + motif.
- Aucune route ne reste sans `@RequiredRoles()`.

### Risques
- **Rétro-compatibilité** : retirer des rôles des groupes `BILLING_*`/`STATS_*` peut casser
  des écrans existants → déployer avec feature-flag et tests de non-régression.
- **Règle « un seul rôle actif »** : un pharmacien-gestionnaire doit avoir le rôle
  `ADMIN_PHARMACIE` (pas un cumul) → prévoir la migration des rôles en base.
- **Masquage** : ne jamais se reposer sur le frontend pour cacher un prix ; le backend doit
  omettre le champ.

---

## 9. Annexe — Mapping modules → groupes de rôles (état cible)

| Module | L | C | M | S | V | $/€ |
|---|---|---|---|---|---|---|
| Patients | `PATIENT_CLINICAL_READ` + `PATIENT_ADMIN_READ` | `PATIENT_CREATE` | `PATIENT_UPDATE` (scindé clinique/admin) | `PATIENT_DELETE` | — | `PRICE_VIEW` (facturation patient) |
| Examens | `EXAM_READ` | `EXAM_CREATE` + `ADMIN_LABO_IMAGERIE` | `EXAM_UPDATE` / `EXAM_RESULT_ROLES` | `EXAM_DELETE` | `LABORANTIN` | `EXAM_PRICE_MANAGE` |
| Pharmacie | `MEDICATION_READ` | `MEDICATION_CREATE` (ADMIN_PHARMACIE) | `PHARMACY_PRICE_MANAGE` | `SUPER_ADMIN` | `PHARMACIEN` (dispensation) | `PHARMACY_PRICE_MANAGE` |
| Facturation | `GLOBAL_FINANCE_ROLES` + `*_FINANCE_ROLES` | `BILLING_CREATE` (caisse/compta) | `BILLING_UPDATE` | `SUPER_ADMIN` | `BILLING_VALIDATE` | `GLOBAL_FINANCE_ROLES` |
| Stats | `GLOBAL_FINANCE_ROLES` / département | — | — | — | — | `GLOBAL_FINANCE_ROLES` |
| Audit | `AUDIT_READ` + `COMPTABLE` (financier) | — | — | — | — | — |

---

## 10. Petites structures — cumul de rôles & habilitations

### 10.1 État actuel
- La table `membership_role` et `StaffMembership.getActiveRoles()` **gèrent déjà des listes**.
- **Mais** `MembershipRoleService.assignRole()` refuse tout chevauchement temporel (409) :
  invariant « un seul rôle actif par membership » (`membership-role.service.ts:114-169`).
- `UQ_MEMBERSHIP_ACTIVE` interdit un **2ᵉ membership actif** pour la même personne + structure.

➡️ Aujourd'hui, un pharmacien-caissier est **impossible** sans choisir un modèle ci-dessous.

### 10.2 Trois modèles possibles

| | A. Multi-rôle (union) | B. Multi-rôle encadré (allowlist + SoD) | C. Rôle principal + habilitations *(recommandé)* |
|---|---|---|---|
| Principe | On autorise N rôles actifs ; permissions = **union** | N rôles, mais combinaisons autorisées et exclusions obligatoires | 1 rôle métier + **capacités** granulaires, bornées et traçables |
| Complexité | Faible | Moyenne | Moyenne |
| Moindre privilège | ❌ Mauvais (cumul large) | ⚠️ Moyen | ✅ Bon (capacité ciblée) |
| Petites structures | ✅ Très simple | ✅ Bon compromis | ✅ Idéal |
| Traçabilité « au nom de quel rôle ? » | Difficile | Difficile | ✅ Facile (capacité nommée) |
| Risque fraude (auto-contrôle) | Élevé | Réduit par SoD | Réduit par plafonds + journal |

### 10.3 Modèle recommandé (C) — rôle principal + habilitations

**Principe :** le rôle reste le **titre métier** (PHARMACIEN) ; les fonctions annexes sont des
**habilitations** explicites, bornées (périmètre, montant, temps).

```sql
CREATE TABLE membership_capability (
  id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
  membership_id uuid NOT NULL REFERENCES staff_membership(id) ON DELETE CASCADE,
  capability varchar(64) NOT NULL,      -- ex: CASH_RECEIVE
  scope enum('GLOBAL','DEPARTMENT','TEMPORARY') NOT NULL DEFAULT 'DEPARTMENT',
  department_id int NULL,
  max_amount numeric(14,2) NULL,        -- plafond par transaction
  currency varchar(3) NULL,
  valid_from timestamptz NOT NULL,
  valid_to timestamptz NULL,            -- shift / intérim
  granted_by uuid NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_capability_active
  ON membership_capability(membership_id, capability, coalesce(department_id,0))
  WHERE valid_to IS NULL;
```

**Capacités de base (enum `Capability`) :**

| Capacité | Effet | Rôles qui la portent naturellement |
|---|---|---|
| `CASH_RECEIVE` | Encaisser (transactions du périmètre) | CAISSIER |
| `CASH_REFUND` | Rembourser (plafonné) | COMPTABLE, direction |
| `PHARMACY_PRICE_UPDATE` | Modifier prix pharmacie | ADMIN_PHARMACIE |
| `EXAM_PRICE_UPDATE` | Modifier tarifs examens | ADMIN_LABO_IMAGERIE |
| `DISPENSE` | Dispenser | PHARMACIEN, IDE |

**Résolution des permissions :**
```
permissionsEffectives = permissions(rôle principal)
                      ∪ capacités(membership, actives, dans le périmètre)
```
Les **capacités ne donnent jamais** les vues financières globales : `CASH_RECEIVE` ne
donne accès qu'aux montants des transactions que l'agent traite, jamais aux prix
catalogue d'achat, ni aux stats.

**Guards :** ajouter `@RequireCapability('CASH_RECEIVE')` (à côté de `@RequiredRoles`).
Ex. caisse pharmacie : `@RequiredRoles(PHARMACY_ROLES)` **ou** `@RequireCapability('CASH_RECEIVE')`.

#### Exemple concret : petit hôpital, pharmacien aussi à la caisse
- Rôle : `PHARMACIEN` (niveau 4).
- Habilitation : `CASH_RECEIVE`, scope `DEPARTMENT` = département Pharmacie,
  `max_amount = 200 000`, `valid_to = fin de shift`.
- Résultat :
  - il **dispense** (rôle) et **encaisse** les ventes pharmacie (capacité) ;
  - il **ne voit pas** `prixAchat`/`prixVente` catalogue, ni marges, ni CA global ;
  - chaque encaissement est tracé : `sales_transaction.sold_by_identity_id` (dispensateur)
    et `cashier_identity_id` (encaisseur) peuvent être la même personne → **alerte auto-contrôle** ;
  - à l'expiration du `valid_to`, la capacité disparaît automatiquement.

### 10.4 Si l'option B (multi-rôle) est retenue

Garde-fous obligatoires :
1. **Allowlist** : seules les paires explicitement autorisées sont acceptées
   (ex. `PHARMACIEN + CAISSIER`, `INFIRMIER_SIMPLE + CAISSIER`).
2. **Maximum 2 rôles** actifs.
3. **Séparation des tâches (SoD) — paires INTERDITES :**
   - `CAISSIER` + `COMPTABLE` (encaisser + comptabiliser) ;
   - `PHARMACIEN` + `ADMIN_PHARMACIE` (dispenser + fixer les prix → auto-avantagement) ;
   - `MEDECIN_*` + `PHARMACIEN` (prescrire + dispenser) ;
   - `LABORANTIN` + `ADMIN_LABO_IMAGERIE` (résultats + tarifs) ;
   - `ADMIN_HOPITAL` + tout rôle opérationnel (conflit d'intérêt) ;
   - `MEDECIN_DIRECTEUR` + `PHARMACIEN`.
4. **Visibilité financière = union plafonnée** : `financialVisible` reste vrai si **au moins un**
   rôle l'autorise, mais les **agrégats globaux** ne sont ouverts que si le rôle principal les
   autorise.
5. **Traçabilité** : `audit_logs.metadata.roleContext` indique le rôle utilisé pour l'action
   (sinon impossible de savoir « au nom de quel rôle »).
6. **Front** : `getActiveRoles()` renvoie plusieurs rôles → l'UI doit afficher « Pharmacien +
   Caissier » et l'utilisateur doit choisir le **rôle actif** (mode) lors des actions sensibles.

### 10.5 Anti-fraude (valable quel que soit le modèle)
- `sales_transaction` enregistre **dispensateur ≠ encaisseur** quand c'est possible ; si
  identiques → flag `self_cashout=true` + audit `SECURITY_VIOLATION` (contrôle a posteriori).
- Plafond de caisse par agent (`max_amount`) et **écart de caisse** quotidien obligatoire.
- Toute modification de prix reste **inaccessible** à l'opérationnel, même multi-rôle
  (revue `PRICE_VIEW_ROLES` prioritaire sur l'union).
- Journal append-only : qui, quand, quoi, montant, patient, rôle/capacité utilisé.

### 10.6 Recommandation
Pour une petite structure, **option C** : elle évite d'exploser la matrice RBAC, respecte
la règle « le pharmacien ne voit pas les prix/CA », et reste auditable. L'option B n'est
justifiée que si vous voulez un vrai cumul de **titres métier** (ex. infirmier qui est aussi
caissier à temps partiel), au prix d'une gouvernance SoD plus lourde.

---

## 11. Gouvernance des catalogues tarifés (généralisation)

### 11.1 Deux couches à ne pas confondre
| Couche | Entités | Rôle | Propriétaire naturel |
|---|---|---|---|
| **Catalogue métier** | `medicament`, `catalogue_examen`, `catalogue_acte` | Décrit l'article/l'acte (nom, code, catégorie, normes, préparation, durée) + **prix par défaut** | Pôle métier (pharmacie, labo/imagerie, bloc) |
| **Catalogue tarifaire** | `tarif` (`TypeTarif`, `prixHT`, `tauxTVA`, `prixTTC`, `serviceConcerne`, dates, `isActive`) | **Source de vérité de la facturation** | Finance / direction |

**Règle de source de vérité :** le prix facturé est **celui de `tarif`**. Le `prix` du
catalogue métier est une valeur par défaut/affichage. Les prix sont **snapshottés** sur la
transaction (`ligne-dispensation.prixUnitaire`, `examens.prix`, ligne de facture) : modifier
un catalogue ne réécrit **jamais** l'historique.

### 11.2 Domaines de catalogue (`CatalogueDomain`)

| Domaine | Entité métier | Clé `TypeTarif` (facturation) |
|---|---|---|
| `PHARMACY` | `medicament` | `MEDICAMENT`, `CONSOMMABLE` |
| `LAB` | `catalogue_examen` (type BIOLOGIE/MICROBIOLOGIE) | `EXAMEN_LABO` |
| `IMAGING` | `catalogue_examen` (type IMAGERIE) | `EXAMEN_IMAGERIE` |
| `SURGERY` | `catalogue_acte` | `ACTE_CHIRURGICAL`, `BLOC_OPERATOIRE` |
| `CONSULTATION` | — (départements) | `CONSULTATION_*` |
| `HOSPITALIZATION` | — (types de chambre) | `HOSPITALIZATION*`, `CHAMBRE_*`, `SUITE_*` |
| `NURSING` | — | `SOINS_INFIRMIERS`, `ACTE_INFIRMIER` |
| `ADMIN_FEES` | — | `FRAIS_*`, `LOCATION_SALLE`, `AUTRE` |

### 11.3 Capacités généralisées (suffixées par domaine)

```
CATALOG_WRITE_<DOMAIN>     → créer/éditer le contenu métier (jamais les champs de coût)
PRICE_WRITE_<DOMAIN>       → fixer le prix de vente / tarif (prixHT/TVA)
PRICE_COST_WRITE_<DOMAIN>  → fixer coût/prix d'achat/fournisseur (PHARMACY surtout)
PRICE_APPROVE_<DOMAIN>     → approuver au-delà d'un seuil (direction/finance)
MARGIN_VIEW_<DOMAIN>       → jamais accordée à l'opérationnel
FINANCE_VIEW_<DOMAIN>      → réservée aux rôles finance
```

### 11.4 Règle catalogue GLOBAL vs STRUCTURE (ABAC critique)
- `userId IS NULL` = **catalogue global partagé** → modification **SUPER_ADMIN uniquement**.
- `userId = <structure>` = catalogue local → modifiable par le gestionnaire de pôle de
  **cette** structure.
- Un `ADMIN_LABO_IMAGERIE` ne peut donc **jamais** altérer un acte/examen global (impact
  multi-hôpitaux) : il duplique en local et modifie son tarif.

### 11.5 Matrice cible par domaine

| Domaine | Contenu métier | Tarif / prix de vente | Coût/marge | Exclus |
|---|---|---|---|---|
| Pharmacie | ADMIN_PHARMACIE ; PHARMACIEN via `CATALOG_WRITE_PHARMACY` (petite structure) | ADMIN_PHARMACIE / COMPTABLE ; PHARMACIEN via `PRICE_WRITE_PHARMACY` | `PRICE_COST_WRITE_PHARMACY` (si réceptionne les lots) ; jamais marge | PHARMACIEN sans cap : aucun prix |
| Labo | ADMIN_LABO_IMAGERIE ; LABORANTIN via `CATALOG_WRITE_LAB` (normes, délais) | ADMIN_LABO_IMAGERIE / COMPTABLE | — | LABORANTIN/TECH_LABO : jamais prix |
| Imagerie | ADMIN_LABO_IMAGERIE ; TECH_IMAGERIE via `CATALOG_WRITE_IMAGING` (protocoles) | ADMIN_LABO_IMAGERIE / COMPTABLE | — | TECH_IMAGERIE : jamais prix |
| Actes chirurgicaux | Chef de service / responsable bloc via `CATALOG_WRITE_SURGERY` (+ nouveau rôle `ADMIN_ACTES_CHIRURGICAUX` option) | Direction/COMPTABLE ou `PRICE_WRITE_SURGERY` borné | — | Médecins simples : lecture seule |
| Consultation | Chefs de service (contenu département) | ADMIN_HOPITAL / COMPTABLE | — | Cliniques : pas de tarif |
| Hospitalisation | — | ADMIN_HOPITAL / COMPTABLE | — | — |
| Soins / frais admin | — | ADMIN_HOPITAL / COMPTABLE | — | — |

### 11.6 Éventualités (toutes tailles)

| Situation | Contenu | Prix vente | Coût | Approbation |
|---|---|---|---|---|
| Grande structure (gestionnaire de pôle dédié) | Gestionnaire | Gestionnaire | Gestionnaire (finance) | Finance |
| Moyenne (pas de gestionnaire) | Expert du pôle via cap | Expert via cap | Masqué (entrées saisies ailleurs) | Direction au-delà seuil |
| Petite (aucun tiers) | Expert via cap | Expert via cap | si réceptionne | Auto-approuvé tracé + revue mensuelle |
| Structure multi-sites | Local uniquement | Local uniquement | Local | Central pour le global |

### 11.7 Traçabilité étendue
Chaque écriture de prix (métier **ou** tarif) → `price_change_log` avec `domain`,
`item_type`, `item_id`, `old_value/new_value`, `changed_by_identity_id`, **capacité utilisée**,
`reason`, `approved_by` (si tiers), `effective_from`. Chaque modification d'un **catalogue
global** → audit renforcé (`resourceType=TARIF`, `metadata.scope=GLOBAL`).

### 11.8 Garde centralisée
Un `CatalogueAdminGuard` unique lit `@CatalogueDomain('LAB')` + la capacité requise, et
résout `GLOBAL vs STRUCTURE` via `userId`. Objectif : **aucun contrôle de prix dispersé**
dans les controllers, même logique pour tous les catalogues.

---

## 12. Rôle Informatique (IT) & révocation des rôles (RBAC v2)

### 12.1 Hiérarchie d'autorité (mise à jour)
```
SUPER_ADMIN        12   ← seul rôle sans supérieur
MEDECIN_DIRECTEUR  11   ← chef de l'administrateur
ADMIN_HOPITAL      10
ADMIN_* (pôles)     8
…
INFORMATICIEN       4
```
Le **Médecin Directeur** est au-dessus de l'**Administrateur** ; seul le SUPER_ADMIN
le dépasse.

### 12.2 Rôle `INFORMATICIEN` (niveau 4)
Autorité **technique** uniquement, jamais clinique/financière :
- Observabilité (`OBSERVABILITY_ROLES`) : health, métriques, erreurs, slow queries,
  événements de sécurité.
- Audit **technique rédigé** (`AUDIT_READ_TECHNICAL`) : événement sans PHI ni montants ;
  types sensibles (PATIENT, FACTURE, TARIF…) masqués.
- Capacités : `SESSION_MANAGE`, `ACCOUNT_UNLOCK`, `MFA_RESET`, `STAFF_PROVISION`,
  `INTEGRATION_MANAGE`, `FEATURE_FLAG_MANAGE`, `SYSTEM_CONFIG`.
- **Provisioning borné (allowlist `IT_PROVISION_ALLOWED_ROLES`)** : SECRETAIRE,
  RECEPTIONNISTE, CAISSIER, TECHNICIEN_LABO, TECHNICIEN_IMAGERIE, AIDE_SOIGNANT,
  stagiaires. Interdit : `ADMIN_*`, `MEDECIN_*`, `PHARMACIEN`, `LABORANTIN`, `COMPTABLE`,
  `SUPER_ADMIN`.
- **Exclu** de : `CLINICAL_READ_ROLES`, `PRICE_VIEW_ROLES`, `GLOBAL_FINANCE_ROLES`,
  approbation break-glass.

### 12.3 Révocation (hiérarchie stricte)
`canRevokeRole(actorRoles, targetRole)` :
- `SUPER_ADMIN` ne peut jamais être révoqué.
- Révocation uniquement de rôles **strictement inférieurs** au niveau de l'acteur.
- Un `ADMIN_HOPITAL` (10) **ne peut pas** révoquer un `MEDECIN_DIRECTEUR` (11).
- Un `MEDECIN_DIRECTEUR` (11) peut révoquer un `ADMIN_HOPITAL` (10) et en dessous.
- Contrôles service : **auto-révocation interdite** ; impossible de révoquer le **dernier**
  `MEDECIN_DIRECTEUR` / `ADMIN_HOPITAL` d'une structure (sauf SUPER_ADMIN).
- Appliqué dans `StaffService.assignRoleToMembership` et `revokeRoleFromMembership`.

### 12.4 Préavis de changement de rôle (3-4 jours)
`RoleChangeWorkflowService` + table `role_change_request` :
- Promotion : **4 jours** ; révocation/rétrogradation : **3 jours** ;
  onboarding ou sécurité : **immédiat** (tracé `FORCED`).
- La demande reste `PENDING` (rôle courant actif) ; annulable ; appliquée par le cron
  horaire `applyDueChanges` de façon atomique.
- États : `PENDING / APPROVED / CANCELLED / EFFECTIVE / FORCED / REJECTED`.
- Toute étape auditée (`role_change_request` + `audit_logs`).
