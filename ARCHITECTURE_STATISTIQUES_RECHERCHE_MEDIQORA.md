# Architecture — Statistiques, Recherche & Analyse des données médicales

**Projet** : MediQora
**Périmètre** : Backend `Mediqora-backend` (NestJS 11 + TypeORM 0.3 + PostgreSQL) et Frontend `Mediqora-frontend` (React 19 + Vite 7)
**Branche analysée** : `main`
**Statut** : Conception validée comme base de travail — plan d'implémentation à valider avant toute écriture de code
**Nature du document** : Rapport d'architecture (Partie I) + Plan d'implémentation technique (Partie II)

> **Aucun fichier de code n'a été créé ni modifié pour produire ce document.**
> **Note** : `src/tenant-db/**` n'existe pas sur la branche `main` courante. L'isolation tenant réelle repose sur la colonne `userId` (voir I.1).

---

## Sommaire

- **PARTIE I — RAPPORT D'ARCHITECTURE**
  - I.1 Synthèse de l'audit
  - I.2 Cartographie des données exploitables
  - I.3 Questions scientifiques : faisabilité réelle
  - I.4 Système de filtres
  - I.5 Système de statistiques (5 niveaux)
  - I.6 Tableaux de bord
  - I.7 Module Recherche & Analyse
  - I.8 Anonymisation & confidentialité
  - I.9 Architecture technique (MVP, intermédiaire, grande échelle)
  - I.10 Performance
  - I.11 IA et statistiques
- **PARTIE II — PLAN D'IMPLÉMENTATION**
  - Phase 1 — Audit d'implémentation
  - Phase 2 — `diagnosis_dictionary`
  - Phase 3 — `clinical_diagnosis`
  - Phase 4 — Migration des anciens diagnostics (backfill)
  - Phase 5 — Nouveau flux consultation
  - Phase 6 — Hospitalisation et suivi
  - Phase 7 — Plaintes et symptômes
  - Phase 8 — Examens
  - Phase 9 — Médicaments
  - Phase 10 — Couche analytique (vues)
  - Phase 11 — `AnalyticsQuerySpec`
  - Phase 12 — Statistiques (endpoints)
  - Phase 13 — Recherche scientifique
  - Phase 14 — Sécurité
  - Phase 15 — Frontend
  - Phase 16 — Performance
  - Phase 17 — Plan d'implémentation
  - Livrable A — Architecture finale
  - Livrable B — Liste exacte des migrations
  - Livrable C — Liste exacte des nouveaux modules
  - Livrable D — Liste exacte des nouveaux endpoints
  - Livrable E — Liste exacte des nouvelles permissions
  - Livrable F — Liste exacte des tests
  - Livrable G — Ordre recommandé d'implémentation
  - Périmètre : implémentable / nécessite modèle / hors périmètre
  - Décisions requises avant l'étape 1

---

# PARTIE I — RAPPORT D'ARCHITECTURE

## I.1 Synthèse de l'audit

Les 12 constats qui déterminent toute l'architecture :

| # | Constat | Preuve / conséquence |
|---|---|---|
| 1 | **Stack** : NestJS 11 + TypeORM 0.3 + PostgreSQL + Redis (cache optionnel) + Bull (queues) + OpenAI + Prometheus ; Front React 19 + Vite 7 (ECharts + Plotly déjà présents) | `package.json` backend et frontend |
| 2 | **Tenant = ligne `user`** (la structure de santé). Isolation par colonne **`userId` (int)** sur les entités PHI, pas `hospitalId` | `LegacyCompatibilityService.getUserIdFromStructureId()` |
| 3 | **RLS existe mais n'est pas actif** : script manuel + migration en `src/migrations/archive/` (glob non récursif, donc non chargée) | `app.module.ts:353`, `apply-rls-manual.sql` |
| 4 | **Aucune entité `Diagnostic`** dans tout le dépôt. Le diagnostic est **toujours du texte libre**, réparti sur 8 emplacements | `consultation.hypotheseDiagnostique`, `dossier_medical.diagnosticsConfirmes[]`, `examens.diagnosticsConfirmes[]`, `soap.appreciation.diagnostics[]`, `acte_chirurgical.diagnosticPre/PostOp`, `interpretationIA.diagnosticsSuggeres[]` |
| 5 | **Pas de codification** CIM-10 / SNOMED / LOINC / ATC. Début de normalisation maison dans `clinical-context` avec **5 alias codés en dur** | `clinical-terminology.service.ts:5-36` |
| 6 | **Aucun lien médicament vers diagnostic, ni examen vers diagnostic** | Seul pont indirect : `dispensation/ordonnance/examen` vers rencontre, puis `hypotheseDiagnostique` |
| 7 | **Durée d'hospitalisation non persistée** — recalculée à la volée | `hospitalization.service.ts:1546-1557` |
| 8 | **Diagnostic secondaire inexistant en consultation** | Seulement `soap.appreciation.diagnostics[]` typé PRINCIPAL/ASSOCIE/COMPLICATION |
| 9 | **Constantes vitales non requêtables** | JSONB (`patient.vitalsHistory`, `consultation.signesVitaux`), `varchar` (`nurse_observations.valeur`), `varchar(20)` (`bloodPressure`) |
| 10 | **Pas de géographie patient** (`address` = texte libre) | Géo-épidémiologie impossible aujourd'hui |
| 11 | **Stats existantes limitées** : compteurs, séries temporelles et 2 distributions, cache 300 s par `userId`, **aucun filtre croisé, aucune vue matérialisée, aucun rollup**, erreurs avalées en `0`, chiffre d'affaires mort | `src/dashboard/`, `dashboard.service.ts:189-221` |
| 12 | **Briques de sécurité matures réutilisables** : `AccessDecisionService` (ABAC, `DataClassification.STATISTICS = INTERNAL`), `AuditService.logAsync()` + `AuditInterceptor`, `DepartmentScopeGuard`, groupes `STATS_*`, `DlpService` (**présent mais non branché**), `TenantContextService` | `src/security/`, `src/audit/`, `src/common/tenant/` |

### Conséquence architecturale directe

> On ne peut pas produire de vraies statistiques épidémiologiques sur le diagnostic en l'état.
> La première brique n'est pas un dashboard, c'est une **couche de normalisation diagnostique**.
> Le reste (activité, démographie, examens, pharmacie, hospitalisation) est faisable immédiatement.

---

## I.2 Cartographie des données exploitables

| Source | Donnée | Relation | Statistiques possibles | Données manquantes ou limites |
|---|---|---|---|---|
| `patient` | `dateOfBirth` | vers Consultation, Hospitalization, Examen, Acte | Tranche d'âge, pyramide des âges, âge moyen | Âge calculé à la volée ; pas de `dateOfDeath` |
| `patient` | `gender` (male/female/other) | idem | Répartition par sexe, sexe croisé diagnostic | Enum pauvre (pas d'inconnu persisté) |
| `patient` | `address` | — | Aucune géo-épidémiologie | Texte libre, pas de commune ni région |
| `patient` | `antecedentsMedicaux`, `antecedentsChirurgicaux`, `antecedentsFamiliaux`, `allergies` | projection `patient_clinical_fact` | Antécédent croisé diagnostic | Texte libre, triple stockage désynchronisé |
| `patient` | `userId` | vers `user` (tenant) | Isolation | — |
| `consultation` | `createdAt` (fait office de date réelle), `departmentId`, `medecinMembershipId`, `userId` | vers Patient, Examen, Ordonnance, Hospitalization | Volume par période, service, praticien ; parcours | Pas de `dateConsultation` dédiée |
| `consultation` | `motifEtPlaintes`, `histoireMaladie`, `etatGeneral` | — | Motifs fréquents après normalisation ; plainte croisée diagnostic | Texte libre ; `catalogue_plainte` non relié |
| `consultation` | `signesVitaux` (JSON structuré : TA, FC, FR, température, SpO2, glycémie, poids, taille, IMC, douleur) | — | Constantes anormales, IMC, obésité, HTA | Non requêtable en SQL sans extraction ; IMC non calculé |
| `consultation` | `scoresCliniques` (27 scores : CURB65, CHA2DS2, SOFA, Glasgow, ASA, etc.) | — | Scores de gravité croisés pathologie | JSON hétérogène |
| `consultation` | `hypotheseDiagnostique` | vers Examen, Ordonnance, Hospitalization | Diagnostic le plus fréquent, évolution temporelle | **Texte libre, non codé, pas de secondaire** |
| `consultation` | `niveauUrgence`, `outcome`, `status`, `tempsConsultation` | — | Taux d'aggravation, mortalité, durée de consultation | `status` varchar libre |
| `hospitalization` | `admissionReason`, `admissionDate`, `dischargeDate`, `departmentId`, `status`, `dischargeType` | vers originConsultation | Motifs d'admission, DMS, occupation, mortalité intra-hospitalière | Durée non persistée ; motif en texte libre |
| `hospitalization_followup` | `soap.appreciation.diagnostics[]` (PRINCIPAL, ASSOCIE, COMPLICATION), `evolution`, `programme.actions[]` | vers Hospitalization | Diagnostics secondaires, complications, charge de suivi | JSON libre |
| `hospitalization_followup` | `soap.objectif.signesVitaux` et colonnes legacy | — | Constantes en cours de séjour | Doublons legacy ; tension artérielle en varchar |
| `nurse_observations` | `parametre` (21 valeurs), `valeur`, `severity`, `isAbnormal` | vers Patient | Constantes normalisées, dérives, alertes | Valeur en `varchar` ; pas de colonne tenant |
| `nurse_medication_administration` | `medicationName`, `doseDonnee`, `statut`, `heureAdministration` | vers Ordonnance, Patient | Observance, refus, retards d'administration | Médicament et dose en texte |
| `examens` | `type` (6), `nature` (138 valeurs), `status`, `priorite` | vers Consultation, Hospitalization, FollowUp, Patient | Examens les plus prescrits, délais prescription vers réalisation | `nature` en `text` sans LOINC ; pas de `departmentId` |
| `examens` | `resultatsStructures.parametresResultats[]` (nom, valeur, unité, valeurNormale, statutBiologique) | — | Valeurs biologiques, taux d'anomalie par examen | JSON ; `valeur` coercée en string ; enums incohérents |
| `examens` | `diagnosticsConfirmes[]`, `interpretationIA` | — | Examen croisé diagnostic (faible fiabilité) | Texte libre |
| `ordonnance` | `medicaments[]` JSON (nom, dci, forme, dosage, frequence, quantite, indication) | vers Consultation, Hospitalization, Patient | Médicaments les plus prescrits, DCI, association diagnostic vers traitement | JSON ; table `ligne_ordonnance` **jamais alimentée** ; `posologie` lu mais inexistant |
| `pharmacie` | `Medicament` (`dci`, `nom`, `forme`, `categorie` ATC, `prixVente`) | vers LigneDispensation | Top médicaments, DCI, classes ; consommation | `categorie` = enum applicatif, pas un code ATC |
| `dispensation`, `ligne_dispensation` | `quantitePrescrite`, `quantiteDispensee`, `prixUnitaire`, `prixTotal`, `dateDispensation` | vers Ordonnance, Patient, Consultation, Hospitalization | Médicaments délivrés, coût, taux de dispensation | Pas de diagnostic lié |
| `acte_chirurgical` | `categorie`, `nomActe`, `dateOperation`, `diagnosticPreOp`, `diagnosticPostOp`, `scoreAsa`, données obstétricales et néonatales | vers Patient, Consultation | Activité chirurgicale, césariennes, APGAR, poids de naissance | **Aucun index** ; diagnostics libres |
| `waiting_queue` | `reasonForVisit`, `registrationDate`, `startTime`, `endTime`, `priority` | vers Patient, Department | Temps d'attente, motifs de passage, débits | Motif libre |
| `appointment` | `appointmentDate`, `type`, `status`, `reason`, `departmentId` | vers Patient, Staff | Taux de no-show, RDV par type et service | — |
| `dossier_medical` | `diagnosticsConfirmes[]`, `examensSignificatifs[]`, `resume` | vers Patient | Synthèse longitudinale | Texte |
| `facturation` | `Facture`, `LigneFacture` (type, consultationId, examenId, acteChirurgicalId, dispensationId, montants) | vers Patient | Activité facturée, recettes par activité | **Aucun diagnostic** ; pas de pont clinico-économique en l'état |
| `department` | `name`, `code`, `type`, `capacity` | — | Analyse par service, taux d'occupation | **Table globale non multi-tenant** ; capacité câblée en dur dans les stats |
| `staff_membership`, `membership_role` | `departmentId`, `scope` (GLOBAL, DEPARTMENT) | vers Identity | Activité par praticien, **scoping départemental** | — |
| `patient_clinical_fact` | `category`, `label`, `normalizedKey`, `criticality`, `onsetDate` | vers Patient, tenant | Antécédent croisé diagnostic, comorbidités | Normalisation maison (5 alias) |
| `audit_logs` | action, ressource, chaîne de hachage | — | Traçabilité des accès et exports | — |

### Relations structurantes réutilisables

```
Patient ──< Consultation ──< Examen
   |            |
   |            ├──< Ordonnance ──< Dispensation ──< LigneDispensation >── Medicament
   |            └──< ActeChirurgical
   └──< Hospitalization ──< HospitalizationFollowUp ──< Examen / Ordonnance
                          └── department / responsibleDoctor / dischargeType

Diagnostic = texte libre dans consultation, dossier_medical, examens, soap, acte (AUCUNE FK)
```

---

## I.3 Questions scientifiques : faisabilité réelle

**Légende** : FAISABLE (aujourd'hui) · APRES NORMALISATION (couche analytique) · NON FAISABLE (sans nouvelles données)

### A. Statistiques hospitalières

| Question | Statut |
|---|---|
| Nombre de consultations, hospitalisations, examens, ordonnances par période | FAISABLE (déjà partiellement) |
| Activité par service, par praticien | FAISABLE |
| DMS (durée moyenne de séjour) par service | FAISABLE (dérivable `dischargeDate - admissionDate`) |
| Taux d'occupation | APRES NORMALISATION (capacité `department.capacity` existe mais non branchée ; besoin lits/jour) |
| Mortalité intra-hospitalière (`dischargeType = DECEASED`) | FAISABLE |
| Taux de transfert, sorties contre avis | FAISABLE |
| Temps d'attente moyen (file d'attente, RDV) | FAISABLE |
| No-show | FAISABLE |

### B. Épidémiologie

| Question | Statut |
|---|---|
| Fréquence des maladies, top diagnostics | APRES NORMALISATION (agrégation par code CIM-10 indispensable) |
| Répartition par âge et sexe | FAISABLE (démographie) croisé APRES NORMALISATION (diagnostic) |
| Évolution temporelle d'une maladie | APRES NORMALISATION |
| Détection d'augmentation inhabituelle (épidémie) | APRES NORMALISATION (série temporelle possible ; historique normalisé de 12 mois minimum) |
| Comparaison entre périodes | APRES NORMALISATION |
| Distribution géographique | NON FAISABLE (pas de commune ni région patient) |
| Incidence, prévalence, taux pour 100 000 | NON FAISABLE (pas de population de référence, pas de dénominateur fiable) |

### C. Recherche clinique

| Question | Statut |
|---|---|
| Diagnostic croisé âge, sexe, service | APRES NORMALISATION |
| Antécédent croisé diagnostic | APRES NORMALISATION (`patient_clinical_fact` normalisé ; `normalizedKey` encore faible) |
| Plainte ou symptôme croisé diagnostic | APRES NORMALISATION (extraction libre, fiabilité moyenne) |
| Diagnostic croisé examens prescrits | APRES NORMALISATION (via rencontre, pivot diagnostic normalisé) |
| Diagnostic croisé traitements prescrits | APRES NORMALISATION |
| DMS selon pathologie | APRES NORMALISATION |
| Pathologies les plus hospitalisantes ou prolongées | APRES NORMALISATION |
| Facteurs associés (tabac, obésité via IMC) | APRES NORMALISATION (IMC dérivable des constantes) |
| Test statistique (chi2, odds ratio, régression) | NON FAISABLE à moyen terme — nécessite biostatisticien et données normalisées ; **ne pas promettre** |

### D. Pharmacologie

| Question | Statut |
|---|---|
| Top médicaments, DCI, classes prescrits et délivrés | FAISABLE |
| Consommation par service (via rencontre) | FAISABLE |
| Évolution de la consommation | FAISABLE |
| Médicaments associés à un diagnostic | APRES NORMALISATION (indirect : prescription vers rencontre vers diagnostic normalisé) |
| Observance (prescrit contre administré) | FAISABLE (`nurse_medication_administration`) |

### E. Examens

| Question | Statut |
|---|---|
| Examens les plus prescrits | FAISABLE (`nature` déjà structurée) |
| Examens par diagnostic | APRES NORMALISATION |
| Délais prescription, réalisation, résultats | FAISABLE |
| Taux d'anomalie (`statutBiologique` different de NORMAL) par examen | FAISABLE (JSON) |
| Résultats croisés diagnostics | APRES NORMALISATION / NON FAISABLE (valeurs non normalisées LOINC) |

### F. Parcours patient

| Étape du parcours | Statut |
|---|---|
| Consultation, diagnostic, examen, traitement, hospitalisation, suivi, sortie | FAISABLE pour les **flux** (chaînés par FK) ; APRES NORMALISATION pour les **contenus** |
| Longueur de séjour, réadmissions, délai consultation vers hospitalisation, épisodes par patient | FAISABLE |
| Chronologie consolidée d'un épisode de soins | APRES NORMALISATION |

### G. Qualité des soins

| Indicateur | Statut |
|---|---|
| Complétion et validation des consultations et ordonnances | FAISABLE |
| Délai de validation des examens | FAISABLE |
| Incidents, erreurs médicamenteuses (nurse reporting) | FAISABLE (existant partiel) |
| Conformité protocolaire (écart au `protocolSnapshot`) | APRES NORMALISATION |
| Mortalité, transferts, sorties contre avis | FAISABLE |
| Temps d'attente, abandons (`waiting_queue.NO_SHOW`) | FAISABLE |
| Traçabilité des accès (break-glass anormal) | FAISABLE |

---

## I.4 Système de filtres

### I.4.1 Principe : un `AnalyticsQuerySpec` composable, jamais des filtres ad hoc

Un seul objet de filtre, sérialisable, hashable (pour le cache) et auditable :

```
AnalyticsQuerySpec
- Period        : startDate, endDate, granularity (day, week, month, quarter, year)
- TenantScope   : tenantId (obligatoire, injecté serveur, JAMAIS client) + departmentIds[] (scope ABAC)
- Patient       : ageMin, ageMax, ageBands[], gender[], bloodType[]
- Encounter     : types (CONSULTATION, HOSPITALIZATION, FOLLOWUP, WAITING_QUEUE), outcomes[], urgence[]
- Hospital      : departmentId, losMin, losMax, dischargeType[], admissionReasonKeys[]
- Clinical      : diagnosisCodes[] ou diagnosisKeys[], diagnosisRole (PRINCIPAL, ASSOCIE, COMPLICATION),
                  antecedentsKeys[], allergiesKeys[], symptomsKeys[]
- Practitioner  : membershipIds[], roles[]
- Exam          : types[], natures[], status[], onlyAbnormal
- Medication    : medicamentIds[], dci[], atcCategories[], route
- Text          : q (recherche plein-texte limitée aux libellés normalisés)
- Paging        : limit, offset, sort
```

### I.4.2 Filtres réellement possibles aujourd'hui

| Filtre | Disponibilité |
|---|---|
| Période et granularité | FAISABLE |
| Âge et tranche d'âge | FAISABLE (calculé sur `dateOfBirth`) |
| Sexe | FAISABLE |
| Département | FAISABLE (sauf `examens` sans `departmentId`, dérivé de la rencontre) |
| Médecin / praticien | FAISABLE |
| Type de rencontre | FAISABLE |
| Diagnostic | APRES NORMALISATION (texte vers clé normalisée d'abord) |
| Plainte et motif | APRES NORMALISATION |
| Médicament et DCI | FAISABLE |
| Examen (type et nature) | FAISABLE |
| Hospitalisation (statut, sortie) | FAISABLE |
| Durée d'hospitalisation | FAISABLE (dérivée) |
| Antécédents | APRES NORMALISATION (`patient_clinical_fact`) |
| Issue et mortalité | FAISABLE |
| Géographie | NON FAISABLE |
| Statut vital, groupe sanguin | FAISABLE / APRES NORMALISATION |

### I.4.3 Combinaison de filtres

Le croisement est possible **à condition de passer par une table de faits unique par rencontre**. Toute analyse doit se ramener à :

```
(tenantId, patientId, encounterType, encounterId, occurredAt, departmentId, practitionerId)
```

Les filtres portant sur des dimensions différentes (médicament, diagnostic, examen) sont exprimés comme **semi-jointures** (`EXISTS`) sur les faits, et non comme jointures multiples — sinon on multiplie les lignes et on fausse les comptages.

> **Exemple** — Femmes 20-40 ans, Gynécologie, janvier à juin, diagnostic X, examens demandés
> La cohorte est l'ensemble des patientes satisfaisant les prédicats démographiques ET ayant au moins une rencontre satisfaisant les prédicats cliniques. Les agrégations sont ensuite produites séparément (une requête par question) sur cette cohorte.
> Le spec doit donc distinguer **filtres de population** et **filtres d'événement**, et le moteur doit générer une **CTE `cohort_patients`** réutilisée.

---

## I.5 Système de statistiques (5 niveaux)

**Niveau 1 — Indicateurs simples**
Totaux patients, rencontres, hospitalisations, examens, ordonnances, dispensations, actes ; nouveaux contre récurrents ; validés contre non validés.

**Niveau 2 — Répartition**
Par âge, sexe, département, diagnostic normalisé, type d'examen, DCI, statut de sortie, période. Chaque répartition produit une dimension et un comptage, avec pourcentage et base.

**Niveau 3 — Croisements**
Diagnostic croisé âge, sexe, département, examen, médicament, DMS ; plainte croisée diagnostic ; antécédent croisé diagnostic ; service croisé pathologie. Table de contingence et effectifs marginaux. **Seuil de suppression sur petits effectifs.**

**Niveau 4 — Évolution temporelle**
Séries par jour, semaine, mois, trimestre ; comparaison période N contre N-1 ; moyenne mobile ; variation.

**Niveau 5 — Analyse scientifique** (uniquement lorsque les données sont suffisantes, et présentée comme telle)

| Analyse | Condition préalable | Qui |
|---|---|---|
| Statistiques descriptives (moyenne, médiane, écart-type, IQR, distribution) | Toujours | Outil |
| Séries temporelles et détection d'anomalie (z-score, EWMA, saisonnalité) | Recul de 12 mois minimum | Outil |
| Table de contingence, chi2, odds ratio | Effectifs suffisants (règle : effectifs attendus supérieurs à 5) | Outil, sous avertissement |
| Courbes de survie (Kaplan-Meier), régression logistique, modèles ajustés | Populations normalisées, données complètes, validation méthodologique | **Biostatisticien** |
| Analyse prédictive | Historique normalisé et volumineux | Hors périmètre actuel |

> **Règle de conception** : distinguer dans l'interface `Descriptif`, `Exploratoire`, `Inférentiel (nécessite validation)`. Ne jamais afficher une valeur p sans avertissement méthodologique.

---

## I.6 Tableaux de bord

Tous alimentés par le **même moteur** `AnalyticsQueryService` et le même `AnalyticsQuerySpec`, avec des permissions distinctes.

### I.6.1 Dashboard direction hospitalière

- **Utilisateurs** : `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `SUPER_ADMIN`.
- **Données** : agrégées, jamais de PHI nominatif.
- **Indicateurs** : volume de consultations et hospitalisations, DMS, taux d'occupation, mortalité, transferts, taux de no-show, délais d'attente, activité par service et par praticien, recettes par activité.
- **Graphiques** : KPI, barres par service, lignes d'évolution, jauges d'occupation, heatmap service croisé mois.
- **Filtres** : période, service, type de rencontre.
- **Exports** : PDF (rapport de direction), XLSX agrégé.

### I.6.2 Dashboard médical

- **Utilisateurs** : `MEDECIN_CHEF_SERVICE` (scopé département), `MEDECIN_SUPERVISEUR`, direction médicale.
- **Indicateurs** : top diagnostics, cas par pathologie, gravité, examens par diagnostic, traitements par diagnostic, issues.
- **Graphiques** : barres top 10, donut de répartition, heatmap diagnostic croisé service.
- **Filtres** : période, département, âge, sexe, diagnostic, issue.
- **Exports** : CSV agrégé uniquement.

### I.6.3 Dashboard épidémiologique

- **Utilisateurs** : direction médicale, `INFORMATICIEN` en lecture, épidémiologistes autorisés.
- **Indicateurs** : évolution mensuelle et annuelle par pathologie, comparaison de périodes, alertes de hausse, répartition par âge et sexe.
- **Graphiques** : séries multi-pathologies, pyramide des âges, heatmap temps croisé pathologie.
- **Filtres** : pathologie (code), âge, sexe, période, service.
- **Exports** : CSV anonymisé (données agrégées).

### I.6.4 Dashboard pharmacie

- **Utilisateurs** : `PHARMACIEN`, `ADMIN_PHARMACIE`, direction.
- **Indicateurs** : top médicaments, DCI, classes ; consommation par service ; coût ; ruptures ; péremptions ; taux de dispensation ; substitution ; observance.
- **Graphiques** : barres, évolution, treemap des classes ATC, donut prescrit contre délivré.
- **Filtres** : période, service, DCI, forme, origine (interne ou externe).
- **Exports** : XLSX.

### I.6.5 Dashboard laboratoire

- **Utilisateurs** : `LABORANTIN`, `TECHNICIEN_LABO`, `TECHNICIEN_IMAGERIE`, `ADMIN_LABO_IMAGERIE`.
- **Indicateurs** : volume par examen, délais, taux de validation, taux d'anomalie, top examens par service, charge par technicien.
- **Graphiques** : barres, lignes de délai, heatmap examen croisé service.
- **Filtres** : période, type, nature, statut, priorité, onlyAbnormal.
- **Exports** : CSV agrégé.

### I.6.6 Dashboard recherche

- **Utilisateurs** : profils habilités explicitement (`RESEARCH_*`) ; jamais accessible par défaut.
- **Contenu** : constructeur de cohorte (voir I.7), tables descriptives, graphiques, exports pseudonymisés.
- **Exports** : CSV et XLSX de lignes pseudonymisées, tracés et limités (DLP).

> **Règle commune** : chaque dashboard correspond à un endpoint dédié et à une permission dédiée. Pas de « méga-dashboard ».

---

## I.7 Module Recherche & Analyse

### I.7.1 Concept

Un chercheur autorisé construit une étude **déclarée, versionnée, reproductible et traçable**, plutôt que d'exporter librement.

### I.7.2 Objets

```
ResearchStudy
- id, tenantId, title, objective, protocolReference
- createdByMembershipId, reviewers[], status (DRAFT, SUBMITTED, APPROVED, ACTIVE, CLOSED, REVOKED)
- approvalDate, approvalAuthority, expiresAt
- spec: AnalyticsQuerySpec (population, période, critères d'inclusion et d'exclusion)
- variables[] : démographie, diagnostics, symptômes, antécédents, examens, traitements, issues, DMS
- deidentification: PSEUDONYMIZED ou AGGREGATED_ONLY
- createdAt, updatedAt

ResearchStudyRun     (exécution datée et reproductible : spec figée + hash + comptages)
ResearchStudyExport  (fichier, hash, demandeur, justification, date de téléchargement)
ResearchAccessLog    (qui, quand, quelles variables, quel volume)
```

### I.7.3 Capacités

- Définir population, période, critères d'inclusion et d'exclusion, variables.
- Produire le **nombre de sujets**, des tableaux de contingence, des statistiques descriptives (n, %, moyenne, médiane, écart-type, IQR) et des graphiques.
- Cheminement de type CONSORT : patients dépistés, inclus, exclus (avec motif).
- Exporter en CSV et XLSX **pseudonymisé** (identifiant opaque par tenant, dates alignées, aucun nom, téléphone, adresse ou email).
- Rapport PDF automatique (réutiliser `print`, Puppeteer et Handlebars existants).
- **Explicitement hors périmètre** tant que les données ne sont pas normalisées et qu'un biostatisticien ne valide pas : valeurs p, odds ratios, régressions, survie.

### I.7.4 Garde-fous

- Aucune donnée nominative exportable ; k-anonymat (voir I.8).
- Étude approuvée et non expirée obligatoire.
- Chaque exécution et chaque export journalisés (`AuditAction.EXPORT`, classification `RESEARCH`).
- Quotas de volume et de fréquence via DLP (`checkAndTrackExport`).
- Le comité d'éthique ou le directeur est un validateur, pas un simple rôle technique.

---

## I.8 Anonymisation & confidentialité

### I.8.1 Séparation en trois plans

| Plan | Contenu | Accès |
|---|---|---|
| OLTP (opérationnel) | Dossier médical réel (tables actuelles) | Guards cliniques existants (CareTeam, break-glass) |
| Analytique | Vues agrégées et tables de faits sans identité directe | Rôles ANALYTICS, jamais de nom, téléphone ou adresse |
| Recherche | Lignes pseudonymisées ou agrégées, extraites à la demande | Rôles RESEARCH et étude approuvée |

Aucun composant analytique ne doit lire le plan OLTP directement pour retourner des lignes ; il lit les vues et les faits, sauf pour les agrégats strictement de comptage.

### I.8.2 Pseudonymisation

- `PID = HMAC-SHA256(sel du tenant, patientId)` tronqué — **sel par établissement** stocké hors base analytique (configuration ou KMS). Un même patient reste corrélé dans son hôpital, mais n'est pas ré-identifiable depuis un autre tenant et n'est pas recoupable entre hôpitaux.
- Suppression systématique : `firstName`, `lastName`, `phone`, `email`, `address`, `emergencyContact*`, `nomClient`, `telephoneClient`.
- Dates : conservées en précision réelle en interne, **décalées de N jours par patient** (offset déterministe) pour les exports de recherche ; mois et année conservés lorsque l'analyse n'a pas besoin du jour.
- Âge : conservé (utile cliniquement) ; au-delà de 89 ans, regroupé en `90+` (anti-réidentification).
- Réutiliser `DlpService.anonymizeForTrainee()` comme base, mais **le brancher** (aujourd'hui il n'est injecté nulle part).

### I.8.3 Anti-ré-identification (k-anonymat)

- **Suppression des petits effectifs** : toute cellule (tableau, graphique, export) dont l'effectif est inférieur à `k` (k par défaut 5, configurable) est masquée ou regroupée en `<5` ; les totaux marginaux sont recalculés pour éviter le recoupement.
- Interdiction de croiser plus de 3 à 4 dimensions fines sans validation.
- Interdiction des filtres ultra-spécifiques (par exemple pathologie rare croisée âge, sexe et service) renvoyant des populations identifiables.
- Seuils DLP existants : 20 exports par heure, 1000 lignes par export, 5000 lignes par heure (`dlp.service.ts:69-72`).

### I.8.4 Permissions et contournement

- **Nouveaux groupes de rôles** (`role-groups.ts`) et capacités (`Capability`) :
  - `ANALYTICS_VIEW_AGGREGATE`, `ANALYTICS_VIEW_FINANCIAL`, `ANALYTICS_EXPLORE_DETAIL` (réservé), `ANALYTICS_EXPORT_AGGREGATED`
  - `RESEARCH_CREATE_STUDY`, `RESEARCH_APPROVE_STUDY`, `RESEARCH_VIEW_PSEUDONYMIZED`, `RESEARCH_EXPORT_PSEUDONYMIZED`
- Réutilisation de `AccessDecisionService` avec une classification `DataClassification.RESEARCH` (à ajouter, en plus de `STATISTICS = INTERNAL`).
- **Drill-down vers le dossier individuel** : uniquement via les gardes cliniques existants (`CareTeam`, `BreakGlass`), jamais via le module analytique.
- **Le tenant est toujours injecté côté serveur** (`request.tenantId` ou `LegacyCompatibilityService.getUserIdFromStructureId()`), jamais accepté du client.
- **Un hôpital ne peut jamais analyser un autre hôpital** : filtre `userId` obligatoire dans chaque vue, plus `TenantIsolationInterceptor` et RLS `SET LOCAL app.current_tenant_id`. Le seul cas cross-tenant légitime est le compte `owner-control`, déjà existant et distinct.
- **Journalisation** : toute consultation analytique et tout export via `AuditService.logAsync()`.

---

## I.9 Architecture technique (MVP, intermédiaire, grande échelle)

### I.9.1 Principe directeur

> **Ne pas créer d'entrepôt.** Commencer par une **couche de lecture (read model) dans le même PostgreSQL**, via des vues SQL versionnées par migrations, exposées par un module NestJS unique.

### I.9.2 Architecture MVP (phase 1, sans changement de schéma métier)

```
src/analytics/
- analytics.module.ts
- controllers/
    analytics.controller.ts         (indicateurs, répartitions, croisements, séries)
    analytics-catalog.controller.ts (dimensions : services, praticiens, diagnostics, DCI, examens)
    analytics-export.controller.ts
- dto/analytics-query.dto.ts         (AnalyticsQuerySpec validé)
- services/
    analytics-query.service.ts      (générateur SQL paramétré, semi-jointures, cohortes)
    analytics-cache.service.ts      (clé = tenant + hash(spec) + version)
    analytics-export.service.ts     (CSV et XLSX via export-helper + DLP + k-anonymat)
    analytics-catalog.service.ts
- guards/analytics-scope.guard.ts
```

**Vues SQL à créer (migrations TypeORM, schéma `analytics`)** :
- `v_encounter`, `v_diagnosis`, `v_prescription_line`, `v_exam`, `v_exam_result`, `v_vital_sign`
- Dimensions : `v_patient_dim`, `v_department_dim`, `v_practitioner_dim`, `v_medication_dim`, `v_exam_dim`, `v_time_dim`
- `v_activity_metric` (agrégats journaliers légers, optionnel dès le MVP)

**Normalisation diagnostique (brique indispensable)** :
- `diagnosis_dictionary` (référentiel hybride global et par tenant)
- `DiagnosisNormalizerService` : mapping déterministe (réutilise `ClinicalTerminologyService` et `normalizedKey`), puis suggestion IA pour les libellés inconnus, puis curation humaine.
- `clinical_diagnosis` : table de faits, avec backfill depuis les textes existants et **double écriture** lors de la validation.

### I.9.3 Architecture intermédiaire (phase 2)

- **Tables d'agrégats précalculés** : `analytics_daily_metric` (tenantId, date, metricCode, dimensionHash, value) alimentée par un cron nocturne et une invalidation incrémentale par événement.
- **Vues matérialisées** pour les dimensions lourdes, rafraîchies en `CONCURRENTLY`.
- **Séparation lecture et écriture** : réplica PostgreSQL en lecture, `DataSource` secondaire en lecture seule pour l'analytique.
- **Exports asynchrones** via Bull avec notification.
- **Limitation de débit analytique** : `@nestjs/throttler` et `statement_timeout` dédié.

### I.9.4 Architecture à grande échelle (phase 3)

Uniquement si le volume le justifie :
- Entrepôt colonnaire séparé (PostgreSQL dédié, DuckDB sur Parquet ou ClickHouse) alimenté par ETL incrémental (CQRS : les vues analytiques deviennent l'interface d'extraction).
- Stockage des extractions en Parquet sur l'object storage existant (S3 et R2 déjà intégrés).
- Orchestration ETL, catalogue de données, versionnement des jeux de données de recherche.
- Aucun besoin de « data lake » tant que la phase 2 tient.

> **Point clé** : le module `analytics` et son contrat (`AnalyticsQuerySpec`) ne changent pas entre les phases. Seul le moteur d'exécution évolue.

---

## I.10 Performance

Le risque réel : `COUNT(*)` et `SUM` sur `consultation`, `examens`, `hospitalization`, `ordonnance`, `facture` à chaque affichage, avec jointures sur des JSON.

1. **Index à ajouter** (le manque le plus criant) :
   - `consultation(userId, createdAt)`, `consultation(userId, departmentId, createdAt)` — partiellement existant
   - `hospitalization(userId, admissionDate)`, `(userId, departmentId, admissionDate)`, `(userId, status, dischargeDate)`
   - `examens(userId, datePrescription)`, `(userId, nature, datePrescription)`, `(patientId, datePrescription)`
   - `ordonnance(userId, createdAt)`, `(patientId, createdAt)`
   - `dispensation(userId, dateDispensation)`, `ligne_dispensation(medicamentId)`
   - `patient(userId, dateOfBirth)`, `patient(userId, gender)`
   - `acte_chirurgical` : **aucun index aujourd'hui**, ajouter `(userId, dateOperation)` et `(patientId, dateOperation)`
   - Index GIN sur les JSONB interrogés seulement si l'extraction en vue ne suffit pas — préférer les vues.
2. **Pas d'agrégation à la volée sur les grosses tables** : passer par `analytics_daily_metric` (phase 2) ou les vues matérialisées.
3. **Cache** : clé composée du tenant, du hash du spec et d'une version d'invalidation. TTL court pour le détail, long pour les agrégats.
4. **Invalidation** : par événement métier (`consultation.validated`, `hospitalization.discharged`, `examen.validated`) plutôt que par liste de clés énumérées (fragile aujourd'hui).
5. **Pagination obligatoire** sur toute liste ; jamais de retour de jeu complet.
6. **Requêtes lourdes** : `statement_timeout` analytique (par exemple 10 s), pool de connexions distinct, jamais depuis la base primaire en phase 2.
7. **Asynchronie** : exports et rapports PDF via Bull.
8. **Anti-pattern à corriger** : l'agrégation en mémoire JavaScript sur des jeux complets (`owner-control`, `nurse-reporting`) ne doit pas être reproduite.
9. **Ne pas répéter l'erreur actuelle** : `stats.controller.ts` avale les erreurs en `{count: 0}` — un module de décision hospitalière doit remonter une erreur explicite.

**Estimations cibles** (10 000 patients, 100 000 consultations, 50 000 hospitalisations) : agrégat simple sous 300 ms avec index, croisement sous 1,5 s avec cache, export volumineux asynchrone. L'objectif est que l'analytique soit **totalement isolée** des opérations quotidiennes.

---

## I.11 IA et statistiques

> **Principe absolu : l'IA ne calcule jamais un chiffre.** Tous les nombres proviennent de SQL déterministe. L'IA intervient en amont (structuration) et en aval (explication), jamais dans la mesure.

| Usage IA | Rôle | Garde-fou |
|---|---|---|
| Codification diagnostique assistée | Proposer un code CIM-10 et des synonymes pour un libellé libre ; alimenter `diagnosis_dictionary` | Validation humaine obligatoire ; confiance stockée ; jamais acceptée sans revue |
| Extraction structurée | Transformer `motifEtPlaintes` et `soap.subjectif` en symptômes typés ; extraire DCI et posologie des prescriptions libres | Sortie validée par schéma ; traçable (`sourceType = AI_SUGGESTED`) |
| Détection d'anomalie | Explication narrative d'une hausse détectée **statistiquement** (z-score, EWMA) | La détection est statistique ; l'IA ne fait qu'expliquer |
| Recherche en langage naturel | « Femmes 20-40 ans paludisme janvier-juin » vers un `AnalyticsQuerySpec` proposé | Spec affichée et confirmée avant exécution ; jamais de SQL libre généré exécuté |
| Résumé de tableau de bord | Narration d'indicateurs déjà calculés | Le texte ne doit contenir aucun chiffre absent du résultat |
| Assistance méthodologique | Signaler des effectifs insuffisants, suggérer un test approprié | Ne remplace pas un biostatisticien |

Réutiliser : `IAService` et la gestion de quotas (`subscription_ia_quota`), `interpretationIA` existant, `AiSecurityService` (à brancher pour le consentement et le scrubbing PHI).

---

# PARTIE II — PLAN D'IMPLÉMENTATION

---

## Phase 1 — Audit d'implémentation

### 1.1 Infrastructure constatée

| Élément | État réel | Conséquence pour le plan |
|---|---|---|
| `app.module.ts:348-353` | `autoLoadEntities: true`, `synchronize: false`, `migrationsRun: false`, glob `migrations/*.{ts,js}` **non récursif** | Les entités sont auto-chargées ; `archive/` n'est jamais exécuté |
| `src/data-source.ts:81` | `migrationsTransactionMode: 'each'` | Un échec de migration n'annule que la migration courante |
| Nommage des migrations | Mélange de **14 chiffres** (YYYYMMDDHHmmss) et de **13 chiffres de type epoch-ms** | TypeORM n'analyse que les **13 derniers caractères** (`MigrationExecutor.js:359-370`) : les epoch-ms (environ 1,78e12) s'exécutent **après** les 14 chiffres (environ 2,6e11). Toute nouvelle migration doit utiliser **14 chiffres** et être validée par `npm run migration:run` |
| Vues SQL | **Aucune** dans tout `src/` | Création ex nihilo, aucun conflit |
| `scripts/architecture-validate.js` | **Absent** bien que référencé dans `package.json:36` | Ne pas s'appuyer dessus |
| `guard:entity-columns` (`scripts/check-entity-column-mapping.js`) | Échoue en mode `--strict` si une propriété camelCase n'a pas de `{ name: '...' }` | **Toute nouvelle colonne doit déclarer explicitement son `name`** (convention snake_case) |
| Tests | `jest.config.js` avec roots `src` et `test/unit`, `testMatch` sur `.spec.ts` et `.test.ts` ; `test:integration` via `test/jest-integration.json` ; `test:e2e` **cassé** (`test/jest-e2e.config.js` absent) | Ajouter les specs **co-localisées dans `src/`** ; ne pas compter sur les tests e2e |
| `AuditResourceType.CLINICAL_CATALOG` | Existe (`audit.entity.ts:68`) | Réutilisable pour le catalogue diagnostic |
| Enum `Capability` | 38 valeurs, aucune analytique ou recherche | À étendre |

### 1.2 Fichiers à CRÉER

| Chemin | Raison | Impact | Dépendances | Risque | Tests nécessaires |
|---|---|---|---|---|---|
| `src/diagnosis/diagnosis-dictionary.entity.ts` | Table `diagnosis_dictionary` | Nouveau | `User`, `StaffMembership` | Faible | spec entité et index |
| `src/diagnosis/diagnosis-dictionary.service.ts` | CRUD, recherche, fork copy-on-write, seed | Nouveau | `clinical-text.util`, `AuditService` | Faible | `diagnosis-dictionary.service.spec.ts` |
| `src/diagnosis/diagnosis-dictionary.controller.ts` | `/api/diagnosis-dictionary` | Nouveau | `@UseStaffGuards` | Faible | `diagnosis-dictionary.permissions.spec.ts` |
| `src/diagnosis/diagnosis-dictionary.seed.ts` | Base CIM-10 initiale (pathologies à fort volume) | Nouveau | — | Moyen (qualité des données) | seed idempotent |
| `src/diagnosis/diagnosis.module.ts` | Module Nest | Nouveau | `StaffModule`, `SecurityModule`, `AuditModule` | Faible | — |
| `src/diagnosis/dto/*.ts` | create, update, search, record-usage | Nouveau | `class-validator` | Faible | validation DTO |
| `src/clinical-diagnosis/clinical-diagnosis.entity.ts` | Table `clinical_diagnosis` | Nouveau | `Patient`, `User`, `Department`, `DiagnosisDictionary` | **Élevé** (coeur du système) | spec entité et index |
| `src/clinical-diagnosis/clinical-diagnosis.service.ts` | Append-only, versioning, curation | Nouveau | `AuditService`, `TenantContextService` | **Élevé** | `clinical-diagnosis.service.spec.ts` et test de concurrence |
| `src/clinical-diagnosis/diagnosis-normalizer.service.ts` | Texte vers clé vers candidats (exact et fuzzy) | Nouveau | `clinical-text.util`, `ClinicalTerminologyService` | **Élevé** (faux positifs) | `diagnosis-normalizer.spec.ts` sur corpus figé |
| `src/clinical-diagnosis/clinical-diagnosis.controller.ts` | Lecture, file de revue, mapping | Nouveau | guards | Moyen | `clinical-diagnosis.permissions.spec.ts` |
| `src/clinical-diagnosis/clinical-diagnosis-backfill.service.ts` | Backfill classifié | Nouveau | normalizer et les 8 sources | **Élevé** | `backfill.spec.ts` sur jeux figés |
| `src/clinical-diagnosis/clinical-diagnosis.module.ts` | Module Nest | Nouveau | forwardRef vers Consultation, Hospitalization et Examens | Moyen (cycle de dépendances) | compilation |
| `src/clinical-complaint/**` | Table `clinical_complaint`, service, controller, module | Nouveau | `CataloguePlainte` | Moyen | specs service et permissions |
| `src/analytics/**` | Module analytique complet | Nouveau | autonomie | Moyen | — |
| `src/analytics/services/analytics-query.service.ts` | Générateur SQL, cohortes et semi-jointures | Nouveau | vues `analytics.*` | **Élevé** | `analytics-query.spec.ts` sur le SQL généré |
| `src/analytics/services/analytics-catalog.service.ts` | Dimensions (services, praticiens, diagnostics, DCI, examens) | Nouveau | — | Faible | spec |
| `src/analytics/services/analytics-cache.service.ts` | Clé tenant + hash du spec + version | Nouveau | `CacheService` | Moyen | spec d'invalidation |
| `src/analytics/services/analytics-export.service.ts` | CSV et XLSX, k-anonymat, DLP | Nouveau | `DlpService`, `export-helper` | Moyen | spec k-anonymat |
| `src/analytics/dto/analytics-query.dto.ts` | `AnalyticsQuerySpec` | Nouveau | `class-validator` ou `zod` | Moyen | spec de validation |
| `src/analytics/controllers/*.ts` | analytics, analytics-catalog, analytics-export | Nouveau | guards | Moyen | permissions |
| `src/analytics/scripts/backfill-diagnoses.ts` | CLI de backfill par lots | Nouveau | service | Moyen | — |
| `src/migrations/<14 chiffres>-*.ts` | 13 migrations (voir Livrable B) | Nouveau | — | Moyen | vérification du rollback |

### 1.3 Fichiers à MODIFIER

| Chemin | Raison | Impact | Dépendances | Risque | Tests |
|---|---|---|---|---|---|
| `src/consultation/dto/create-consultation.dto.ts` | Ajouter `diagnoses?` et `plaintes?` (optionnels) | Non cassant | nouveaux DTO | Faible | DTO |
| `src/consultation/dto/valider-consultation.dto.ts` | Idem | Non cassant | — | Faible | DTO |
| `src/consultation/consultation.service.ts` (`create` 176-204, `update` 555-609, `validerConsultation` 728-743) | Appeler `replaceForEncounter()` **dans la transaction** | Écriture supplémentaire | forwardRef vers ClinicalDiagnosisModule | **Élevé** (transaction) | `consultation.service.spec.ts`, `consultation-billing.integration.spec.ts` |
| `src/consultation/consultation.module.ts` | Importer ClinicalDiagnosisModule | Nouveau | — | Moyen (cycle) | compilation |
| `src/hospitalization/dto/create-hospitalization.dto.ts` | Ajouter `admissionDiagnoses?` | Non cassant | — | Faible | DTO |
| `src/hospitalization/dto/discharge-hospitalization.dto.ts` | Ajouter `finalDiagnoses?` et `causeOfDeath?` | Non cassant | — | Faible | DTO |
| `src/hospitalization/dto/create-followup.dto.ts` (`DiagnosticDto` 102-111) | Ajouter `dictionaryId?`, `cim10Code?`, `certainty?`, `clinicalStatus?`, `severity?` | Non cassant (`libelle` requis conservé) | — | Faible | DTO |
| `src/hospitalization/hospitalization.service.ts` (`create` 218-268, `update` 875-980, `dischargePatient` 738-767) | Écriture des diagnostics | Idem | — | **Élevé** | `hospitalization.service.spec.ts` |
| `src/hospitalization/followup.service.ts` (`create` 114-177, `update` 351-353) | Écriture des diagnostics SOAP | Idem | — | **Élevé** | `followup.service.spec.ts` |
| `src/hospitalization/hospitalization.module.ts` | Importer le module | — | — | Moyen | compilation |
| `src/examens/examens.service.ts` (`validerExamen` 1000-1068) | Créer des `clinical_diagnosis` de résultat (encounterType EXAMEN) | Idem | — | Moyen | `examens.service.spec.ts` |
| `src/examens/examens.entity.ts` et `dto/create-examen.dto.ts` | Ajouter `departmentId?` et `indicationDiagnosisId?` | Non cassant | — | Moyen | DTO |
| `src/ordonnance/dto/medicament.dto.ts` | Ajouter `indicationDiagnosisId?` et `atcCode?` | Non cassant | — | Faible | DTO |
| `src/pharmacie/medicament.entity.ts` | Ajouter `atcCode?` | Migration | — | Faible | — |
| `src/catalogue-plainte/catalogue-plainte.entity.ts` | Ajouter `nature` (PLAINTE, SYMPTOME, SIGNE) | Migration et backfill par défaut PLAINTE | — | Moyen | `catalogue-plainte.service.spec.ts` |
| `src/staff/permissions/role-groups.ts` | Nouveaux groupes | Pur ajout | — | Faible | specs de permissions |
| `src/staff/entities/membership-capability.entity.ts` | Ajouter les capabilities analytiques et recherche | Ajout d'enum | — | Moyen (migration d'enum) | migration |
| `src/audit/audit.entity.ts` | Ajouter `CLINICAL_DIAGNOSIS`, `CLINICAL_COMPLAINT`, `RESEARCH_STUDY` | Ajout d'enum | — | Faible | — |
| `src/security/access-decision.service.ts` (vers la ligne 615) | Ajouter `DataClassification.RESEARCH` | Ajout | — | Moyen | specs de sécurité |
| `src/app.module.ts` (lignes 462 à 485) | Enregistrer les 4 nouveaux modules | Nouveau | — | Faible | démarrage |
| `src/dashboard/stats.service.ts` | Déléguer les distributions diagnostic à `analytics` | Refonte partielle | — | Moyen | `stats.service.spec.ts` |

### 1.4 Points d'intégration exacts (confirmés par audit)

| Module | Point d'écriture diagnostic ou motif | Ligne |
|---|---|---|
| Consultation | `create` (spread et explicite) | `consultation.service.ts:177, 188, 197-200` |
| Consultation | `update` | `:593-594` |
| Consultation | `validerConsultation` | `:731-733` |
| Consultation | Événement émis | `consultation.facturable` aux lignes `:291` et `:773` |
| Hospitalisation | `admissionReason` | `create:225`, `update:875-877` |
| Hospitalisation | `dischargeSummary` et `dischargeType` | `dischargePatient:746-747` |
| Suivi | `soap` | `followup.service.ts:125-127`, `update:351` |
| Examen | `diagnosticsConfirmes` | `validerExamen:1021`, `update:1290-1294` |
| Examen | `resultatsStructures` | `:545-547`, `:2268-2297`, `:2337-2375` |
| Dossier médical | `diagnosticsConfirmes[]` | `dossier-medical.entity.ts:53` |
| Acte chirurgical | `diagnosticPreOp` et `diagnosticPostOp` | `acte-chirurgical.entity.ts:155` et `:210` |
| Ordonnance | `medicaments[]` | `ordonnance.service.ts:581-591`, `:677-685`, `:788` |
| Dispensation | lignes | `dispensation.service.ts:41-45` ; `pharmacie.service.ts:684-706` et `:1826-1858` |

### 1.5 Constats de sécurité confirmés

- Tenant = `User.id` (entier) ; `structureId` (uuid) correspond à `User.publicId`, converti par `LegacyCompatibilityService.getUserIdFromStructureId()`.
- Pile de guards : `@UseStaffGuards()` applique `SecureAuthGuard`, `MembershipGuard`, `TenantIsolationGuard`, `DepartmentScopeGuard`, `RoleBasedGuard`.
- `AccessDecisionService` enchaîne RBAC, classification de données, ABAC CareTeam et break-glass.
- `AuditInterceptor` global (`app.module.ts:516-519`) journalise CREATE, UPDATE, DELETE, VALIDATE, EXPORT et les lectures PHI unitaires.
- `DlpService` (anonymisation, watermarking, seuils) **non branché** ; `TenantContextInterceptor` exécute `SET LOCAL` en mode best-effort **hors transaction**.
- Le frontend **n'envoie aucun** header `X-Tenant-Id` ou `X-Structure-Id` — le tenant vient du JWT. À préserver absolument.

---

## Phase 2 — `diagnosis_dictionary`

### Décision : **hybride** (global MediQora + spécialisation par établissement, copy-on-write)

Justification : c'est **exactement** le modèle déjà éprouvé de `catalogue_plainte` (`catalogue-plainte.entity.ts:24-34` et `:305-360`) — `userId IS NULL` signifie entrée système globale, `userId = <structure>` signifie surcharge locale qui l'emporte à code égal. Avantages : base CIM-10 commune maintenue une fois, personnalisation locale libre, isolation garantie entre hôpitaux, aucune surcharge de maintenance. Un catalogue purement global empêcherait les spécificités locales (termes créoles, endémies régionales) ; un catalogue purement local obligerait chaque hôpital à réimporter le CIM-10.

### Colonnes

| Colonne | Type | Contrainte | Justification |
|---|---|---|---|
| `id` | serial | PK | — |
| `code` | varchar(80) | nullable | Code mnémonique stable (PALUDISME, HTA) ; clé logique inter-tenants et pivot de forçage |
| `cim10Code` | varchar(10) | nullable | Code CIM-10 (B50.9, I10). Nullable car beaucoup d'entrées locales n'ont pas d'équivalent exact |
| `cim10Parent` | varchar(10) | nullable | Code parent (par exemple B50) permettant d'agréger en chapitre ou famille sans table de hiérarchie |
| `label` | varchar(255) | NOT NULL | Libellé canonique affiché |
| `labelNormalise` | varchar(255) | NOT NULL | Déduplication et correspondance exacte (réutilise `normaliserTexteRecherche`) |
| `synonymes` | jsonb | nullable | Tableau de chaînes — indispensables au backfill et à l'autocomplete |
| `categorie` | varchar(100) | nullable | Regroupement clinique (chapitre CIM-10) pour les distributions de niveau 2 |
| `estChronique` | boolean | default false | Indispensable aux analyses maladies chroniques contre aiguës et antécédent croisé diagnostic |
| `estSurveillance` | boolean | default false | Maladies à déclaration ou surveillance, support des alertes épidémiologiques |
| `searchIndex` | text | NOT NULL | Index de recherche (label, synonymes, catégorie, cim10Code) normalisé |
| `isActive` | boolean | default true | Désactivation sans suppression (référentiel non destructif) |
| `isSystem` | boolean | default false | Entrée globale non supprimable par un tenant |
| `ordre` | int | default 0 | Tri d'affichage |
| `usageCount` | int | default 0 | Classement par usage (modèle `catalogue_plainte`) |
| `referenceVersion` | varchar(50) | nullable | Version du référentiel (par exemple CIM10-2019-FR) pour la traçabilité scientifique |
| `source` | varchar(30) | default MANUAL | Valeurs MANUAL, CIM10_IMPORT, SEED, AI_SUGGESTED |
| `userId` | int | nullable, FK `user` ON DELETE CASCADE | **NULL signifie global** ; non-null signifie entrée locale |
| `createdByMembershipId` | uuid | nullable | Traçabilité |
| `createdAt`, `updatedAt` | timestamp | — | — |

### Contraintes et index

- Unique partiel global sur `code` : `WHERE "userId" IS NULL AND code IS NOT NULL`
- Unique partiel global sur `cim10Code` : `WHERE "userId" IS NULL AND cim10Code IS NOT NULL`
- Unique partiel local sur `(userId, labelNormalise)` : `WHERE "userId" IS NOT NULL`
- Unique partiel local sur `(userId, cim10Code)` : `WHERE "userId" IS NOT NULL AND cim10Code IS NOT NULL`
- Index GIN trigram sur `searchIndex` (`gin_trgm_ops`), avec repli si `pg_trgm` est indisponible
- Index btree `(isActive, categorie)`, `(cim10Parent)`, `(userId, isActive)`

### Seed

`diagnosis-dictionary.seed.ts` : pas d'import CIM-10 complet (plus de 70 000 entrées, disproportionné). Seed d'un **sous-ensemble à fort volume** (200 à 400 entrées) couvrant paludisme et ses formes, infections respiratoires, tuberculose, VIH, diarrhées, malnutrition, HTA, diabète, drépanocytose, grossesse et complications obstétricales, traumatismes et affections fréquentes en pédiatrie. Aligné sur les catégories de `PLAINTES_SYSTEME` (11 catégories déjà présentes) pour assurer la cohérence plaintes et diagnostics. Exécution idempotente au démarrage (`OnModuleInit`), selon le modèle `catalogue-plainte.service.ts:45-90`. **L'import CIM-10 complet reste une tâche d'administration ultérieure.**

---

## Phase 3 — `clinical_diagnosis`

### Colonnes (chaque champ justifié)

| Colonne | Type | Nullable | Justification |
|---|---|---|---|
| `id` | bigserial | PK | Volume : plusieurs millions de lignes attendues |
| `tenantId` | int | NOT NULL | Dénormalisé depuis `patient.userId` : filtre tenant **sans jointure**, indispensable pour RLS et performance |
| `patientId` | int | NOT NULL | Axe patient |
| `encounterType` | enum CONSULTATION, HOSPITALIZATION, HOSPITALIZATION_FOLLOWUP, EXAMEN, ACTE_CHIRURGICAL, MANUAL_REVIEW | NOT NULL | Source clinique du diagnostic. Enum **propre à ce module** pour ne pas casser le moteur de contexte clinique |
| `encounterId` | int | NOT NULL | Identifiant dans la table source |
| `hospitalizationId` | int | nullable, FK | Permet d'obtenir tous les diagnostics d'un séjour, y compris ceux saisis en suivi ; sans cela les analyses de DMS par pathologie sont impossibles |
| `dictionaryId` | int | nullable, FK vers `diagnosis_dictionary` | NULL signifie non mappé ; aucune donnée n'est jamais perdue |
| `label` | varchar(255) | NOT NULL | Libellé au moment de l'enregistrement, immuable (protège des modifications ultérieures du dictionnaire) |
| `normalizedKey` | varchar(255) | NOT NULL | Clé de regroupement de secours lorsque `dictionaryId` est NULL |
| `cim10Code` | varchar(10) | nullable | **Copie figée** au moment du diagnostic |
| `role` | enum PRINCIPAL, ASSOCIE, COMPLICATION | NOT NULL, défaut PRINCIPAL | Exigence explicite ; conditionne les analyses (DMS sur diagnostic principal uniquement) |
| `certainty` | enum SUSPECTED, CONFIRMED, RULED_OUT | NOT NULL, défaut CONFIRMED | Répond à la question : le diagnostic est-il prouvé ? |
| `clinicalStatus` | enum ACTIVE, RESOLVED, UNKNOWN | NOT NULL, défaut ACTIVE | Répond à la question : le problème est-il encore actif ? Orthogonal à `certainty` |
| `recordStatus` | enum CURRENT, SUPERSEDED, ENTERED_IN_ERROR | NOT NULL, défaut CURRENT | Versioning append-only, miroir de `ClinicalFactStatus` |
| `diagnosedAt` | timestamp | NOT NULL | Date de l'acte clinique ; base de toutes les séries temporelles |
| `resolvedAt` | timestamp | nullable | Date de résolution, permettant de calculer une durée de maladie |
| `departmentId` | int | nullable, FK | Service au moment du diagnostic |
| `practitionerMembershipId` | uuid | nullable, FK `staff_membership` | Qui a posé le diagnostic |
| `criticality` | enum UNKNOWN, LOW, MODERATE, HIGH, CRITICAL | défaut UNKNOWN | Réutilise `ClinicalCriticalityLevel` : gravité, base des complications |
| `sourceType` | enum MANUAL, FORM_TEXT, BACKFILL, AI_SUGGESTED, SYSTEM_DERIVED | NOT NULL, défaut MANUAL | Provenance |
| `sourceId` | varchar(128) | nullable | Identifiant du document source |
| `mappingStatus` | enum MANUAL_SELECTED, AUTO_EXACT, AUTO_FUZZY, UNMAPPED, REVIEWED | NOT NULL | **Protège la validité scientifique** : seules MANUAL_SELECTED, AUTO_EXACT et REVIEWED entrent par défaut dans les statistiques |
| `confidence` | smallint | nullable (0 à 100) | Score de correspondance automatique ou IA |
| `origin` | text | nullable | **Texte brut d'origine saisi par le praticien.** Jamais supprimé (voir Phase 5) |
| `notes` | text | nullable | Précision clinique libre |
| `versionGroupId` | uuid | nullable | Regroupe les versions successives d'un même épisode diagnostique |
| `supersedesDiagnosisId` | int | nullable, self-FK ON DELETE SET NULL | Chaîne de versioning explicite |
| `backfillRunId` | uuid | nullable | Rollback ciblé d'un lot de backfill |
| `isInjectedIntoDossier` | boolean | défaut false | Évite la double écriture vers `dossier_medical` |
| `createdAt`, `updatedAt`, `deletedAt` | timestamp | `deletedAt` en soft delete | Cohérence avec `patient_clinical_fact` |

### Contraintes et index

- Garde d'idempotence : index unique partiel sur `(tenantId, encounterType, encounterId, cim10Code, role)` avec `WHERE "deletedAt" IS NULL AND cim10Code IS NOT NULL`
- Index : `(tenantId, patientId, diagnosedAt)`, `(tenantId, encounterType, encounterId)`, `(tenantId, cim10Code, diagnosedAt)` avec `WHERE cim10Code IS NOT NULL`, `(tenantId, dictionaryId, diagnosedAt)`, `(tenantId, departmentId, diagnosedAt)`, `(tenantId, role, certainty, diagnosedAt)`, `(hospitalizationId)`, `(versionGroupId)`, `(backfillRunId)` avec `WHERE backfillRunId IS NOT NULL`, `(mappingStatus)` avec `WHERE mappingStatus IN ('AUTO_FUZZY','UNMAPPED')`
- Index GIN trigram optionnel sur `origin` pour la recherche dans la file de revue

### Nomenclatures : réponse explicite

**Oui, il faut les deux axes, et un troisième pour la version.**

- `certainty` (SUSPECTED, CONFIRMED, RULED_OUT) répond à « est-ce prouvé ? ». Sans RULED_OUT, il est impossible de mesurer les diagnostics infirmés, pourtant essentiels en démarche différentielle.
- `clinicalStatus` (ACTIVE, RESOLVED) répond à « est-ce encore présent ? ». Sans lui, impossible de dire « pneumonie résolue à la sortie ».
- `recordStatus` (CURRENT, SUPERSEDED, ENTERED_IN_ERROR) répond à « est-ce la dernière version ? ». Sans lui, l'historique est faussé par les corrections humaines.

`CONFIRMED, SUSPECTED, RULED_OUT` **suffit**, mais **ne remplace pas** `recordStatus` : ce sont deux questions différentes.

---

## Phase 4 — Migration des anciens diagnostics (backfill)

### Pipeline

```
8 sources texte
      |
      v
splitClinicalText() --> canonicalizeTerm() --> normalizedKey
      |
      +--> correspondance exacte dans le dictionnaire
      +--> correspondance approximative (trigram)
      |
      v
classification : certaine / probable / impossible
      |
      v
clinical_diagnosis (recordStatus = CURRENT, mappingStatus = ...)
      |
      v
file de revue humaine (probable et impossible) --> REVIEWED ou MANUAL_SELECTED
```

### Sources et traitement différencié

| # | Source | encounterType | role | certitude initiale | Fiabilité |
|---|---|---|---|---|---|
| 1 | `hospitalization_followup.soap.appreciation.diagnostics[]` | HOSPITALIZATION_FOLLOWUP | fourni par `type` | CONFIRMED si `evolution` n'est pas STATIONNAIRE | **haute** (déjà typé) |
| 2 | `consultation.hypotheseDiagnostique` | CONSULTATION | PRINCIPAL | SUSPECTED (c'est une hypothèse) | moyenne |
| 3 | `examens.diagnosticsConfirmes[]` | EXAMEN | PRINCIPAL | CONFIRMED (saisi à la validation) | moyenne |
| 4 | `dossier_medical.diagnosticsConfirmes[]` | selon `typeSource` | PRINCIPAL | CONFIRMED | moyenne |
| 5 | `acte_chirurgical.diagnosticPostOp` | ACTE_CHIRURGICAL | PRINCIPAL | CONFIRMED | moyenne |
| 6 | `acte_chirurgical.diagnosticPreOp` | ACTE_CHIRURGICAL | PRINCIPAL | SUSPECTED | moyenne |
| 7 | `hospitalization.admissionReason` | HOSPITALIZATION | PRINCIPAL | SUSPECTED | **faible : c'est un motif, pas un diagnostic** |
| 8 | `examens.interpretationIA.diagnosticsSuggeres[]` | EXAMEN | PRINCIPAL | SUSPECTED | IA — **non importé par défaut** |

**Règle spécifique pour la source 7** : `admissionReason` est un **motif d'admission** (souvent « fièvre » ou « dyspnée »). Il est traité en priorité comme **plainte** (`clinical_complaint`, Phase 7). Il n'alimente `clinical_diagnosis` que si le texte correspond exactement à une entrée du dictionnaire **et** que la rencontre ne comporte aucun autre diagnostic. Cela évite de fabriquer de faux diagnostics à partir de symptômes.

### Classification

**Correspondance certaine (vert)** : `mappingStatus = AUTO_EXACT`, `confidence = 100`, `recordStatus = CURRENT`. **Entre dans les statistiques**, aucun travail humain requis.
Conditions : `labelNormalise` exact ou correspondance exacte d'un synonyme, **et** un seul candidat.

**Correspondance probable (jaune)** : `mappingStatus = AUTO_FUZZY`, `confidence` égal au score trigram (55 à 99), `recordStatus = CURRENT`. **Exclue des statistiques par défaut**, placée en file de revue.
Conditions : similarité trigram supérieure ou égale à 0,55, **ou** plusieurs candidats, **ou** inclusion partielle, **ou** texte contenant plusieurs termes séparés par un slash, un plus ou « et ».

**Correspondance impossible (rouge)** : `mappingStatus = UNMAPPED`, `dictionaryId = NULL`, `confidence = NULL`, `normalizedKey = normalizeKey(origin)`. **Exclue des statistiques**, placée en file de revue.
Conditions : aucun candidat au-dessus de 0,55, **ou** texte narratif de plus de 255 caractères, **ou** phrase complète, **ou** valeur vide ou « N/A ».

> **Aucune donnée n'est jamais supprimée ni modifiée.** Les colonnes source restent la référence médico-légale.

### Exécution, idempotence, rollback

- La migration ne crée **que le schéma**. Le backfill est un **script CLI** : `ts-node src/analytics/scripts/backfill-diagnoses.ts --source=... --batch=500 --dry-run`.
- Chaque exécution génère un `backfillRunId` (uuid) et une ligne d'état contenant `total_scan`, `green`, `yellow`, `red`, `skipped`, `started_at`, `finished_at`.
- Idempotence : la garde unique empêche le doublon ; les lots déjà exécutés sont détectés via `backfillRunId` et `sourceId`.
- **Rollback** : `DELETE FROM clinical_diagnosis WHERE sourceType = 'BACKFILL' AND backfillRunId = :id`. Le `down()` de la migration ne supprime la table que si elle est vide.
- **Ordre imposé** : dictionnaire seedé, puis source 1, puis sources 2 à 6, puis source 7 en mode plainte.
- Volume : 100 000 consultations produisent environ 100 000 à 150 000 lignes ; traitement par lots de 500, hors heures de pointe, avec `statement_timeout` par lot.

### Revue humaine

`GET /api/clinical-diagnoses/review?status=AUTO_FUZZY` ou `status=UNMAPPED` (permission `DIAGNOSIS_REVIEW_ROLES`), interface de curation, puis `PATCH /api/clinical-diagnoses/:id/map` avec `{ dictionaryId }` qui positionne `mappingStatus = REVIEWED` et `confidence = 100`. L'entrée reste sur la même ligne (il s'agit d'une correction de mapping, pas d'un acte clinique) et l'action est auditée.

---

## Phase 5 — Nouveau flux consultation

### Conception

- **DTO** : `CreateConsultationDto`, `UpdateConsultationDto` et `ValiderConsultationDto` reçoivent `diagnoses?: DiagnosisInputDto[]` en **optionnel**.
  `DiagnosisInputDto` contient : `dictionaryId?`, `cim10Code?`, `label` (requis), `role` (PRINCIPAL, ASSOCIE, COMPLICATION), `certainty?` (SUSPECTED, CONFIRMED, RULED_OUT), `criticality?`, `notes?`.
- **Service** : après la persistance de la consultation (dans la même transaction `quotaService.executeWithQuota`), appel de `ClinicalDiagnosisService.replaceForEncounter(...)` avec `tenantId`, `patientId`, `encounterType = CONSULTATION`, `encounterId`, `departmentId`, `practitionerMembershipId = medecinMembershipId`, `diagnosedAt = consultation.createdAt` et la liste `diagnoses`.
- `replaceForEncounter` : les lignes `CURRENT` existantes de la rencontre passent en `recordStatus = SUPERSEDED` ; les nouvelles sont insérées avec un `versionGroupId` hérité lorsque `dictionaryId` ou `normalizedKey` est identique (vrai versioning), sinon avec un nouveau groupe. Aucune suppression.
- **Résolution côté serveur** : si `dictionaryId` est absent, `DiagnosisNormalizerService.resolve(label)` applique la séquence suivante :
  1. correspondance exacte sur `labelNormalise` ou sur un synonyme, donnant `AUTO_EXACT` avec `confidence = 100` ;
  2. similarité trigram supérieure ou égale à 0,55, donnant `AUTO_FUZZY` et des suggestions renvoyées au client **avant** validation ;
  3. à défaut, création d'une ligne `UNMAPPED`. La consultation n'est **jamais** bloquée.
- **Autocomplete** : `GET /api/diagnosis-dictionary/search?q=paludisme&limit=15` renvoie « Paludisme », « Paludisme grave », « Paludisme à Plasmodium falciparum », etc. Modèle repris de `catalogue-plainte.service.ts:96-131` avec index trigram.
- **Non bloquant** : le médecin peut toujours saisir du texte libre. Ce texte crée une ligne `UNMAPPED` structurée, groupable par `normalizedKey` ; la donnée analytique existe immédiatement et la précision augmente ensuite.

### Le texte original doit-il être conservé ? **OUI, sur quatre niveaux.**

1. **Médico-légal et probatoire** : `clinical_diagnosis.origin` conserve **exactement** ce que le praticien a écrit. Un diagnostic codé est une interprétation ; en cas de litige, seule la saisie brute fait foi.
2. **Réversibilité scientifique** : le mapping est faillible et le référentiel évolue. Sans le texte, une correspondance erronée devient irréparable et un remapping rétroactif est impossible.
3. **Traçabilité IA** : les suggestions IA doivent rester distinguables du jugement humain.
4. **Régression** : le corpus de texte brut sert à mesurer objectivement la qualité du normalizer (taux de correspondances certaines, probables, impossibles) et à l'améliorer.

**Règle d'affichage** : `consultation.hypotheseDiagnostique` **reste le champ narratif** (imprimé et exporté). Elle n'est **jamais** écrasée automatiquement par le codage. Si le médecin n'a utilisé que le sélecteur en laissant le texte vide, le service compose le texte à partir des libellés canoniques sélectionnés (« Paludisme à Plasmodium falciparum ; Anémie »). Sinon, le texte saisi est conservé tel quel et la donnée structurée vit à côté.

---

## Phase 6 — Hospitalisation et suivi

### Mapping des points d'entrée

| Acte | Nouveau champ DTO | encounterType | role | certitude par défaut | diagnosedAt |
|---|---|---|---|---|---|
| Admission | `admissionDiagnoses?: DiagnosisInputDto[]` | HOSPITALIZATION | PRINCIPAL ou ASSOCIE | **SUSPECTED** | `admissionDate` |
| Suivi SOAP | `soap.appreciation.diagnostics[]` enrichi de `dictionaryId?`, `certainty?`, `clinicalStatus?` | HOSPITALIZATION_FOLLOWUP | fourni par `type` | CONFIRMED si `evolution = FAVORABLE`, sinon SUSPECTED | `followUp.dateTime` |
| Sortie | `finalDiagnoses?: DiagnosisInputDto[]` | HOSPITALIZATION | PRINCIPAL ou ASSOCIE | CONFIRMED | `dischargeDate` |
| Décès | `causeOfDeath?: DiagnosisInputDto` | HOSPITALIZATION | PRINCIPAL | CONFIRMED | `dischargeDate` |
| Acte chirurgical | `diagnosticPreOp` et `diagnosticPostOp` (existant) | ACTE_CHIRURGICAL | PRINCIPAL | SUSPECTED ou CONFIRMED | `dateOperation` |

`admissionReason` **reste** un motif textuel : il alimente `clinical_complaint` (Phase 7), pas `clinical_diagnosis`, sauf application de la règle 7 de la Phase 4. C'est une correction par rapport au code actuel : `hospitalization.controller.ts:368` lit déjà un `diagnosticPrincipal` inexistant — bug à corriger au passage.

### Modélisation de l'évolution (l'exemple demandé)

```
HOSPITALIZATION #42, même versionGroupId = V1 (pneumonie, dictionary = PNEUMONIE)

Diagnostic #1  admission   J0  SUSPECTED  ACTIVE    SUPERSEDED  supersedes = null
Diagnostic #2  suivi       J2  CONFIRMED  ACTIVE    SUPERSEDED  supersedes = #1
Diagnostic #3  sortie      J6  CONFIRMED  RESOLVED  CURRENT     supersedes = #2
Diagnostic #4  suivi       J4  CONFIRMED  ACTIVE    CURRENT     supersedes = null
               (épanchement pleural, role = COMPLICATION, versionGroupId = V2)
```

Règles de versioning à documenter dans le service :
- **Supersede** uniquement si `hospitalizationId` est identique, **et** `dictionaryId` ou `normalizedKey` identique, **et** `role` identique.
- Une **complication** ou un diagnostic **différent** démarre un nouveau `versionGroupId` : ce n'est pas une mise à jour, c'est un nouveau problème.
- `recordStatus` porte le versioning, `clinicalStatus` porte l'état clinique, `certainty` porte le niveau de preuve. Les trois restent indépendants.

Requêtes résultantes :
- Diagnostics actuels d'un séjour : `WHERE hospitalizationId = :id AND recordStatus = 'CURRENT'`.
- Chronologie complète : `WHERE hospitalizationId = :id ORDER BY diagnosedAt`, ce qui produit exactement la frise demandée.
- DMS par pathologie principale : jointure de `v_encounter` avec `clinical_diagnosis` filtré sur `role = 'PRINCIPAL' AND recordStatus = 'CURRENT' AND certainty = 'CONFIRMED'`.

Le champ `Hospitalization.finalDiagnosisId` n'est **pas** ajouté : il dupliquerait `clinical_diagnosis` et créerait deux vérités divergentes.

---

## Phase 7 — Plaintes et symptômes

### Constat : le catalogue existe déjà

`catalogue_plainte` comporte 51 entrées système, 11 catégories, les champs `code`, `label`, `labelNormalise`, `synonymes` (jsonb), `categorie`, `searchIndex` avec index GIN trigram, `usageCount`, `isSystem`, `userId` nullable, le fork copy-on-write, **et un composant frontend déjà branché** (`ClinicalComplaintsField.tsx` utilisé dans `ConsultationPage.tsx`). **Ne pas créer un second catalogue.**

### Séparation plainte, symptôme et diagnostic (exigence explicite)

| Concept | Définition | Emplacement | Ne se mélange jamais avec |
|---|---|---|---|
| **Plainte** | Ce que le patient exprime (« j'ai mal à la tête ») | `clinical_complaint` avec `nature = PLAINTE`, référentiel `catalogue_plainte` | Un diagnostic |
| **Symptôme ou signe** | Ce qui est constaté (céphalée, fièvre à 39 degrés) | `clinical_complaint` avec `nature = SYMPTOME` ou `SIGNE` | Un diagnostic |
| **Diagnostic** | Conclusion clinique codée | `clinical_diagnosis` | Une plainte |

Implémentation : ajouter à `catalogue_plainte` une colonne **`nature`** de type enum PLAINTE, SYMPTOME, SIGNE (défaut PLAINTE, avec backfill à PLAINTE pour les 51 entrées existantes). Un seul référentiel, deux usages distincts, aucune duplication de maintenance. Un même concept (par exemple CEPHALEE) peut être utilisé comme plainte ou comme symptôme selon le contexte : la valeur par défaut vient de l'entrée, et peut être surchargée sur la ligne de rencontre.

### Nouvelle table `clinical_complaint` (symétrique de `clinical_diagnosis`)

| Colonne | Type | Justification |
|---|---|---|
| `id` | bigserial PK | — |
| `tenantId` | int NOT NULL | Isolation sans jointure |
| `patientId` | int NOT NULL | — |
| `encounterType` | enum identique | — |
| `encounterId` | int NOT NULL | — |
| `hospitalizationId` | int nullable | — |
| `cataloguePlainteId` | int nullable FK | NULL signifie non mappé |
| `label` | varchar(255) NOT NULL | Libellé figé |
| `normalizedKey` | varchar(255) NOT NULL | Regroupement |
| `nature` | enum PLAINTE, SYMPTOME, SIGNE | **Empêche la confusion conceptuelle dès la donnée** |
| `role` | enum PRINCIPAL, ASSOCIE | Motif principal contre signes associés |
| `onsetDate` | date nullable | Début des symptômes (analyse du délai début vers consultation) |
| `durationDays` | int nullable | Dérivé de `onsetDate` lorsqu'il est absent |
| `severity` | varchar(32) nullable | Intensité déclarée |
| `sourceType`, `sourceId`, `confidence` | identiques à `clinical_diagnosis` | Traçabilité |
| `mappingStatus` | enum identique | Même protection statistique |
| `recordStatus` | enum CURRENT, SUPERSEDED, ENTERED_IN_ERROR | Versioning |
| `versionGroupId`, `supersedesComplaintId` | uuid et int self-FK | Chaîne de versioning |
| `origin` | text nullable | Texte brut |
| `practitionerMembershipId` | uuid nullable | — |
| `departmentId` | int nullable | — |
| `recordedAt` | timestamp NOT NULL | — |
| `createdAt`, `updatedAt`, `deletedAt` | timestamp | Soft delete |

Index : `(tenantId, patientId, recordedAt)`, `(tenantId, encounterType, encounterId)`, `(tenantId, cataloguePlainteId, recordedAt)`, `(tenantId, normalizedKey, recordedAt)`, `(versionGroupId)`, `(hospitalizationId)`.

### Relations

- **Plainte vers consultation** : `encounterType = CONSULTATION` et `encounterId = consultation.id`. Le texte narratif `consultation.motifEtPlaintes` reste intact. Le DTO de consultation reçoit `plaintes?: ComplaintInputDto[]` en additif ; `ClinicalComplaintsField` peut déjà appeler `POST /catalogue-plaintes/:id/utiliser`.
- **Plainte vers diagnostic** : **aucune clé étrangère directe**. La relation analytique passe par la **co-occurrence sur la même rencontre** : `v_complaint_diagnosis` joint `clinical_complaint` et `clinical_diagnosis` sur `(tenantId, encounterType, encounterId)`. Cela produit des comptages de co-occurrence, **jamais** une inférence causale. C'est ce qui empêche de conclure « mal à la tête égale méningite ».

---

## Phase 8 — Examens

### Décision : un catalogue normalisé est nécessaire, mais **pas LOINC maintenant**

| Question | Réponse |
|---|---|
| Faut-il un catalogue d'examens normalisé ? | **Oui**, et il existe déjà : `catalogue_examen` avec `code` unique, `nom`, `type`, `nature`, `categorie`, `prix`, `valeurNormale`, `unite`, `userId` nullable. En revanche il n'a **aucun `@Index`** ni unicité par tenant : à corriger. |
| Faut-il `examens.nature` ? | **Oui, il existe déjà** avec 138 valeurs, ce qui constitue une codification locale déjà exploitable. |
| Faut-il LOINC ? | **Pas maintenant.** Le champ `nature` couvre déjà les 138 examens réellement pratiqués ; LOINC encode analyte, spécimen, méthode et temps, granularité que la saisie actuelle ne capture pas ; le mapping est un projet à part entière ; aucun besoin d'interopérabilité externe n'est exprimé. |
| Compromis retenu | Ajouter `loincCode varchar(20) nullable` sur `catalogue_examen` **et** sur `examens` comme **crochet d'interopérabilité**, non peuplé par défaut. |

### Chaîne analytique demandée

```
Diagnostic (indication)
      |
      v  examens.indicationDiagnosisId   <-- NOUVEAU
Examen (examens.nature, type, status, departmentId <-- NOUVEAU)
      |
      v  resultatsStructures.parametresResultats[]
Résultat (valeur numérique, unité, statut biologique, anormal)
      |
      v  clinical_diagnosis (encounterType = EXAMEN)   <-- résultats confirmés
Diagnostic confirmé par l'examen
```

- `examens.indicationDiagnosisId` : FK nullable vers `clinical_diagnosis`. Un seul champ (et non une table de liaison) couvre 90 % des cas ; les indications multiples restent dans `instructions`.
- À la validation (`examens.service.ts:1000-1068`) : créer des lignes `clinical_diagnosis` avec `encounterType = EXAMEN`, `encounterId = examen.id`, `role = PRINCIPAL`, `certainty = CONFIRMED`, à partir de `diagnosticsConfirmes[]` et avec `sourceType = FORM_TEXT`. Le texte reste dans `examens.diagnosticsConfirmes`.
- `examens.departmentId` (nullable) comble un manque réel : aujourd'hui le service d'un examen n'est dérivable que par la rencontre, ce qui est imprécis pour les prescriptions externes (`nomClient`, sans rencontre) et impossible à filtrer directement. À peupler par défaut depuis la rencontre à la création.

### Erreurs de données à corriger en passant

- `update-examen-resultats.dto.ts:23-44` force `valeur` en `@IsString()` alors que l'entité accepte une chaîne ou un nombre : cette coercition casse les séries numériques. À assouplir, car `v_exam_result` en dépend.
- Enums incohérents entre le nouveau format (`ELEVE`, `FAIBLE`) et le legacy (`ELEVE`, `DIMINUE`, `CRITIQUE`) dans `ResultatStructure`. Normaliser dans la vue, pas dans l'entité, pour préserver la rétrocompatibilité.

---

## Phase 9 — Médicaments

### Décision ATC : **oui, mais progressive et validée** — pas de transformation automatique

- La normalisation essentielle **existe déjà** : `Medicament.dci` est **NOT NULL**. C'est la véritable clé de regroupement pharmacologique.
- `Medicament.categorie` est une classification de type ATC maison (environ 60 valeurs) mais sans code.
- **Ajout** : `atcCode varchar(10) nullable` et `atcClass varchar(200) nullable` (dénormalisé) sur `medicament`.
- **Peuplement** : un référentiel global `atc_dictionary` (correspondance DCI vers `atcCode`, `atcClass`, `atcGroup`) partagé, plus un script qui **propose** le mapping par DCI. Chaque proposition est **validée par un administrateur pharmacie** avant écriture sur `medicament`. Aucune donnée existante n'est transformée silencieusement. Permission : `CATALOG_WRITE_PHARMACY` (existant) ou nouvelle capability `ATC_MAPPING_APPROVE`.
- Ne pas créer de catalogue médicament global : `Medicament.userId` est **NOT NULL**, chaque structure possède son catalogue. Le référentiel ATC, lui, est global car purement terminologique.

### Chaîne analytique

```
Diagnostic
      |
      v  indicationDiagnosisId
Ligne de prescription
      |
      v  ordonnance.medicaments[] (JSON, source de vérité)
Medicament (dci, atcCode)
      |
      v
Dispensation --> LigneDispensation
      |
      v
Administration (nurse_medication_administration, emar_administration)
```

- **Indication structurée** : ajouter `indicationDiagnosisId?: number` à `MedicamentDto` (`medicament.dto.ts:7-51`). Le champ `indication` textuel est **conservé**, même logique de conservation que pour les diagnostics. L'écriture se fait dans `ordonnance.medicaments[]` (JSON), donc **aucune migration** n'est nécessaire pour cette liaison.
- **Prescription vers dispensation** : déjà explicite (`Dispensation.ordonnanceId`, `consultationId`, `hospitalizationId`, `patientId`, `prescripteurMembershipId`, `dispensateurMembershipId`).
- **Dispensation vers administration** : deux modèles parallèles coexistent (`nurse_medication_administration` avec `ordonnanceId` et `medicationName` en texte, et `emar_administration` avec `dispensationId`). **Décision** : ne pas fusionner maintenant, le risque étant élevé. La couche analytique utilise la chaîne prescription et dispensation (`medicamentId`, fiable) ; l'administration n'est exposée qu'avec la réserve « médicament en texte libre ».
- **`ligne_ordonnance`** : confirmé **jamais alimentée** (`ordonnance-pharmacie.service.ts` ne fait que `find` et `save` sur des lignes existantes). **Décision : ne pas rétro-alimenter.** La prescription réelle est le JSON `ordonnance.medicaments[]` ; la délivrance réelle est `ligne_dispensation`. Ajouter une double écriture créerait deux vérités et un risque de divergence. `v_prescription_line` extrait le JSON ; `ligne_ordonnance` reste un vestige documenté comme déprécié, sans être supprimé tant que `ordonnance-pharmacie.service.ts` le lit.
- **Bug bloquant repéré** : `pharmacie.service.ts:1754-1771` (`getTopDispensations`) référence `m.nomCommercial` et `ld.quantite`, colonnes **inexistantes**. À corriger en utilisant `m.nom` et une agrégation sur `ligne_dispensation.quantiteDispensee`, faute de quoi le top médicaments restera cassé et court-circuitera l'analytique.

---

## Phase 10 — Couche analytique (vues)

**Schéma dédié : `analytics`**, créé par migration avec `CREATE SCHEMA IF NOT EXISTS analytics`. Les vues sont créées par `CREATE OR REPLACE VIEW` (idempotent, redéployable). **Aucune vue matérialisée au MVP** (elles arrivent au palier performance, Phase 16).

### Règle anti-duplication — principe directeur

> **Une ligne de fait ne se joint jamais à plus d'une table multi-lignes dans le même `SELECT`.**
> Les croisements se font par `EXISTS` ou semi-jointure, ou par CTE de cohorte, jamais par `JOIN`.

Corollaire : les vues ne se joignent pas entre elles dans le moteur analytique. Le moteur joint `v_encounter` à la cohorte, puis interroge chaque vue de fait **séparément** et agrège côté service. C'est la seule façon d'éviter les produits cartésiens silencieux.

### `analytics.v_encounter` — rencontre dénombrable

| Colonne | Source |
|---|---|
| `tenant_id`, `patient_id` | `consultation.userId` et `consultation.patientId`, ou `hospitalization.userId` et `hospitalization.patientId` |
| `encounter_type` | littéral CONSULTATION ou HOSPITALIZATION |
| `encounter_id` | `consultation.id` ou `hospitalization.id` |
| `occurred_at` | `consultation.createdAt` ou `hospitalization.admissionDate` |
| `ended_at` | NULL ou `hospitalization.dischargeDate` |
| `los_days` | NULL, ou calcul identique à `calculeNombreJoursHospitalisation` : au moins 1 jour, arrondi supérieur de la différence en secondes divisée par 86400 |
| `department_id`, `department_code`, `department_name` | jointure sur `department` |
| `practitioner_id` | `medecinMembershipId` ou `responsibleDoctorMembershipId` |
| `origin_encounter_type`, `origin_encounter_id` | NULL, ou CONSULTATION et `originConsultationId` |
| `motif` | `consultation.motifEtPlaintes` ou `hospitalization.admissionReason` |
| `outcome` | `consultation.outcome` ou NULL |
| `discharge_type`, `status` | NULL, ou `hospitalization.dischargeType` et `status` |
| `is_validated` | `consultation.isValidated` ou TRUE |
| `age_at_encounter`, `age_band` | calcul de l'âge à partir de `patient.dateOfBirth`, puis classes 0-4, 5-14, 15-24, 25-44, 45-64, 65-79, 80+, avec regroupement en 90+ |
| `gender`, `blood_type` | `patient.gender`, `patient.bloodType` |

- **Isolation tenant** : filtre explicite `userId IS NOT NULL` sur chaque branche dans le corps de la vue.
- **Index nécessaires** (sur les tables de base, jamais sur la vue) : `consultation(userId, createdAt)`, `consultation(userId, departmentId, createdAt)`, `hospitalization(userId, admissionDate)`, `hospitalization(userId, departmentId, admissionDate)`, `patient(userId, dateOfBirth)`.
- **Risque de duplication** : un séjour possède souvent une `originConsultation`, si bien que le même épisode produit **deux lignes**. Mitigation : exposer `origin_encounter_type` et `origin_encounter_id`, et documenter qu'un comptage d'épisodes doit exclure les consultations d'origine. Les comptages bruts « consultations » et « hospitalisations » restent deux métriques distinctes, ce qui est le comportement attendu.
- **Pas de suivis dans cette vue** : un suivi n'est pas une rencontre dénombrable. Il est représenté dans `v_diagnosis` et `v_vital_sign`, ce qui évite le double comptage.

### `analytics.v_diagnosis` — fait diagnostic

| Colonne | Source |
|---|---|
| `diagnosis_id`, `tenant_id`, `patient_id` | `clinical_diagnosis` |
| `encounter_type`, `encounter_id`, `hospitalization_id` | `clinical_diagnosis` |
| `diagnosed_at`, `resolved_at` | `clinical_diagnosis` |
| `dictionary_id`, `label`, `normalized_key`, `cim10_code`, `cim10_parent`, `categorie` | `clinical_diagnosis` et `diagnosis_dictionary` |
| `role`, `certainty`, `clinical_status`, `record_status`, `criticality` | `clinical_diagnosis` |
| `mapping_status`, `confidence`, `source_type` | `clinical_diagnosis` |
| `department_id`, `department_code`, `practitioner_id` | jointures de dimensions |
| `age_at_diagnosis`, `age_band`, `gender` | `patient` |
| `is_statistically_usable` | booléen calculé : vrai si `mapping_status` vaut MANUAL_SELECTED, AUTO_EXACT ou REVIEWED **et** `record_status` vaut CURRENT. C'est le filtre par défaut du moteur |

- **Duplication** : plusieurs lignes par rencontre est **intentionnel**. Ne jamais joindre directement cette vue à `v_prescription_line` ou `v_exam`.
- Index de base : `clinical_diagnosis(tenantId, diagnosedAt)`, `(tenantId, cim10Code, diagnosedAt)`, `(tenantId, encounterType, encounterId)`, `(tenantId, patientId, diagnosedAt)`.

### `analytics.v_prescription_line` — ligne de médicament (anti-duplication par construction)

| Colonne | Source |
|---|---|
| `tenant_id`, `patient_id` | `ordonnance` |
| `ordonnance_id`, `line_index` | `ordonnance.id` et index d'itération sur `jsonb_array_elements(medicaments)` avec `WITH ORDINALITY` |
| `encounter_type`, `encounter_id`, `hospitalization_id` | `ordonnance` |
| `prescribed_at` | `ordonnance.createdAt` |
| `prescriber_id` | `createdByMembershipId` |
| `department_id` | `consultation.departmentId` ou `hospitalization.departmentId` |
| `medicament_id`, `nom`, `dci`, `atc_code`, `forme`, `dosage` | JSON de l'ordonnance et `medicament` en LEFT JOIN sur `medicamentId` |
| `quantite_prescrite` | `medicaments[i].quantite` |
| `quantite_delivree` | sous-requête `LATERAL` agrégeant `SUM(ligne_dispensation.quantiteDispensee)`, ce qui évite le produit cartésien |
| `dispensation_status` | calculé : COMPLETE, PARTIELLE ou NON_DISPENSEE |
| `indication_label`, `indication_diagnosis_id` | `medicaments[i].indication` et le nouveau champ |
| `line_kind` | PRESCRIPTION, ou DIRECT pour les dispensations sans `ordonnanceId` (vente directe) |
| `prix_unitaire`, `prix_total` | `ligne_dispensation` ou `medicament.prixVente` |

- **Risque de duplication maîtrisé** : la quantité délivrée est **agrégée par `LATERAL`**, donc une ligne de prescription correspond à une ligne de vue. Un `SUM(quantite_delivree)` est sûr ; un `SUM(prix_total)` doit se limiter à `line_kind = 'DISPENSATION'`.
- Index de base : `ordonnance(userId, createdAt)`, `ligne_dispensation(dispensation_id)`, `ligne_dispensation(medicament_id)`, `dispensation(userId, dateDispensation)`.

### `analytics.v_exam` — fait examen

| Colonne | Source |
|---|---|
| `exam_id`, `tenant_id`, `patient_id`, `consultation_id`, `hospitalization_id`, `followup_id` | `examens` |
| `type`, `nature`, `code`, `status`, `priorite` | `examens` |
| `prescribed_at`, `scheduled_at`, `performed_at`, `resulted_at` | `datePrescription`, `datePrevue`, `dateRealisation`, `dateReceptionResultats` |
| `turnaround_hours` | différence entre `resulted_at` et `prescribed_at`, NULL si incomplet |
| `prescriber_id`, `technician_id` | `prescripteurMembershipId`, `technicienMembershipId` |
| `department_id`, `department_code` | `examens.departmentId` (nouveau), sinon dérivé de la rencontre |
| `indication_diagnosis_id` | nouveau champ |
| `is_validated`, `has_result` | `isValidated`, et présence de `resultats` ou `resultatsStructures` |
| `loinc_code` | `catalogue_examen.loincCode` (nullable) |

- Index de base : `examens(userId, datePrescription)`, `(userId, nature, datePrescription)`, `(patientId, datePrescription)`, ainsi que `(status, priorite)` qui existe déjà.

### `analytics.v_exam_result` — paramètre de résultat (une ligne par paramètre)

| Colonne | Source |
|---|---|
| `exam_id`, `tenant_id`, `patient_id` | `examens` |
| `resulted_at`, `labo`, `methode` | `resultatsStructures` |
| `parameter_name`, `parameter_index` | itération sur `resultatsStructures.parametresResultats` avec `WITH ORDINALITY` |
| `value_raw` (texte), `value_num` (numérique), `unit` | `valeur` et `unite` |
| `reference_range` (texte), `is_abnormal` (booléen), `biologic_status` | `valeurNormale` et `statutBiologique` normalisé en ELEVE, DIMINUE ou NORMAL |
| `interpretation` | `interpretation` |

- **Duplication** : un examen sans résultat structuré produirait **zéro ligne**. Utiliser un `LEFT JOIN LATERAL ... ON TRUE` pour conserver la ligne d'examen avec des paramètres NULL.
- `value_num` s'obtient en supprimant les caractères non numériques de `valeur` puis en convertissant ; les valeurs non convertibles restent visibles dans `value_raw` mais sont exclues des moyennes.
- Index de base : ajouter `examens(userId, dateRealisation)`.

### `analytics.v_vital_sign` — constante vitale unifiée

| Colonne | Source |
|---|---|
| `tenant_id`, `patient_id`, `encounter_type`, `encounter_id` | selon la branche source |
| `recorded_at` | `nurse_observations.dateTime`, `consultation.createdAt`, `followup.dateTime` ou `patient.updatedAt` |
| `source` | NURSE_OBSERVATION, CONSULTATION_JSON, FOLLOWUP_JSON, FOLLOWUP_LEGACY ou PATIENT_CACHE |
| `parameter_code` | `parametre` ou clé JSON normalisée : TEMPERATURE, BLOOD_PRESSURE_SYS, BLOOD_PRESSURE_DIA, HEART_RATE, RESPIRATORY_RATE, OXYGEN_SATURATION, PAIN_SCALE, WEIGHT, HEIGHT, BMI, BLOOD_GLUCOSE |
| `value_num`, `value_raw`, `unit` | valeurs convertibles ou brutes |
| `is_abnormal`, `severity` | `isAbnormal` et `severity` pour les observations infirmières ; calcul sur seuils connus sinon NULL |

Structure : `UNION ALL` de cinq branches — `nurse_observations`, `consultation.signesVitaux`, `soap.objectif.signesVitaux`, colonnes legacy de `hospitalization_followup`, et `patient.latestVitals`. Cette dernière est **exclue par défaut** car il s'agit d'un cache dupliqué.

- **Risque de duplication, le plus élevé du lot** : les mêmes constantes existent dans jusqu'à quatre emplacements. **Règle impérative** : ne jamais agréger `v_vital_sign` sans filtrer `source` sur NURSE_OBSERVATION, CONSULTATION_JSON et FOLLOWUP_JSON, car les colonnes legacy de suivi doublonnent le JSON ; et **jamais de moyenne toutes sources confondues**. Pour obtenir « la dernière constante », utiliser une sélection `DISTINCT ON (patient_id, parameter_code)` triée par `recorded_at` décroissant puis par priorité de source.
- Index de base : `nurse_observations(patient_id, dateTime)` et `nurse_observations(parametre, dateTime)`, tous deux déjà présents.

### Requêtes de contrôle obligatoires (livrées avec la migration)

Pour chaque vue : une requête de comptage global, une requête de comptage par tenant, et une requête de détection de fuite (`WHERE tenant_id IS NULL`). Toutes doivent retourner zéro ligne inattendue. Ajouter un test comparant `v_encounter` (hospitalisations) à `HospitalizationService.getTerminatedHospitalizationsStats` sur un jeu figé, afin de valider la cohérence des DMS.

---

## Phase 11 — `AnalyticsQuerySpec`

### Structure (trois blocs, séparation stricte)

```
AnalyticsQuerySpec

scope        (NON fourni par le client, injecté serveur)
  tenantId                  entier, résolu via membership.structureId, jamais lu du body ni de la query
  allowedDepartmentIds      tableau d'entiers ou null, résolu via getAccessibleDepartmentIds(membership)
  actorMembershipId         uuid

period       startDate, endDate, granularity (day, week, month, quarter, year), timezone

population   (filtres PATIENT, définissent la cohorte)
  ageMin, ageMax, ageBands[]
  genders[]
  bloodTypes[]
  hasAntecedentsKeys[]        catégories ANTECEDENT_* de patient_clinical_fact
  hasChronicConditionsKeys[]  catégorie CHRONIC_CONDITION
  hasAllergiesKeys[]
  patientIds[]                usage recherche uniquement, permission restreinte

events       (filtres ÉVÉNEMENT, séparés)
  eventFilterMode             COHORT ou MEASURE   <-- LE champ clé
  encounterTypes[], departmentIds[], practitionerIds[]
  diagnosisCodes[] ou diagnosisKeys[], diagnosisRole, certainty[], clinicalStatus[]
  complaintKeys[], complaintNature[]
  examTypes[], examNatures[], examStatus[], onlyAbnormal
  medicamentIds[], dci[], atcCodes[]
  hospitalizationStatus[], dischargeTypes[], losMin, losMax
  outcomes[]
  encounterFilterMatch        ANY ou ALL

output       metric, dimension ou dimensionA x dimensionB, limit, sort, minCellSize (k)

paging       page, limit

includeUnmapped   booléen, défaut false
```

### Sémantique `population` contre `events` (le coeur du sujet)

| Mode | Signification | SQL |
|---|---|---|
| `eventFilterMode = COHORT` | Le filtre événementiel **sélectionne les patients**. On mesure ensuite **toute** leur activité. | `cohort_patients` contient les patients satisfaisant `population` **et** disposant d'au moins un événement filtré (`EXISTS`). Les agrégats mesurent ensuite tous les événements de ces patients. |
| `eventFilterMode = MEASURE` | Le filtre événementiel **restreint les événements comptés**. Le dénominateur est l'ensemble des événements filtrés. | `cohort_patients` contient les patients satisfaisant `population` seulement. Les agrégats portent uniquement sur les événements filtrés. |

**Exemple canonique** — « Femmes 20-40 ans, gynécologie, janvier à juin, diagnostic X, examens demandés » :
1. `population` : `genders = ['female']`, `ageMin = 20`, `ageMax = 40`.
2. `events` avec `eventFilterMode = COHORT` : service gynécologie, `diagnosisCodes = ['X']`, `encounterTypes = ['CONSULTATION']`. La cohorte est l'ensemble des patientes ayant au moins une consultation gynécologique avec le diagnostic X sur la période.
3. Mesure A : croisement diagnostic croisé âge **sur la cohorte**, en mode MEASURE avec `diagnosisCodes = ['X']`.
4. Mesure B : examens demandés, en mode MEASURE sur `v_exam`, restreint à la cohorte, **sans réappliquer le filtre diagnostic** ; sinon on compte les examens de la consultation X et non ceux des patientes.

Sans cette distinction, la question est impossible à répondre correctement. C'est **la** justification de la séparation exigée.

### Génération SQL (règles de sûreté)

1. **Whitelist stricte** des dimensions et des métriques : correspondance enum TypeScript vers nom SQL. Aucune concaténation de chaîne issue de l'utilisateur.
2. Paramètres toujours liés (`$1`, `$2`, etc.). Jamais d'interpolation.
3. Toujours une CTE `cohort_patients (patient_id)` en tête, matérialisée (`MATERIALIZED`) pour éviter la réévaluation.
4. `scope.tenantId` et `scope.allowedDepartmentIds` appliqués **sur chaque vue** ; si `allowedDepartmentIds` est vide, ajouter `AND 1 = 0`.
5. `EXISTS` pour chaque filtre de fait ; jamais de `JOIN` sur les faits.
6. `statement_timeout` positionné par la session analytique ; `LIMIT` obligatoire sur toute dimension non agrégée.
7. k-anonymat appliqué **en sortie** : suppression des cellules inférieures à `minCellSize` (défaut 5) et recalcul des marges.

---

## Phase 12 — Statistiques (endpoints)

Préfixe global `/api`. Tous protégés par `@UseStaffGuards()` et `@RequiredRoles(...)`. **Aucun endpoint n'accepte `tenantId`.**

| # | Méthode | Route | Paramètres | Rôles |
|---|---|---|---|---|
| 1 | GET | `/analytics/kpi` | `metrics` (patients, consultations, hospitalizations, exams, prescriptions, dispensations), `startDate`, `endDate` et spec | `ANALYTICS_DEPARTMENT_ROLES` ; volet financier : `ANALYTICS_GLOBAL_ROLES` |
| 2 | GET | `/analytics/distributions` | `dimension` (diagnosis, age, gender, department, medicament, exam), `limit`, dates | identique |
| 3 | GET | `/analytics/distributions/:dimension` | identique, forme REST | identique |
| 4 | GET | `/analytics/crosstab` | `dimensionA` (diagnosis), `dimensionB` (age, gender, department, exam, medicament), `metric`, `minCellSize` | `ANALYTICS_GLOBAL_ROLES` et `MEDECIN_CHEF_SERVICE` (département) |
| 5 | GET | `/analytics/crosstab/complaint-diagnosis` | `minCooccurrence` | identique |
| 6 | GET | `/analytics/crosstab/antecedent-diagnosis` | `category` (ANTECEDENT_*) | identique |
| 7 | GET | `/analytics/timeseries` | `metric`, `granularity` (day, week, month, quarter, year), `comparePrevious` | `ANALYTICS_DEPARTMENT_ROLES` |
| 8 | GET | `/analytics/timeseries/diagnosis` | `cim10Code` ou `dictionaryId`, `granularity` | identique |
| 9 | POST | `/analytics/query` | corps `AnalyticsQuerySpec` complet | `ANALYTICS_GLOBAL_ROLES` ou rôle départemental scopé |
| 10 | GET | `/analytics/catalog/departments`, `/practitioners`, `/diagnoses`, `/medicaments`, `/exams` | `q`, `limit` | `ANALYTICS_DEPARTMENT_ROLES` |
| 11 | GET | `/analytics/periods` | — (bornes de données disponibles) | identique |
| 12 | POST | `/analytics/export` | spec, `format` (csv ou xlsx), `anonymize = true` | `ANALYTICS_EXPORT_ROLES` et DLP |
| 13 | GET | `/analytics/export/:jobId` | — (statut et lien) | propriétaire du job |
| 14 | GET | `/analytics/export/:jobId/download` | — | propriétaire du job, audit EXPORT |
| 15 | GET | `/analytics/pharmacy/top` | `dimension` (dci, nom, atc), période, service | `ANALYTICS_PHARMACY_ROLES` |
| 16 | GET | `/analytics/lab/turnaround` | `nature`, période | `ANALYTICS_LAB_ROLES` |
| 17 | GET | `/analytics/hospitalization/los` | `groupBy` (diagnosis ou department), période | `ANALYTICS_DEPARTMENT_ROLES` |
| 18 | GET | `/diagnosis-dictionary/search` | `q`, `categorie`, `limit` | `DIAGNOSIS_CATALOG_READ_ROLES` |
| 19 | GET | `/diagnosis-dictionary` | pagination, `categorie`, `includeGlobal` | identique |
| 20 | GET | `/diagnosis-dictionary/:id` | — | identique |
| 21 | POST | `/diagnosis-dictionary` | `CreateDiagnosisDictionaryDto` | `DIAGNOSIS_CATALOG_MANAGE_ROLES` |
| 22 | PATCH | `/diagnosis-dictionary/:id` | `UpdateDiagnosisDictionaryDto` | identique |
| 23 | DELETE | `/diagnosis-dictionary/:id` | désactivation logique | `DIAGNOSIS_CATALOG_DELETE_ROLES` |
| 24 | POST | `/diagnosis-dictionary/:id/utiliser` | — | `DIAGNOSIS_CATALOG_READ_ROLES` |
| 25 | GET | `/clinical-diagnoses` | filtres sur rencontre, patient, statut | `CLINICAL_READ_ROLES` |
| 26 | GET | `/clinical-diagnoses/review` | `status` (AUTO_FUZZY ou UNMAPPED), pagination | `DIAGNOSIS_REVIEW_ROLES` |
| 27 | PATCH | `/clinical-diagnoses/:id/map` | `{ dictionaryId }` | `DIAGNOSIS_REVIEW_ROLES` |
| 28 | PATCH | `/clinical-diagnoses/:id/status` | `{ clinicalStatus }` | `SENIOR_MEDICAL_ROLES` |
| 29 | POST | `/clinical-diagnoses/backfill` | `{ source, dryRun, batchSize }` | `ADMIN_ONLY_ROLES` |
| 30 | GET | `/clinical-diagnoses/backfill/:runId` | — | `ADMIN_ONLY_ROLES` |

**Compatibilité** : les endpoints existants `/stats/*`, `/dashboard/*`, `/examens/stats` et `/pharmacie/stats/*` restent en place au MVP. `/stats/distributions` est réimplémenté sur `v_diagnosis` (aujourd'hui il effectue un regroupement sur texte libre avec nettoyage JavaScript, `stats.service.ts:431-491`) et les anciens endpoints deviennent des adaptateurs vers le moteur analytique, sans rupture de contrat frontend.

---

## Phase 13 — Recherche scientifique

### Modèle de données

**`research_study`**
`id` uuid en PK ; `tenantId` entier NOT NULL ; `code` varchar(50) unique par tenant ; `title` varchar(255) NOT NULL ; `objective` text ; `protocolReference` varchar(255) ; `status` enum DRAFT, SUBMITTED, APPROVED, ACTIVE, CLOSED, REVOKED avec défaut DRAFT ; `specJson` jsonb NOT NULL contenant l'`AnalyticsQuerySpec` **figée** ; `specHash` varchar(64) NOT NULL pour la reproductibilité ; `variablesJson` jsonb ; `deidentificationMode` enum PSEUDONYMIZED ou AGGREGATED_ONLY avec défaut PSEUDONYMIZED ; `minCellSize` smallint défaut 5 ; `createdByMembershipId` uuid ; `submittedAt`, `approvedByMembershipId`, `approvedAt`, `approvalComment` ; `activatedAt`, `closedAt`, `closedByMembershipId` ; `expiresAt` ; `revokedAt`, `revocationReason` ; `createdAt`, `updatedAt`, `deletedAt`.

**`research_study_run`** — une exécution constitue une preuve
`id` uuid ; `studyId` FK ; `tenantId` ; `specHash` ; `executedByMembershipId` ; `executedAt` ; `parameters` jsonb ; `resultSummaryJson` jsonb (comptages et tables, sans données nominatives) ; `rowCount` ; `suppressedCellCount` ; `durationMs` ; `status` enum RUNNING, SUCCESS, FAILED ; `errorMessage`.

**`research_study_export`**
`id` uuid ; `studyId` ; `runId` ; `tenantId` ; `format` enum CSV ou XLSX ; `fileRef` (clé S3 ou R2) ; `fileHash` varchar(64) ; `rowCount` ; `columnCount` ; `pseudonymSaltVersion` ; `containsDirectIdentifiers` booléen **toujours faux** (invariant vérifié) ; `watermarkToken` ; `requestedByMembershipId` ; `purpose` text ; `createdAt` ; `downloadedAt` ; `expiresAt` ; `deletedAt`.

**`research_access_log`** (append-only, chaîne de hachage)
`id` bigserial ; `tenantId` ; `studyId` ; `membershipId` ; `action` enum CREATE_STUDY, SUBMIT, APPROVE, REJECT, RUN, EXPORT, DOWNLOAD, CLOSE, REVOKE, VIEW ; `details` jsonb ; `occurredAt` ; `previousHash`, `currentHash`, `signature`, `chainId`, `isChainStart`. Ce modèle **réutilise le pattern** de `ClinicalContextAuditService.logContextAccess` et celui de `audit_logs`.

### Workflow

```
DRAFT --submit--> SUBMITTED --approve--> APPROVED --activate--> ACTIVE --close--> CLOSED
  ^                  |                      |                     |
  +--reject---------+                      |                     +--revoke--> REVOKED
                                           +-- expire (cron) --> REVOKED
```

- **Rôles** : le créateur déclare l'étude (`RESEARCH_CREATE_STUDY`) ; un approbateur **distinct** la valide (`RESEARCH_APPROVE_STUDY`) — séparation des tâches, le créateur ne peut pas approuver sa propre étude ; seul un statut ACTIVE et non expiré autorise `RUN` et `EXPORT`.
- **Validation** : contrôle automatique de la spec (dimensions fines interdites, `minCellSize` supérieur ou égal à 5, période bornée), contrôle du volume estimé, puis revue humaine de l'objectif et du caractère licite.

### Anonymisation et pseudonymisation

- `PID = base32(HMAC-SHA256(sel de recherche du tenant, patientId))` tronqué à 16 caractères. Le sel est **par tenant et par version** (`pseudonymSaltVersion`), stocké hors base dans un gestionnaire de secrets.
- Suppression systématique : `firstName`, `lastName`, `phone`, `email`, `address`, `emergencyContact*`, `nomClient`, `telephoneClient`, `notes`.
- Dates : décalage déterministe par patient de moins 30 à plus 30 jours pour les exports pseudonymisés ; granularité mois ou année uniquement lorsque `deidentificationMode = AGGREGATED_ONLY`.
- Âge supérieur ou égal à 90 ans regroupé en `90+`.
- k-anonymat : `minCellSize` de l'étude (au minimum 5) ; suppression des cellules faibles et recalcul des marges ; `rowCount` et `suppressedCellCount` enregistrés dans le run.
- **Invariant testé** : un export ne peut pas contenir de colonne identifiante directe ; la liste blanche de colonnes est vérifiée par un test.

### Export et audit

- L'export est généré de manière **asynchrone** (Bull), chiffré sur R2, purgé automatiquement à `expiresAt`, et marqué par le filigrane DLP (`DlpService.generateExportWatermark`).
- Chaque étape (création, soumission, approbation, exécution, export, téléchargement, clôture, révocation) écrit dans `research_access_log` **et** dans `audit_logs` (`AuditResourceType.RESEARCH_STUDY`, `AuditAction.EXPORT`).

---

## Phase 14 — Sécurité

### Intégration (réutilisation stricte, aucune réinvention)

| Brique | Rôle dans le module analytique | Fichier |
|---|---|---|
| `TenantIsolationGuard` | Exige la présence de `request.tenantId` | `src/common/guards/tenant-isolation.guard.ts` |
| `TenantContextService` | `SET LOCAL app.current_tenant_id` dans une transaction | `src/common/tenant/tenant-context.service.ts:109-186` |
| `AccessDecisionService` | Décision centrale ; ajouter `DataClassification.RESEARCH` | `src/security/access-decision.service.ts` (vers la ligne 615) |
| `DepartmentScopeGuard` | `@RequireDepartmentScope()` sur les endpoints par service | `src/staff/guards/department-scope.guard.ts` |
| `applyDepartmentScopeToQuery` | Scoping SQL, avec `1 = 0` si aucun département accessible | `src/staff/utils/department-access.util.ts:174-196` |
| `AuditService.logAsync()` | Journalisation de chaque requête analytique sensible et de chaque export | `src/audit/audit.service.ts:162` |
| `AuditInterceptor` | Global ; couvre déjà EXPORT | `src/audit/audit.interceptor.ts` |
| `DlpService` | **À brancher** : `checkAndTrackExport`, `generateExportWatermark`, `anonymizeForTrainee` | `src/security/dlp/dlp.service.ts` |
| `LegacyCompatibilityService` | Résolution `structureId` (uuid) vers `userId` (entier) | `src/staff/services/legacy-compatibility.service.ts:71-106` |

**Résolution du tenant imposée** :

```
AnalyticsController -> resolveTenant(membership) =
    legacyService.getUserIdFromStructureId(membership.structureId)
```

- Aucun DTO, paramètre de requête ou corps de requête n'expose `tenantId`, `userId` ou `structureId` en écriture de scope.
- Si un client envoie malgré tout un `tenantId`, il est **ignoré** (jamais lu) et un événement de sécurité est journalisé, selon le modèle déjà appliqué dans `audit.controller.ts:117-127`.
- Test obligatoire : `POST /analytics/query` avec `tenantId` à 999 dans le scope doit renvoyer les données du tenant **réel** de l'appelant, jamais celles du 999.
- Le frontend ne doit pas introduire de header de tenant (état actuel confirmé : aucun).

### RLS : activation progressive sans casser l'application

Le problème central : `TenantContextInterceptor` propage `SET LOCAL` **hors transaction**, ce qui est best-effort avec le pooling (`tenant-context.interceptor.ts:23-35` et `:79-85`), et la migration RLS est dans `archive/` (non chargée).

**Séquence en cinq paliers, chacun réversible :**

1. **Préparation (lecture seule)** — exécuter `apply-rls-manual.sql` sur un **environnement de staging** uniquement. Vérifier le rôle `mediqora_app`, les six tables couvertes et les policies `USING` et `WITH CHECK`.
2. **Policies sans contrainte** — créer les policies sur les tables RLS existantes **et** sur les nouvelles (`clinical_diagnosis`, `clinical_complaint`, tables `research_*`) avec `USING (tenantId = current_setting(...))`. Laisser l'application connectée avec son rôle actuel (propriétaire) : **RLS ne s'applique pas au propriétaire**, donc **aucune régression**. Ce palier valide le déploiement des policies.
3. **Consolidation du contexte** — rendre `TenantContextInterceptor` transactionnel sur les chemins analytiques via `runInTenantTransaction()`, et vérifier pendant une période d'observation, grâce au cron `tenant-isolation-monitoring-cron.service.ts`, qu'aucune violation n'est détectée.
4. **Bascule du rôle de connexion** — un **second DataSource en lecture seule** (`AnalyticsDataSource`) utilisant `mediqora_app`, avec RLS actif. Le trafic analytique passe par lui : l'isolation devient une **défense en profondeur** (applicative et base de données) sans aucun impact sur l'OLTP, qui reste sur le rôle actuel.
5. **Extension optionnelle** — `FORCE ROW LEVEL SECURITY` sur les tables critiques, en phase ultérieure, après preuve documentée d'absence de régression.

> Le palier 4 est le point d'équilibre recommandé : il apporte la valeur (isolation au niveau base de données sur l'analytique) sans risquer d'interrompre le SIH.

---

## Phase 15 — Frontend

### Arborescence cible

```
src/features/analytics/
  analyticsApi.ts                    (injectEndpoints : tous les endpoints /analytics/*)
  types.ts                           (AnalyticsQuerySpec, KpiResponse, DistributionResponse, CrosstabResponse, etc.)
  permissions.ts
  index.ts
  pages/
    StatisticsLayout.tsx             (onglets internes et PermissionRoute par onglet)
    GeneralViewPage.tsx              (Vue générale)
    ActivityPage.tsx                 (Activité)
    DiagnosisPage.tsx                (Diagnostics)
    EpidemiologyPage.tsx             (Épidémiologie)
    PharmacyPage.tsx                 (Pharmacie)
    LaboratoryPage.tsx               (Laboratoire)
    HospitalizationPage.tsx          (Hospitalisation)
    ResearchPage.tsx                 (Recherche, masquée si non habilité)
    DiagnosisCurationPage.tsx        (revue des correspondances probables et impossibles)
  components/
    AnalyticsFilterBar.tsx           (période, granularité, blocs population et events)
    PopulationFilterPanel.tsx        (âge, sexe, antécédents, groupe sanguin)
    EventFilterPanel.tsx             (diagnostic, plainte, médicament, examen, service, issue)
    CohortSummaryCard.tsx            (nombre de patients inclus et exclus, avec motif)
    CrossTabTable.tsx                (table de contingence et suppression k-anonymat)
    DistributionTable.tsx            (dimension, n, pourcentage, intervalle de confiance optionnel)
    KpiGrid.tsx                      (réutilise StatCard et EChartsKPICard)
    ChartPanel.tsx                   (enveloppe ECharts avec loading, error, empty)
    SmallCellNotice.tsx              (message « Effectif inférieur à 5 : résultat masqué »)
    ExportButton.tsx                 (job asynchrone et suivi de statut)
  hooks/
    useAnalyticsQuery.ts             (spec vers URL, memo, skip)
    useAnalyticsPermissions.ts
    useExportJob.ts
```

### Réutilisation (vérifiée existante — aucune nouvelle librairie)

| Besoin | Composant existant | Chemin |
|---|---|---|
| Route protégée | `PermissionRoute` avec `permission` ou `anyOf` | `src/components/common/PermissionRoute.tsx` |
| Affichage conditionnel | `Can`, `ProtectedAction`, `PermissionButton` | `src/components/common/Can.tsx` |
| Client HTTP | `apiSlice` RTK Query (authentification, refresh, 403, quota) | `src/api/apiSlice.ts` |
| Filtre de période | `MobilePeriodFilter` et `PeriodFilter` | `src/features/dashboard/components/MobilePeriodFilter.tsx` |
| KPI | `StatCard`, `EChartsKPICard` | `src/features/dashboard/components/` |
| Barres, lignes, multi-séries, comparaison | `EChartsBarChart`, `LineChartComponent`, `EChartsMultiSeries`, `EChartsTrendComparison` | idem |
| Boîte à moustaches, heatmap, nuage de points | `PlotlyBoxPlot`, `PlotlyHeatmap`, `PlotlyScatter`, `PlotlyTimeSeries` | idem (installés, **non utilisés** dans `DashboardPage`) |
| Donut | `DonutChartComponent` | idem |
| Tableau responsive | `ResponsiveTable`, `AdaptiveTable` | `src/design-system/ResponsiveTable/`, `src/components/common/AdaptiveTable.tsx` |
| Tableau avec pagination serveur | modèle `ConsultationsPage.tsx` et `TablePagination` | `src/features/consultations/` |
| Filtres riches (patient, médecin, service) | `ConsultationFilters` (Autocomplete, DatePicker MUI X, chips actifs) | `src/features/consultations/ConsultationFilters.tsx` |
| Autocomplete terminologique | `ClinicalComplaintAutocomplete`, `ClinicalComplaintsField` (debounce 200 ms, `freeSolo`) | `src/features/clinicalCatalog/components/` |
| Catalogue administrable (CRUD et fork) | `ClinicalCatalogueAdminPage.tsx`, **modèle direct** | `src/features/clinicalCatalog/pages/` |
| Devise et formatage des montants | `useCurrency()` et `CurrencySelector` | `src/contexts/CurrencyContext.tsx` |
| Onglets | MUI `Tabs` et `Tab` en ligne (**aucun composant partagé**) | `src/features/examens/ExamensPage.tsx` |
| États de chargement et vides | `CircularProgress`, `Skeleton`, `ResponsiveTable.skeletonRowCount`, messages « Aucune donnée disponible » des composants ECharts et Plotly | existants |
| Error boundary | `ErrorBoundary` (englobe déjà `<Routes>`) | `src/components/ErrorBoundary.tsx` |
| Notifications | `sonner` (`Toaster` monté dans `main.tsx`) | — |
| Export de fichier | `jspdf`, `html2canvas` installés, plus les routes `/print/:type/:id` | `src/pages/PrintPage.tsx` |

**Conclusion sur les bibliothèques** : **aucune nouvelle dépendance graphique**. ECharts (`echarts@6` et `echarts-for-react@3`) couvre les barres, lignes, multi-séries et KPI ; Plotly (`plotly.js-dist-min@3.3` et `react-plotly.js@2.6`) couvre les boîtes à moustaches, heatmaps et nuages de points — déjà installés et déjà découpés dans `vite.config.js` (`plotly-vendor`, `echarts-vendor`). `recharts` est présent mais **cassé en version 3.x** (`BarChartComponent.tsx` documente son remplacement par `EChartsBarChart`) : ne pas l'utiliser.

### Spécification par page

| Page | Permissions | Endpoints | Filtres | Tableaux | Graphiques | États | Export |
|---|---|---|---|---|---|---|---|
| **Vue générale** | `STATISTICS_ACCESS` | `/analytics/kpi`, `/analytics/periods`, `/analytics/distributions/:dimension` | période, granularité, service si scopé | 4 à 6 `StatCard`, table « activité par service » limitée à 10 lignes | `EChartsKPICard` x4, `EChartsBarChart` par service, `EChartsTrendComparison` contre période précédente | `CircularProgress` centré ; `Alert severity="error"` avec bouton Réessayer ; état vide « Aucune donnée sur la période » | PDF (rapport de direction) |
| **Activité** | `STATISTICS_ACCESS`, plus `FINANCE_VIEW` pour le volet financier | `/analytics/kpi`, `/analytics/timeseries`, `/analytics/distributions` | période, granularité, service, praticien, type de rencontre | activité par praticien paginée côté serveur, répartition par tranche d'âge | `EChartsMultiSeries` (consultations, hospitalisations, examens), `PlotlyHeatmap` service croisé mois | identiques | CSV et XLSX |
| **Diagnostics** | `STATISTICS_ACCESS` | `/analytics/distributions`, `/analytics/crosstab`, `/analytics/timeseries/diagnosis`, `/analytics/catalog/diagnoses` | période, diagnostic via autocomplete du dictionnaire, rôle, certitude, statut clinique, âge, sexe, service, `includeUnmapped` | top diagnostics (n, pourcentage, cumul), table de contingence diagnostic croisé âge | `EChartsBarChart` horizontal top 15, `PlotlyHeatmap` diagnostic croisé âge, `EChartsMultiSeries` évolution des 5 principaux | `SmallCellNotice` affiché dès qu'une cellule est sous le seuil | CSV agrégé |
| **Épidémiologie** | `STATISTICS_ACCESS` | `/analytics/timeseries`, `/analytics/timeseries/diagnosis`, `/analytics/crosstab` | période longue (12 mois minimum), pathologies en multi-sélection, granularité, âge, sexe | évolution mensuelle par pathologie, comparaison N contre N-1 | `EChartsMultiSeries` multi-pathologies, `PlotlyHeatmap` temps croisé pathologie, `EChartsTrendComparison`, pyramide des âges | avertissement explicite si l'historique est inférieur à 12 mois (« détection de tendance non fiable ») | CSV **agrégé uniquement** |
| **Pharmacie** | `STATISTICS_PHARMACY` | `/analytics/pharmacy/top`, `/analytics/distributions` (medicament), `/analytics/timeseries` | période, DCI, nom, classe ATC, service, origine interne ou externe | top DCI, top médicaments, top classes ATC, consommation par service | `EChartsBarChart`, treemap via `series.type = 'treemap'`, `EChartsMultiSeries` d'évolution | identiques | XLSX |
| **Laboratoire** | `STATISTICS_LAB` | `/analytics/lab/turnaround`, `/analytics/distributions` (exam), `/analytics/kpi` | période, type (labo ou imagerie), nature, statut, priorité, `onlyAbnormal` | volume par examen, délais moyen et médian, taux d'anomalie | `EChartsBarChart` volume, `LineChartComponent` délais, `PlotlyHeatmap` examen croisé service | identiques | CSV agrégé |
| **Hospitalisation** | `STATISTICS_ACCESS` et `@RequireDepartmentScope()` | `/analytics/hospitalization/los`, `/analytics/kpi`, `/analytics/crosstab` | période, service, statut, type de sortie, DMS minimum et maximum | DMS par service, DMS par pathologie, mortalité, transferts, réadmissions | `EChartsBarChart` DMS, `PlotlyBoxPlot` DMS par pathologie (**usage principal de Plotly**), `EChartsMultiSeries` admissions contre sorties | identiques | XLSX |
| **Recherche** | `RESEARCH_ACCESS` (masquée sinon) | `/research/studies`, `/research/studies/:id/run`, `/research/studies/:id/export` | spec d'étude figée | cohorte avec inclus et exclus et motif, table descriptive | graphiques descriptifs uniquement | `CohortSummaryCard` avec flux de sélection ; erreur explicite si la spec est invalide | **pseudonymisé**, asynchrone, tracé |
| **Curation** | `DIAGNOSIS_REVIEW` | `/clinical-diagnoses/review`, `/clinical-diagnoses/:id/map`, `/diagnosis-dictionary/search` | statut (AUTO_FUZZY ou UNMAPPED), source, période | file de revue paginée (texte d'origine, candidat, confiance, action) | aucun | état vide « Aucune correspondance en attente » | — |

### Enregistrement des routes et permissions

1. `src/App.tsx` : ajouter un `React.lazy` et une route `/statistiques` enveloppée dans `<PermissionRoute permission="STATISTICS_ACCESS" />`, avec ses sous-routes ; `/recherche` sous `permission="RESEARCH_ACCESS"`.
2. `src/hooks/useNavigationItems.tsx` : ajouter l'entrée « Statistiques » avec ses sous-entrées, filtrées par `hasAccess`, et déclarer les préchargeurs dans `routePreloaders`.
3. `src/permissions/access.ts` : ajouter les clés `AccessPermission` — `STATISTICS_ACCESS`, `STATISTICS_EXPORT`, `STATISTICS_PHARMACY`, `STATISTICS_LAB`, `STATISTICS_EPIDEMIOLOGY`, `DIAGNOSIS_CATALOG_MANAGE`, `DIAGNOSIS_REVIEW`, `RESEARCH_ACCESS`, `RESEARCH_APPROVE` — ainsi que leurs règles dans `ACCESS_RULES`. Le mapping `CAPABILITY_TO_ACCESS_KEYS` recevra les capabilities backend (`ANALYTICS_VIEW_AGGREGATE` vers `STATISTICS_ACCESS`, etc.).
4. **Ne pas** utiliser `src/app/routes.tsx` : ce fichier est un catalogue mort, non importé.
5. **Aucun header de tenant** : le frontend continue de transmettre uniquement `Authorization`, `X-Device-Fingerprint` et `X-Session-ID`. Un test de non-régression doit échouer si un `X-Tenant-Id` ou `X-Structure-Id` apparaît.
6. États obligatoires par page : `isLoading` avec squelette ; `isError` en distinguant **403** (message « accès non autorisé », sans retry automatique, cohérent avec `looksLikePermissionIssue`) et **500** (bouton Réessayer) ; `isEmpty` avec message explicite « Aucune donnée pour ces filtres » et bouton de réinitialisation ; `isSuppressed` avec `SmallCellNotice`.

---

## Phase 16 — Performance

### Volumes de référence et requêtes à risque

| Requête | Risque | Mitigation |
|---|---|---|
| `COUNT(*)` sur `consultation` filtré par `userId` et dates | Moyen | Index `(userId, createdAt)`, déjà présent |
| Regroupement sur `hypotheseDiagnostique` (implémentation actuelle) | **Élevé** (texte libre, cardinalité explosive, nettoyage JavaScript) | Remplacé par `v_diagnosis` et l'index `clinical_diagnosis(cim10Code, diagnosedAt)` |
| Diagnostic croisé âge sur 100 000 consultations | Élevé | Index `(tenantId, cim10Code, diagnosedAt)`, cache, période obligatoire |
| Diagnostic croisé médicament | **Très élevé** (deux faits multi-lignes) | **Interdit en jointure** : `EXISTS` et CTE de cohorte ; jamais de `SUM` mixte |
| DMS par pathologie (hospitalisation croisée diagnostic croisé service) | Élevé | Index `hospitalization(userId, departmentId, admissionDate)` et `clinical_diagnosis(hospitalizationId)` |
| Examens prescrits par diagnostic | Élevé | Index `examens(userId, datePrescription)` et `examens(indicationDiagnosisId)` |
| `getOverviewStats` (jusqu'à 8 requêtes de comptage) | Moyen | Remplacé par une seule passe sur les rollups (palier 2) |
| Agrégation en mémoire JavaScript (modèle `owner-control.getAnalyticsByHospital`, `nurse-reporting`) | **Élevé** | **Ne pas reproduire** : tout agrégat part en SQL |
| `getStatsAssurances` (sous-requête corrélée par ligne) | Élevé | Hors périmètre analytique ; ne pas recopier ce pattern |

### Index à créer

**Existants à conserver** : `consultation(userId, createdAt)`, `consultation(userId, departmentId, createdAt)`, `examens(patientId, createdAt)`, `examens(consultationId, type)`, `nurse_observations(patientId, dateTime)`, les cinq index de `ordonnance`, et les index de `facture` basés sur `userId`.

**À ajouter** :
- `hospitalization(userId, departmentId, admissionDate)` et `(userId, status, dischargeDate)` — `(userId, admissionDate)` existe déjà
- `examens(userId, datePrescription)`, `(userId, nature, datePrescription)`, `(userId, dateRealisation)`, `(indicationDiagnosisId)`, `(departmentId, datePrescription)`
- `ordonnance(patientId, createdAt)` — `(userId, createdAt)` existe déjà
- `dispensation(userId, dateDispensation)`, `ligne_dispensation(lot_medicament_id)`
- `patient(userId, dateOfBirth)`, `patient(userId, gender)`
- `acte_chirurgical(userId, dateOperation)`, `(patientId, dateOperation)` — **aucun index aujourd'hui**
- `catalogue_examen(userId, isActive)` et index unique partiel `(userId, code)` avec `WHERE "userId" IS NOT NULL`
- Les 10 index de `clinical_diagnosis` (Phase 3) et les 6 index de `clinical_complaint` (Phase 7)
- Index GIN trigram sur `diagnosis_dictionary.searchIndex` et déjà présent sur `catalogue_plainte.search_index`
- Index GIN `jsonb_path_ops` **uniquement si** l'extraction en vue s'avère insuffisante : `consultation` sur `signesVitaux` et `examens` sur `resultatsStructures`. À éviter par défaut, car les vues doivent absorber l'extraction.

### Stratégie par palier

| Palier | Mesure | Déclencheur |
|---|---|---|
| 1 (MVP) | Vues simples, index ci-dessus, cache à TTL court, `statement_timeout` de 10 s | immédiat |
| 2 | `analytics_daily_metric(tenantId, date, metricCode, dimensionHash, value)` avec cron nocturne incrémental (modèle `@nestjs/schedule` déjà utilisé) | plus de 500 000 lignes de faits ou p95 supérieur à 2 s |
| 3 | Vues **matérialisées** `mv_patient_dim` et `mv_activity_by_department`, rafraîchies en `CONCURRENTLY` | dashboards direction et épidémiologie lents malgré le cache |
| 4 | **Réplica PostgreSQL en lecture seule** via un `AnalyticsDataSource` dédié (même logique que le palier 4 RLS) | dès que les requêtes analytiques concurrencent l'OLTP |
| 5 | Exports et rapports intégralement asynchrones via Bull (module `queue` existant) | premier export de plus de 5 000 lignes |
| 6 | Entrepôt colonnaire (PostgreSQL dédié, DuckDB sur Parquet R2) | **non recommandé maintenant** ; uniquement en contexte multi-tenant volumineux avec besoin d'analyses ad hoc massives |

**Aucun data warehouse au MVP.** Règle : le contrat `AnalyticsQuerySpec` et les vues ne changent pas entre les paliers ; seul le moteur d'exécution évolue. Chaque palier est activable et réversible indépendamment.

**Cache** : clé `analytics:v1:tenant:{tenantId}:spec:{sha256(spec)}:ver:{cacheVersion}`. TTL de 60 s pour le détail, 300 s pour les agrégats, 3 600 s pour les référentiels. Invalidation **par événement** (`consultation.validated`, `hospitalization.discharged`, `examen.validated`, `ordonnance.created`), surtout pas par liste de clés énumérée comme dans `dashboard-cache.service.ts:36-76`.

**Requêtes asynchrones** : export de plus de 1 000 lignes, rapport PDF et exécutions de recherche passent par Bull, jamais en HTTP synchrone.

---

## Phase 17 — Plan d'implémentation

Chaque étape est autonome, testable et réversible.

| # | Étape | Fichiers créés | Fichiers modifiés | Migrations | Tests | Risques | Rollback |
|---|---|---|---|---|---|---|---|
| 1 | **DiagnosisDictionary** | `src/diagnosis/**` (6 fichiers et DTOs) et `diagnosis-dictionary.seed.ts` | `app.module.ts`, `role-groups.ts`, `audit.entity.ts` | `CreateDiagnosisDictionary` | `diagnosis-dictionary.service.spec.ts`, `diagnosis-dictionary.permissions.spec.ts`, seed idempotent | Qualité du seed initial ; `pg_trgm` indisponible | `down()` supprime la table si vide ; désenregistrer le module |
| 2 | **ClinicalDiagnosis** (modèle et service, sans branchement) | entité, service, `diagnosis-normalizer.service.ts`, module, DTOs | `app.module.ts`, `audit.entity.ts` | `CreateClinicalDiagnosis` | `clinical-diagnosis.service.spec.ts` (versioning append-only), `diagnosis-normalizer.spec.ts` (corpus figé), test de concurrence | Mauvais supersede entraînant un double comptage ; normalizer trop permissif | `down()` supprime la table si vide ; le module n'étant branché à rien, aucun impact applicatif |
| 3 | **Backfill** (script et file de revue) | `clinical-diagnosis-backfill.service.ts`, `src/analytics/scripts/backfill-diagnoses.ts`, controller de revue | `clinical-diagnosis.module.ts` | aucune (la table existe) | `backfill.spec.ts` sur jeux d'entrée et sorties attendues, test de rollback par `backfillRunId` | Pollution des statistiques par des correspondances probables mal classées ; durée d'exécution | Suppression par `backfillRunId` ; les originaux ne sont jamais touchés |
| 4 | **Intégration consultation** | `DiagnosisInputDto`, `DiagnosisAutocomplete` (frontend, plus tard) | `create-consultation.dto.ts`, `valider-consultation.dto.ts`, `consultation.service.ts` (3 points), `consultation.module.ts` | aucune | `consultation.service.spec.ts`, `consultation-billing.integration.spec.ts` (non-régression de la facturation) | **Cycle de dépendances Nest** ; écriture hors transaction | Feature flag `CLINICAL_DIAGNOSIS_ENABLED` désactivé par défaut ; retirer l'appel restaure le comportement identique |
| 5 | **Intégration hospitalisation et suivi** | — | `create-hospitalization.dto.ts`, `discharge-hospitalization.dto.ts`, `create-followup.dto.ts`, `hospitalization.service.ts` (3 points), `followup.service.ts` (2 points), module | aucune | `hospitalization.service.spec.ts`, `followup.service.spec.ts` | Perte du versioning si le lien `hospitalizationId` est mal posé | Même feature flag |
| 6 | **Normalisation des plaintes** | `src/clinical-complaint/**` | `catalogue-plainte.entity.ts` (`nature`), `create-consultation.dto.ts` (`plaintes?`), `consultation.service.ts` | `AddNatureToCataloguePlainte` (défaut PLAINTE), `CreateClinicalComplaint` | specs service et permissions, backfill des plaintes | Migration de `nature` sur 51 lignes système | `down()` ; `nature` peut redevenir nullable |
| 7 | **Vues analytiques et index** | 4 migrations | `examens.entity.ts`, `catalogue-examen.entity.ts`, `medicament.entity.ts`, `medicament.dto.ts` | `CreateAnalyticsSchemaAndViews`, `AddAnalyticsIndexes`, `AddExamDepartmentAndIndication`, `AddMedicamentAtcCode` | Scripts de contrôle d'intégrité par vue ; cohérence `v_encounter` contre `calculeNombreJoursHospitalisation` | **Ordre des migrations** (voir 1.1) ; duplication multi-sources dans `v_vital_sign` | `DROP VIEW IF EXISTS` ; les colonnes ajoutées sont nullable, donc supprimables sans perte |
| 8 | **AnalyticsQueryService** | `src/analytics/**` (query, cache, catalog, export, DTOs, controllers, module) | `app.module.ts`, `role-groups.ts`, `membership-capability.entity.ts`, `access-decision.service.ts`, `security.module.ts` | `AddAnalyticsCapabilities`, `AddAuditResourceTypes`, `AddResearchClassification` | `analytics-query.spec.ts` (SQL généré, cohorte contre measure), `analytics-cache.spec.ts`, test « tenant jamais fourni par le client » | Faille de scoping entraînant une fuite inter-tenant ; requêtes coûteuses | Désenregistrer le module ; les vues et index restent inertes |
| 9 | **Statistics API** | — (controllers de l'étape 8) | `dashboard/stats.service.ts` (déléguer les distributions diagnostic) | — | `stats.service.spec.ts` adapté, tests de contrat des endpoints | Rupture de contrat frontend | Conserver l'ancien `/stats/distributions` en parallèle comme adaptateur |
| 10 | **Frontend Statistiques** | `src/features/analytics/**` | `App.tsx`, `useNavigationItems.tsx`, `permissions/access.ts`, `apiSlice.ts` (tags) | — | Tests de rendu, `useAnalyticsQuery`, test d'absence de header de tenant | Écran surchargé ; régression de performance du bundle | Feature flag d'accès ; suppression de l'entrée de navigation |
| 11 | **Module Recherche** | `src/research/**` et 4 entités | `app.module.ts`, `role-groups.ts`, `access-decision.service.ts` | `CreateResearchTables` | Tests de workflow, invariant `containsDirectIdentifiers` à faux, chaîne d'audit, k-anonymat | **Fuite de données pseudonymisées**, le risque le plus grave | Module non enregistré ; tables supprimables, aucune donnée OLTP affectée |
| 12 | **Palier performance** (rollups, vues matérialisées, réplica) | `analytics-daily-metric.entity.ts`, migrations de vues matérialisées, `AnalyticsDataSource` | `analytics.module.ts` | `CreateAnalyticsRollups`, `CreateMaterializedViews` | Tests de rafraîchissement et de cohérence entre rollup et calcul direct | Dérive entre rollup et source | Conserver le calcul direct en repli derrière un flag |

**Ordre imposé** : 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12. Les étapes 4 et 5 sont activables indépendamment ; l'étape 8 dépend de 1 à 3 (sinon `v_diagnosis` n'est pas exploitable) ; l'étape 10 dépend de 8 et 9 ; l'étape 11 dépend de 10.

**Point de non-retour** : aucun. Chaque étape est protégée par un feature flag (`CLINICAL_DIAGNOSIS_ENABLED`, `ANALYTICS_ENABLED`, `ANALYTICS_ROLLUPS_ENABLED`, `RESEARCH_ENABLED`), sur le modèle de `FeatureFlagsService` déjà existant.

---

## Livrable A — Architecture finale

```
+-------------------------------------------------------------------------+
|  DONNÉES OPÉRATIONNELLES (OLTP, inchangées)                             |
|  patient, consultation, hospitalization et followup, examens            |
|  ordonnance, dispensation et medicament, acte_chirurgical               |
|  dossier_medical, catalogue_plainte, catalogue_examen                   |
|  -> conservées intégralement, jamais réécrites par l'analytique         |
+-----------------------------------+-------------------------------------+
                                    | saisie clinique (Phases 5 à 9)
                                    v
+-------------------------------------------------------------------------+
|  NORMALISATION                                                          |
|  diagnosis_dictionary (hybride global + tenant)                         |
|  clinical_diagnosis (versioning append-only, certainty, clinicalStatus) |
|  clinical_complaint (PLAINTE, SYMPTOME, SIGNE ; jamais confondus)       |
|  + origin (texte brut) systématiquement conservé                        |
+-----------------------------------+-------------------------------------+
                                    | schéma analytics (vues SQL)
                                    v
+-------------------------------------------------------------------------+
|  COUCHE ANALYTIQUE                                                      |
|  v_encounter, v_diagnosis, v_prescription_line, v_exam                  |
|  v_exam_result, v_vital_sign                                            |
|  (schéma analytics, tenant_id explicite, vues remplaçables)             |
+-----------------------------------+-------------------------------------+
                                    | AnalyticsQuerySpec, cohortes, EXISTS
                                    v
+-------------------------------------------------------------------------+
|  MOTEUR ANALYTICS                                                       |
|  AnalyticsQueryService (SQL paramétré, whitelist, CTE cohort_patients)  |
|  AnalyticsCache, AnalyticsCatalog, k-anonymat, DLP                      |
|  Guards : TenantIsolation, DepartmentScope, RoleBased, AccessDecision   |
|  Audit : AuditService.logAsync (READ et EXPORT)                         |
+----------+----------------+-------------------------------------------+
           |                |                              |
           v                v                              v
  +----------------+ +------------------+ +-------------------------------+
  | Statistiques   | | Épidémiologie    | | Recherche                     |
  | KPI, distrib.  | | séries, tendance | | ResearchStudy, Run, Export,   |
  | croisements    | | et alertes       | | AccessLog                     |
  | 5 dashboards   | |                  | | pseudonymisation et k-anonymat|
  |                | |                  | | export asynchrone audité      |
  +----------------+ +------------------+ +-------------------------------+
           |                |                              |
           v                v                              v
  Dashboard direction, médical, pharmacie, laboratoire, hospitalisation, recherche
```

---

## Livrable B — Liste exacte des migrations

Toutes en **14 chiffres** (YYYYMMDDHHmmss), avec `name` égal au nom de classe et un `down()` fourni.

1. `<ts>-CreateDiagnosisDictionary` — extension `pg_trgm` si absente, table, 5 index, FK vers `user`
2. `<ts>-CreateClinicalDiagnosis` — types enum (`encounter_type`, `diagnosis_role`, `diagnosis_certainty`, `clinical_status`, `record_status`, `mapping_status`, `criticality`), table, 10 index, 4 clés étrangères, garde d'idempotence
3. `<ts>-AddNatureToCataloguePlainte` — colonne `nature` (enum) avec défaut PLAINTE, backfill des 51 entrées système, index `(nature, is_active)`
4. `<ts>-CreateClinicalComplaint` — enums, table, 6 index, clés étrangères
5. `<ts>-AddExamDepartmentAndIndication` — `examens.departmentId` (nullable, FK `department`), `examens.indicationDiagnosisId` (nullable, FK `clinical_diagnosis`), `catalogue_examen.loincCode`, `examens.loincCode`, plus index
6. `<ts>-AddMedicamentAtcCode` — `medicament.atcCode`, `medicament.atcClass`, index `(atcCode)`
7. `<ts>-CreateAnalyticsSchemaAndViews` — `CREATE SCHEMA analytics` et les 6 vues
8. `<ts>-AddAnalyticsIndexes` — index listés en Phase 16, sur les tables de base uniquement, **jamais sur les vues**
9. `<ts>-AddAnalyticsCapabilities` — `ALTER TYPE membership_capability_capability_enum ADD VALUE IF NOT EXISTS ...`, selon le modèle `20260730020000-AddMissingStaffRolesToEnum.ts`
10. `<ts>-AddAuditResourceTypes` — ajout des valeurs `CLINICAL_DIAGNOSIS`, `CLINICAL_COMPLAINT`, `RESEARCH_STUDY` (bloc `DO` avec vérification `pg_enum`)
11. `<ts>-CreateResearchTables` — 4 tables, enums, index, chaîne d'audit
12. `<ts>-CreateAnalyticsRollups` — `analytics_daily_metric` et index (palier performance)
13. `<ts>-CreateMaterializedViews` — `mv_patient_dim`, `mv_activity_by_department`, index uniques pour permettre `REFRESH CONCURRENTLY` (palier performance)

**Compatibilité ascendante uniquement** : aucune migration ne supprime, ne renomme ni n'altère une colonne existante. Toutes les colonnes ajoutées sont `nullable` ou pourvues d'un `default`.

---

## Livrable C — Liste exacte des nouveaux modules

| Module | Contenu | Dépendances |
|---|---|---|
| `DiagnosisModule` (`src/diagnosis/`) | `DiagnosisDictionary`, service, controller, seed | `StaffModule`, `SecurityModule`, `AuditModule` |
| `ClinicalDiagnosisModule` (`src/clinical-diagnosis/`) | `ClinicalDiagnosis`, normalizer, backfill, controller | `DiagnosisModule`, `AuditModule`, `CommonModule`, forwardRef vers Consultation, Hospitalization et Examens |
| `ClinicalComplaintModule` (`src/clinical-complaint/`) | `ClinicalComplaint` | `CataloguePlainteModule`, `AuditModule` |
| `AnalyticsModule` (`src/analytics/`) | services query, cache, catalog, export, 3 controllers, CLI de backfill | `ClinicalDiagnosisModule`, `AuditModule`, `SecurityModule`, `StaffModule`, `RedisCacheModule`, `QueueModule` |
| `ResearchModule` (`src/research/`, étape 11) | 4 entités, services, controller | `AnalyticsModule`, `AuditModule`, `SecurityModule`, `CloudflareR2Module` |

---

## Livrable D — Liste exacte des nouveaux endpoints

**Diagnostics et référentiel (30 endpoints détaillés en Phase 12)**
`GET /api/diagnosis-dictionary/search`, `GET /api/diagnosis-dictionary`, `GET /api/diagnosis-dictionary/:id`, `POST /api/diagnosis-dictionary`, `PATCH /api/diagnosis-dictionary/:id`, `DELETE /api/diagnosis-dictionary/:id`, `POST /api/diagnosis-dictionary/:id/utiliser`
`GET /api/clinical-diagnoses`, `GET /api/clinical-diagnoses/review`, `PATCH /api/clinical-diagnoses/:id/map`, `PATCH /api/clinical-diagnoses/:id/status`, `POST /api/clinical-diagnoses/backfill`, `GET /api/clinical-diagnoses/backfill/:runId`
`GET /api/clinical-complaints`, `POST /api/clinical-complaints`, `PATCH /api/clinical-complaints/:id`, `GET /api/clinical-complaints/review`, `PATCH /api/clinical-complaints/:id/map`

**Analytique**
`GET /api/analytics/kpi`, `GET /api/analytics/distributions`, `GET /api/analytics/distributions/:dimension`, `GET /api/analytics/crosstab`, `GET /api/analytics/crosstab/complaint-diagnosis`, `GET /api/analytics/crosstab/antecedent-diagnosis`, `GET /api/analytics/timeseries`, `GET /api/analytics/timeseries/diagnosis`, `POST /api/analytics/query`, `GET /api/analytics/catalog/departments`, `/practitioners`, `/diagnoses`, `/medicaments`, `/exams`, `GET /api/analytics/periods`, `POST /api/analytics/export`, `GET /api/analytics/export/:jobId`, `GET /api/analytics/export/:jobId/download`, `GET /api/analytics/pharmacy/top`, `GET /api/analytics/lab/turnaround`, `GET /api/analytics/hospitalization/los`

**Recherche (étape 11)**
`POST /api/research/studies`, `GET /api/research/studies`, `GET /api/research/studies/:id`, `PATCH /api/research/studies/:id`, `POST /api/research/studies/:id/submit`, `POST /api/research/studies/:id/approve`, `POST /api/research/studies/:id/reject`, `POST /api/research/studies/:id/activate`, `POST /api/research/studies/:id/run`, `GET /api/research/studies/:id/runs`, `POST /api/research/studies/:id/export`, `GET /api/research/studies/:id/exports`, `GET /api/research/exports/:id/download`, `POST /api/research/studies/:id/close`, `POST /api/research/studies/:id/revoke`

---

## Livrable E — Liste exacte des nouvelles permissions

### Groupes de rôles (dans `role-groups.ts`)

| Groupe | Composition |
|---|---|
| `DIAGNOSIS_CATALOG_READ_ROLES` | `CLINICAL_READ_ROLES` |
| `DIAGNOSIS_CATALOG_MANAGE_ROLES` | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `MEDECIN_CHEF_SERVICE`, `MEDECIN_SUPERVISEUR` |
| `DIAGNOSIS_CATALOG_DELETE_ROLES` | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| `DIAGNOSIS_REVIEW_ROLES` | `SUPER_ADMIN`, `MEDECIN_DIRECTEUR`, `MEDECIN_CHEF_SERVICE`, `MEDECIN_SUPERVISEUR`, `INFORMATICIEN` |
| `ANALYTICS_GLOBAL_ROLES` | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR`, `COMPTABLE` |
| `ANALYTICS_DEPARTMENT_ROLES` | `ANALYTICS_GLOBAL_ROLES` plus `MEDECIN_CHEF_SERVICE`, `MEDECIN_SUPERVISEUR`, `ADMIN_LABO_IMAGERIE` |
| `ANALYTICS_PHARMACY_ROLES` | `ANALYTICS_GLOBAL_ROLES` plus `PHARMACIEN`, `ADMIN_PHARMACIE` |
| `ANALYTICS_LAB_ROLES` | `ANALYTICS_GLOBAL_ROLES` plus `LABORANTIN`, `ADMIN_LABO_IMAGERIE`, `TECHNICIEN_LABO`, `TECHNICIEN_IMAGERIE` |
| `ANALYTICS_EXPORT_ROLES` | `ANALYTICS_GLOBAL_ROLES` (**strict** : un export sort du périmètre) |
| `RESEARCH_CREATE_ROLES` | `ANALYTICS_GLOBAL_ROLES` plus `MEDECIN_CHEF_SERVICE`, `MEDECIN_SUPERVISEUR` |
| `RESEARCH_APPROVE_ROLES` | `SUPER_ADMIN`, `MEDECIN_DIRECTEUR` (**séparation des tâches**) |
| `RESEARCH_EXPORT_ROLES` | `SUPER_ADMIN`, `MEDECIN_DIRECTEUR` |

### Capabilities (nouvelle tranche dans `Capability`)

`ANALYTICS_VIEW_AGGREGATE`, `ANALYTICS_VIEW_FINANCIAL`, `ANALYTICS_EXPLORE_DETAIL`, `ANALYTICS_EXPORT_AGGREGATED`, `DIAGNOSIS_REVIEW`, `RESEARCH_CREATE_STUDY`, `RESEARCH_APPROVE_STUDY`, `RESEARCH_RUN_STUDY`, `RESEARCH_EXPORT_PSEUDONYMIZED`, `ATC_MAPPING_APPROVE`.

### Côté frontend (`access.ts`)

`STATISTICS_ACCESS`, `STATISTICS_EXPORT`, `STATISTICS_PHARMACY`, `STATISTICS_LAB`, `STATISTICS_EPIDEMIOLOGY`, `DIAGNOSIS_CATALOG_MANAGE`, `DIAGNOSIS_REVIEW`, `RESEARCH_ACCESS`, `RESEARCH_APPROVE`.

---

## Livrable F — Liste exacte des tests

**Tests unitaires (co-localisés dans `src/`, exécutés par `npm test`)**

- `diagnosis-dictionary.service.spec.ts` — seed idempotent, recherche trigram, isolation tenant, fork copy-on-write, `recordUsage`, unicité locale et globale
- `diagnosis-dictionary.permissions.spec.ts` — matrice des trois groupes
- `diagnosis-normalizer.spec.ts` — **corpus figé** de plus de 200 chaînes réelles avec attendus certain, probable, impossible ; accents, casse, abréviations, qualificatifs (« probable », point d'interrogation), diagnostics multiples
- `clinical-diagnosis.service.spec.ts` — append-only, chaîne `supersedes`, `versionGroupId`, règles de supersede, idempotence (garde unique), `clinicalStatus = RESOLVED`
- `clinical-diagnosis.concurrency.spec.ts` — 100 écritures concurrentes sur la même rencontre, sur le modèle de `clinical-context-concurrency.spec.ts`
- `clinical-diagnosis-backfill.spec.ts` — 8 sources multipliées par 3 classes, `dry-run`, rollback par `backfillRunId`, absence de modification des sources
- `clinical-diagnosis.permissions.spec.ts` et `clinical-complaint.service.spec.ts`
- `analytics-query.spec.ts` — **génération SQL** : cohorte contre measure, `EXISTS` et jamais de `JOIN` multi-faits, scoping tenant, scoping département (tableau vide donnant `1 = 0`), whitelist des dimensions, paramètres liés
- `analytics-query.security.spec.ts` — **`tenantId` fourni par le client ignoré**, `departmentIds` hors périmètre refusés, tentative d'injection sur `dimension` ou `metric` refusée
- `analytics-cache.spec.ts` — clé tenant, hash et version ; invalidation par événement
- `analytics-export.spec.ts` — k-anonymat (`minCellSize`), suppression des colonnes identifiantes, filigrane
- `analytics-kpi.spec.ts`, `analytics-distributions.spec.ts`, `analytics-crosstab.spec.ts`, `analytics-timeseries.spec.ts` — contrat de réponse
- `research-study.service.spec.ts` — workflow complet, transition interdite, créateur différent de l'approbateur, expiration
- `research-pseudonymization.spec.ts` — déterminisme du PID, stabilité du sel par version, invariant `containsDirectIdentifiers` à faux, décalage des dates
- `research-audit-chain.spec.ts` — chaîne de hachage et vérification d'intégrité

**Tests adaptés (non-régression)**

`consultation.service.spec.ts`, `consultation-billing.integration.spec.ts`, `hospitalization.service.spec.ts`, `followup.service.spec.ts`, `examens.service.spec.ts`, `statistique.service.spec.ts`, `stats.service.spec.ts`, `dashboard.permissions.spec.ts`.

**Tests d'intégration (`test/integration/`)**

`analytics-tenant-isolation.integration.spec.ts` (deux tenants, preuve d'absence de fuite sur les six vues), `clinical-diagnosis-backfill.integration.spec.ts`, `analytics-views-integrity.integration.spec.ts`.

**Tests de performance (`test/performance/`)**

Agrégat simple sous 300 ms, croisement diagnostic croisé âge sous 1,5 s à cache froid, DMS par pathologie sous 1 s sur un jeu synthétique de 10 000 patients, 100 000 consultations et 50 000 hospitalisations.

**Tests frontend**

Rendu de chaque page, `useAnalyticsQuery`, états loading, error, empty et suppressed, absence de header de tenant.

---

## Livrable G — Ordre recommandé d'implémentation

```
1  DiagnosisDictionary          socle terminologique
2  ClinicalDiagnosis            modèle et service, non branché
3  Backfill et file de revue    les données historiques deviennent exploitables
4  Intégration Consultation     début de la saisie structurée au quotidien
5  Intégration Hospitalisation  versioning, complications, sortie
6  Normalisation des plaintes   plaintes et symptômes séparés
7  Vues analytiques et index    socle de lecture
8  AnalyticsQueryService        moteur, sécurité, cache, export
9  Statistics API               endpoints et remplacement des stats existantes
10 Frontend Statistiques        5 dashboards et curation
11 Module Recherche             études déclarées, pseudonymisées, auditées
12 Performance                  rollups, vues matérialisées, réplica, à la demande
```

**Justification de l'ordre** : l'étape 3 ne sert à rien sans 1 et 2 ; l'étape 4 sans 2 ; l'étape 8 ne peut pas produire de statistiques diagnostiques fiables sans 1 à 3 ; livrer 8 avant 4 donnerait des statistiques sur les seules données historiques, utile mais non durable ; l'étape 11 dépend de 8 ; l'étape 12 ne se déclenche que sur preuve de lenteur.

---

## Périmètre : implémentable / nécessite modèle / hors périmètre

### Ce que nous pouvons implémenter maintenant

Données présentes, aucun modèle à changer :

- Nombre de consultations, hospitalisations, examens, ordonnances et dispensations par période, service et praticien.
- Démographie : âge, tranches d'âge, sexe, groupe sanguin, nouveaux contre récurrents.
- Distribution par motif, normalisée via `catalogue_plainte`, déjà en place.
- Examens les plus prescrits (`nature`, 138 valeurs déjà structurées), délais prescription vers réalisation vers résultat, taux d'anomalie (`statutBiologique`), activité par type.
- Pharmacie : top médicaments, top DCI, consommation par service, coût, ruptures, péremptions, observance prescrit contre délivré.
- Hospitalisation : volumes, DMS dérivée de `admissionDate` et `dischargeDate`, motifs d'admission, mortalité (`dischargeType = DECEASED`), transferts, sorties contre avis, occupation avec la capacité existante.
- Qualité : taux de validation, temps d'attente, no-show, abandons, incidents infirmiers.
- Activité chirurgicale, obstétrique et néonatale (APGAR, poids de naissance, mode d'accouchement) — **à condition d'ajouter les index**.
- Tous les dashboards Activité, Pharmacie (partiel), Laboratoire et Hospitalisation (volumes et DMS) **sans dépendre de la codification diagnostique**.
- Sécurité, audit, DLP, cache et isolation tenant : **réutilisables intégralement dès maintenant**.

### Ce qui nécessite une modification du modèle de données

| Modification | Migration | Étape |
|---|---|---|
| `diagnosis_dictionary` | 1 | 1 |
| `clinical_diagnosis` | 2 | 2 |
| `catalogue_plainte.nature` | 3 | 6 |
| `clinical_complaint` | 4 | 6 |
| `examens.departmentId`, `examens.indicationDiagnosisId`, `catalogue_examen.loincCode` et `examens.loincCode` | 5 | 7 |
| `medicament.atcCode` | 6 | 9 |
| Capabilities et types d'audit | 9 et 10 | 8 |
| Tables `research_*` | 11 | 11 |
| Rollups et vues matérialisées | 12 et 13 | 12 |

Ces modifications sont **exclusivement additives** (`nullable` ou pourvues d'un `default`), donc sans rupture de contrat et sans réécriture des données existantes.

### Ce qui doit rester hors périmètre

- **Codification CIM-10 ou SNOMED complète** : le seed couvre les pathologies à fort volume, pas les 70 000 codes.
- **LOINC** : simple crochet nullable, non peuplé.
- **Tests statistiques inférentiels** : valeurs p, odds ratios, chi2, régression logistique, courbes de survie, modèles ajustés. **À valider par un biostatisticien**, hors du périmètre logiciel actuel.
- **Analyse prédictive et scoring de risque** : données insuffisantes (pas de suivi longitudinal, pas de dénominateur de population).
- **Géographie, incidence, prévalence** : impossibles sans commune ou région sur `patient`, ni population de référence. Nécessite une modification du modèle **et** une décision produit sur les référentiels géographiques.
- **Mortalité et statut vital** : impossibles sans `dateOfDeath` ni statut DECEASED persisté sur `patient` (l'enum ne comporte que `active` et `archived`, alors que le DTO en définit cinq).
- **Interopérabilité HL7 ou FHIR, entrepôt de données, data lake** : non justifiés aux volumes cibles (10 000, 100 000, 50 000).
- **Fusion des deux modèles d'administration médicamenteuse** (`nurse_medication_administration` et `emar_administration`) : risque élevé, valeur analytique marginale.
- **Rétro-alimentation de `ligne_ordonnance`** : le JSON `ordonnance.medicaments[]` reste la source de vérité.
- **Consentement patient à la réutilisation** : aucune table n'existe. **Point bloquant réglementaire à trancher avant l'ouverture du module Recherche** à des tiers.
- **Transformation automatique massive des médicaments en ATC** : remplacée par une proposition algorithmique suivie d'une validation humaine.

---

## Décisions requises avant l'étape 1

1. **Valeur de `k`** pour le k-anonymat (recommandation : 5) et taille minimale de cellule publiable.
2. **Mode de pseudonymisation** des exports de recherche : dates décalées par patient, ou granularité mois et année uniquement.
3. **Validation de l'ajout des tables** `clinical_diagnosis` et `clinical_complaint` (seuls changements de modèle structurants).
4. **Obligation de consentement patient** pour la réutilisation à des fins de recherche (aucune table n'existe aujourd'hui).
5. **Acceptation du feature flag** `CLINICAL_DIAGNOSIS_ENABLED` désactivé par défaut aux étapes 4 à 6.

---

*Fin du document. Aucune ligne de code n'a été écrite ni modifiée. En attente de validation du plan.*
