# 🏥 Architecture — Clinical Continuity Engine (Mediqora)

## 1. Objectif

Faire évoluer Mediqora vers un noyau clinique structuré, médico-légal, multi-tenant, compatible IA/FHIR/SNOMED à terme, **sans casser** les workflows actuels de :

- consultation web/mobile,
- hospitalisation,
- suivi d’hospitalisation,
- waiting queue,
- autosave,
- analyse IA,
- drafts mobile,
- offline mobile.

Cette architecture est **additive, rétrocompatible, progressive, feature-flag friendly, audit-friendly et non disruptive**.

---

## 2. Principes non négociables

1. **Les formulaires existants restent la surface clinique principale** tant que la nouvelle couche n’a pas prouvé sa robustesse.
2. **Aucun endpoint existant n’est modifié de façon cassante**.
3. **Aucune route existante n’est supprimée**.
4. **Le moteur clinique est un plan parallèle** : shadow-write, shadow-read, puis activation progressive.
5. **Le frontend ne porte pas la logique métier clinique** : agrégation, validation, alertes et règles restent côté backend/domain.
6. **Pas de concaténation de textarea comme modèle clinique** : le texte libre reste supporté mais ne devient pas la source structurée.
7. **Les objets critiques sont versionnés et auditables**.
8. **Le mobile offline reste sûr** : lecture stale-friendly, écriture clinique autoritaire activée progressivement.

---

## 3. Ancrage Mediqora actuel

Le design tient compte des patterns déjà présents dans le codebase :

- `Patient` contient déjà `bloodType`, `allergies`, `antecedentsMedicaux`, `antecedentsChirurgicaux`, `antecedentsFamiliaux`.
- `Consultation.signesVitaux` réutilise déjà `SignesVitauxDto` côté backend.
- `HospitalizationFollowUp` stocke déjà des constantes en colonnes dédiées.
- `WaitingQueue` reste aujourd’hui léger et ne doit pas devenir une mini-consultation.
- `AuditService` + `AuditLog` + forensic hash chain existent déjà.
- `FeatureFlagService` backend existe déjà (env-driven).
- `RedisCacheService` existe déjà mais le système doit aussi fonctionner si Redis est désactivé.
- Le mobile dispose d’une queue offline générique (`OfflineOperation`) mais sans métadonnées riches pour l’instant.

Conséquence architecturale : **on s’appuie sur les contrats existants, on ne les remplace pas immédiatement**.

---

## 4. Architecture cible

## Vue logique

Le Clinical Continuity Engine devient un **domaine parallèle** qui capte, structure, valide, agrège et restitue le contexte clinique.

### Plan d’écriture

Les workflows existants restent inchangés :

- consultation crée/met à jour `Consultation`,
- hospitalisation crée/met à jour `Hospitalization`,
- suivi crée/met à jour `HospitalizationFollowUp`,
- waiting queue reste un workflow d’admission léger.

En parallèle, derrière feature flags, un **shadow writer** transforme les données pertinentes en objets cliniques structurés.

### Plan de lecture

Les écrans existants consomment progressivement une **vue agrégée** du contexte clinique :

- allergies actives,
- problem list,
- observations récentes,
- alertes critiques,
- provenance,
- contextVersion.

### Plan de gouvernance

Validation infirmier → médecin, review, rejection, supersession, promotion au contexte patient et snapshots médico-légaux sont gérés dans le domaine clinique — pas dans React ni dans les textarea.

---

## 5. Module cible par plateforme

## Backend

```txt
src/clinical-context/
├── clinical-context.module.ts
├── controllers/
│   ├── patient-clinical-context.controller.ts
│   ├── clinical-observation.controller.ts
│   └── patient-clinical-fact.controller.ts
├── dto/
│   ├── clinical-context-response.dto.ts
│   ├── create-clinical-observation.dto.ts
│   ├── validate-clinical-observation.dto.ts
│   ├── create-patient-clinical-fact.dto.ts
│   ├── review-patient-clinical-fact.dto.ts
│   └── encounter-context-snapshot.dto.ts
├── entities/
│   ├── patient-clinical-fact.entity.ts
│   ├── clinical-observation.entity.ts
│   └── encounter-context-snapshot.entity.ts
├── enums/
│   ├── patient-clinical-fact.enum.ts
│   ├── clinical-observation.enum.ts
│   ├── encounter-context.enum.ts
│   └── clinical-alert.enum.ts
├── services/
│   ├── patient-clinical-context.service.ts
│   ├── patient-clinical-fact.service.ts
│   ├── clinical-observation.service.ts
│   ├── clinical-governance.service.ts
│   ├── clinical-alert.service.ts
│   ├── clinical-context-shadow-writer.service.ts
│   ├── clinical-context-backfill.service.ts
│   └── encounter-context-snapshot.service.ts
├── mappers/
│   ├── consultation-to-observation.mapper.ts
│   ├── followup-to-observation.mapper.ts
│   └── patient-master-to-fact.mapper.ts
├── policies/
│   └── clinical-context.policy.ts
└── projections/
    └── patient-clinical-context.projection.ts
```

## Frontend web

```txt
src/features/clinicalContext/
├── api/
│   └── clinicalContextApi.ts
├── hooks/
│   ├── usePatientClinicalContext.ts
│   └── useClinicalContextCapabilities.ts
├── adapters/
│   └── clinicalContextUiAdapter.ts
├── components/
│   ├── ProblemListCard.tsx
│   ├── RecentVitalsCard.tsx
│   ├── CriticalAlertsStrip.tsx
│   ├── PrefillReviewBanner.tsx
│   └── ContextActionBar.tsx
├── types/
│   └── clinicalContext.types.ts
└── utils/
    └── clinicalContextSelectors.ts
```

## Mobile

```txt
lib/features/clinical_context/
├── data/
│   ├── clinical_context_repository.dart
│   └── clinical_context_local_store.dart
├── domain/
│   ├── clinical_context_model.dart
│   ├── clinical_observation_model.dart
│   ├── patient_clinical_fact_model.dart
│   └── clinical_alert_model.dart
├── application/
│   └── clinical_context_provider.dart
├── presentation/
│   ├── widgets/
│   │   ├── problem_list_card.dart
│   │   ├── recent_vitals_card.dart
│   │   ├── critical_alerts_strip.dart
│   │   └── prefill_review_banner.dart
│   └── pages/
│       └── patient_clinical_context_page.dart
└── adapters/
    └── clinical_context_ui_adapter.dart
```

---

## 6. Schéma des entités

## 6.1 PatientClinicalFact

### Objectif

Stocker les faits cliniques durables ou semi-durables à portée patient.

### Champs obligatoires métier

- `id`
- `patientId`
- `tenantId`
- `category`
- `subcategory`
- `label`
- `normalizedKey`
- `status`
- `permanence`
- `severity`
- `criticality`
- `onsetDate`
- `resolvedAt`
- `sourceType`
- `sourceId`
- `createdByMembershipId`
- `confirmedByMembershipId`
- `reviewedAt`
- `metadata`
- `createdAt`
- `updatedAt`

### Champs additionnels recommandés pour un vrai append-only

- `versionGroupId` (UUID)
- `supersedesFactId` (nullable)
- `departmentId` (nullable, department of origin)

### Enums

#### category

- `ALLERGY`
- `CHRONIC_CONDITION`
- `PAST_SURGERY`
- `FAMILY_HISTORY`
- `RISK_FACTOR`
- `CHRONIC_TREATMENT`
- `TEMPORARY_CONTEXT`

#### status

- `ACTIVE`
- `RESOLVED`
- `PENDING_REVIEW`
- `REJECTED`
- `SUPERSEDED`

#### permanence

- `PERMANENT`
- `TEMPORARY`

### Règles structurantes

- **Pas de suppression silencieuse**.
- Une correction ou résolution crée idéalement une **nouvelle version** (`supersedesFactId`) au lieu d’écraser la précédente.
- `normalizedKey` devient la clé de déduplication métier future (`penicillin_allergy`, `htn`, `type2_diabetes`, etc.).
- `metadata` porte les extensions futures : synonymes métier, codes SNOMED/ICD, provenance fine, confidence score.

### Index recommandés

- `(tenantId, patientId, category, createdAt DESC)`
- `(tenantId, patientId, status, createdAt DESC)`
- `(tenantId, normalizedKey, status)`
- `(sourceType, sourceId)`
- GIN sur `metadata` si PostgreSQL/jsonb

---

## 6.2 ClinicalObservation

### Objectif

Unifier les observations datées et validables issues de :

- consultation,
- triage waiting queue,
- hospitalisation,
- suivi d’hospitalisation,
- anthropométrie,
- glycémie,
- douleur.

### Champs obligatoires

- `id`
- `patientId`
- `tenantId`
- `observationType`
- `payload`
- `sourceType`
- `sourceId`
- `recordedAt`
- `authorMembershipId`
- `validationStatus`
- `validatedByMembershipId`
- `validatedAt`
- `supersedesObservationId`
- `metadata`
- `createdAt`
- `updatedAt`

### Champs additionnels recommandés

- `departmentId` (nullable)

### Enums

#### observationType

- `VITAL_SIGNS`
- `ANTHROPOMETRY`
- `GLYCEMIA`
- `PAIN_SCORE`
- `TRIAGE_NOTE`

#### sourceType

- `WAITING_QUEUE_TRIAGE`
- `CONSULTATION`
- `HOSPITALIZATION`
- `HOSPITALIZATION_FOLLOWUP`

#### validationStatus

- `PROVISIONAL`
- `CONFIRMED`
- `REJECTED`
- `SUPERSEDED`

### Règles payload

`payload` doit **réutiliser au maximum les contrats existants**.

#### Règles recommandées

- `VITAL_SIGNS` → `SignesVitauxDto`
- `ANTHROPOMETRY` → sous-ensemble de `SignesVitauxDto` (`poids`, `taille`, `imc`)
- `GLYCEMIA` → sous-ensemble `glycemie`
- `PAIN_SCORE` → sous-ensemble `douleur`
- `TRIAGE_NOTE` → payload simple dédié (`note`, `priorityHint`, `reason`, `triageLevel`)

### Index recommandés

- `(tenantId, patientId, observationType, recordedAt DESC)`
- `(tenantId, patientId, validationStatus, recordedAt DESC)`
- `(sourceType, sourceId)`
- `(tenantId, recordedAt DESC)`
- GIN sur `payload` et `metadata`

---

## 6.3 EncounterContextSnapshot

### Objectif

Garder une trace médico-légale de :

- ce qui a été affiché,
- ce qui a été prérempli,
- ce qui a été accepté,
- rejeté,
- modifié,
- et avec quelle version de contexte.

### Champs obligatoires

- `id`
- `encounterType`
- `encounterId`
- `patientId`
- `tenantId`
- `contextVersion`
- `snapshotJson`
- `acceptedItems`
- `rejectedItems`
- `generatedAt`
- `createdByMembershipId`

### encounterType

- `CONSULTATION`
- `HOSPITALIZATION_FOLLOWUP`

### Champs additionnels recommandés

- `departmentId` (nullable)

### Règles

- Génération **automatique côté backend**.
- Pas de surcharge du form state.
- Le snapshot ne remplace pas l’audit générique : il capture la **photographie clinique contextuelle**.

### Index recommandés

- unique `(encounterType, encounterId, contextVersion)`
- `(tenantId, patientId, generatedAt DESC)`
- `(encounterType, encounterId)`

---

## 7. Relations

## Relations cardinales

- `Patient 1 ── N PatientClinicalFact`
- `Patient 1 ── N ClinicalObservation`
- `Patient 1 ── N EncounterContextSnapshot`
- `User(Tenant) 1 ── N {PatientClinicalFact, ClinicalObservation, EncounterContextSnapshot}`
- `StaffMembership 1 ── N PatientClinicalFact.createdByMembershipId`
- `StaffMembership 1 ── N PatientClinicalFact.confirmedByMembershipId`
- `StaffMembership 1 ── N ClinicalObservation.authorMembershipId`
- `StaffMembership 1 ── N ClinicalObservation.validatedByMembershipId`
- `StaffMembership 1 ── N EncounterContextSnapshot.createdByMembershipId`

## Relations encounter/source

On privilégie une **référence polymorphique stable** par :

- `sourceType`
- `sourceId`

et non des FKs multiples partout, afin de limiter le couplage et de garder un domaine transversal.

### Source mapping recommandé

- `ClinicalObservation(sourceType=CONSULTATION, sourceId=consultation.id)`
- `ClinicalObservation(sourceType=WAITING_QUEUE_TRIAGE, sourceId=waitingQueue.id)`
- `ClinicalObservation(sourceType=HOSPITALIZATION_FOLLOWUP, sourceId=followup.id)`
- `PatientClinicalFact(sourceType=CONSULTATION, sourceId=consultation.id)` pour promotion explicite
- `PatientClinicalFact(sourceType=PATIENT_MASTER, sourceId=patient.id)` pour migration initiale

---

## 8. Service central d’agrégation

## Service

`PatientClinicalContextService`

### Rôle

Agrège :

- patient master,
- facts actifs,
- problem list,
- observations récentes,
- triage récent,
- anthropométrie,
- alertes,
- provenance,
- version de contexte.

### Endpoint primaire recommandé

`GET /patients/:id/clinical-context`

### Endpoint complémentaire possible

`GET /consultations/prefill-context?patientId=:id`

> Recommandation : garder **une implémentation unique** dans `PatientClinicalContextService`; les autres routes sont des façades optionnelles.

### Réponse cible

La réponse agrégée doit contenir au minimum :

- `patientSummary`
- `facts`
- `problemList`
- `latestVitals`
- `recentTriage`
- `recentObservations`
- `alerts`
- `contextVersion`
- `generatedAt`
- `capabilities`
- `sources`

### contextVersion

`contextVersion` doit être dérivé d’un hash stable (ex. SHA-256) basé sur :

- `patient.updatedAt`
- dernier `PatientClinicalFact.createdAt` / `versionGroupId`
- dernière `ClinicalObservation.recordedAt`
- versions actives utiles du patient

Cela permet :

- détection de divergence mobile,
- snapshots,
- cache invalidation fine,
- audit de préremplissage.

---

## 9. Workflows métier cibles (sans casser l’existant)

## 9.1 Consultation existante

### Comportement conservé

- `ConsultationPage` reste inchangée dans sa logique de submit/autosave/analyse.
- `SignesVitauxForm` reste la surface de saisie.
- `AntecedentsForm` reste une surcouche UX légère.

### Enrichissement progressif

1. L’écran charge `clinical-context`.
2. La sidebar / banners existantes consomment la réponse agrégée via un adapter.
3. Après sauvegarde réussie, un shadow writer crée ou met à jour :
   - `ClinicalObservation` pour les constantes,
   - `PatientClinicalFact` pour les promotions explicites.

## 9.2 Hospitalization follow-up existant

### Comportement conservé

- Le form de suivi reste inchangé.
- Pas de changement du submit/IA.

### Enrichissement progressif

- Les constantes du suivi sont shadow-writées vers `ClinicalObservation(sourceType=HOSPITALIZATION_FOLLOWUP)`.
- Les alertes cliniques sont recalculées côté backend.
- Le contexte patient est agrégé via le même service central.

## 9.3 Waiting queue infirmier → médecin

### Admission rapide

- **inchangée**.

### Nouvelle action additive

`Pré-tri / constantes`

- crée une `ClinicalObservation`
- `sourceType = WAITING_QUEUE_TRIAGE`
- `validationStatus = PROVISIONAL`
- ne transforme pas la queue en consultation

### Action additive suivante

`Appeler & ouvrir consultation`

- charge `clinical-context`
- injecte allergies / alertes / observations récentes
- permet au médecin de confirmer / modifier / rejeter

---

## 10. Problem List

La Problem List ne remplace pas les antécédents texte existants.

### Source de vérité initiale

Projection calculée depuis `PatientClinicalFact` :

- `CHRONIC_CONDITION`
- `RISK_FACTOR`
- `CHRONIC_TREATMENT`
- certains `TEMPORARY_CONTEXT` actifs cliniquement significatifs

### Objectif

Préparer :

- IA,
- CDS,
- analytics,
- alertes,
- longitudinalité.

### Règle de départ

En Wave 2, la Problem List peut rester **dérivée**.
Une entité dédiée n’est pas obligatoire tant que la gouvernance et la validation ne sont pas stabilisées.

---

## 11. Gouvernance clinique et validation médicale

## Auto-promotion autorisée

Si un médecin ajoute explicitement un fait structuré dans un contexte clair, on peut proposer :

- `Ajouter au contexte patient`
- toggle activé par défaut

### Exemples

- allergie explicitement confirmée,
- HTA connue,
- diabète déjà documenté,
- anticoagulant chronique déclaré et confirmé.

## Reste en review

- suggestions IA,
- parsing automatique,
- saisie infirmière,
- texte libre non structuré.

=> `PENDING_REVIEW`

## Confirmation forte obligatoire

- allergies critiques,
- anticoagulants,
- grossesse,
- immunosuppression,
- antécédents transfusionnels sévères.

### Service recommandé

`ClinicalGovernanceService`

Responsabilités :

- déterminer si la source est promotable,
- déterminer si review obligatoire,
- appliquer les règles de confirmation forte,
- empêcher qu’un fait critique non confirmé soit présenté comme certain.

---

## 12. Alertes cliniques

Les alertes ne doivent **jamais** être codées en dur dans React.

## Service recommandé

`ClinicalAlertService`

## Entrées

- facts actifs,
- latest observations,
- validation status,
- contexte encounter.

## Sorties

- allergies critiques,
- constantes critiques,
- haut risque,
- risque respiratoire,
- fièvre importante,
- conflit potentiel futur.

## Implémentation progressive

### Wave 2

Règles côté backend dans un **registry de domaine configurable** (fichier config + env + service), pas dans le frontend.

### Wave 4+

Migration possible vers des règles administrables en base.

---

## 13. Stratégie de migration

## 13.1 Principe

Pas de big bang.

## 13.2 Phases

### Wave 2 — maintenant

- créer les 3 nouvelles entités,
- créer le module `clinical-context`,
- exposer le `GET /patients/:id/clinical-context`,
- activer les shadow writes,
- introduire les validation statuses,
- backfill initial depuis Patient master.

### Wave 3

- workflow infirmier → médecin,
- triage structuré,
- problem list visible,
- confirmation / rejet médecin.

### Wave 4

- snapshots médico-légaux,
- reconciliation,
- détection de divergence contextVersion.

### Wave 5

- IA structurée,
- CDS,
- analytics,
- scoring,
- compatibilité FHIR plus riche.

## 13.3 Backfill initial

### Source

- `Patient.allergies`
- `Patient.antecedentsMedicaux`
- `Patient.antecedentsChirurgicaux`
- `Patient.antecedentsFamiliaux`

### Règles

- source = `PATIENT_MASTER_MIGRATION`
- status = `ACTIVE` ou `PENDING_REVIEW` selon confiance
- `metadata.migrationBatchId`
- `normalizedKey` généré si possible, sinon fallback stable

## 13.4 Shadow write

Dès la Wave 2, les nouveaux flux existants continuent à écrire dans les tables legacy **et** écrivent en parallèle dans le moteur clinique derrière feature flag.

---

## 14. Stratégie de rétrocompatibilité

1. **Legacy fields conservés**.
2. **Legacy endpoints conservés**.
3. **Legacy payloads conservés**.
4. Les nouveaux endpoints sont **additifs**.
5. Le frontend web/mobile consomme le nouveau moteur **avec fallback** vers les données actuelles.
6. Si le moteur clinique échoue, les workflows consultation/hospitalisation continuent normalement.

## Shadow-read recommandé

- Si `GET /patients/:id/clinical-context` répond → UI enrichie.
- Sinon → fallback actuel (`Patient`, `Consultation.signesVitaux`, `HospitalizationFollowUp`).

---

## 15. Impacts performance

## Backend

### Écriture

Le write path critique ne doit pas s’alourdir fortement.

### Recommandation

- write primaire legacy d’abord,
- shadow-write ensuite,
- fail-open si le moteur clinique échoue,
- journaliser l’échec,
- rejouer/backfiller si nécessaire.

### Lecture

- projections ciblées,
- fetch des observations récentes borné (ex. 24h/72h selon type),
- pas d’historique complet dans la sidebar.

## Frontend

- `PatientClinicalSidebar` reste découplée du state du form,
- `clinicalContextApi` doit être indépendante du form state,
- lazy loading pour history/details.

## Mobile

- cache local read-only du contexte,
- pas de re-fetch agressif,
- signalisation de divergence via `contextVersion`.

---

## 16. Stratégie cache

## Redis

Clé recommandée :

- `clinical-context:v1:tenant:{tenantId}:patient:{patientId}`
- `clinical-context:v1:tenant:{tenantId}:patient:{patientId}:department:{departmentId}` si le contexte dépend du scope

## TTL recommandé

- 30 à 120 secondes pour le contexte agrégé
- 10 à 30 secondes pour les alertes critiques si affichage fréquent

## Invalidation intelligente

Invalider au minimum sur :

- création/résolution/supersession de `PatientClinicalFact`
- création/validation/supersession de `ClinicalObservation`
- mise à jour `Patient`
- création/mise à jour `HospitalizationFollowUp`
- mise à jour `Consultation.signesVitaux`

## Réalité repo à respecter

Comme `RedisCacheService` peut être désactivé dans Mediqora, le moteur doit être :

- **correct sans Redis**,
- **plus rapide avec Redis**,
- jamais dépendant de Redis pour la cohérence métier.

---

## 17. Stratégie mobile / offline

## 17.1 Ce qui reste inchangé

- drafts consultation existants,
- queue offline existante,
- logique critique de submit consultation actuelle.

## 17.2 Phase sûre pour Wave 2

- lecture du contexte via GET online-first,
- fallback sur dernier contexte local connu si offline,
- marquage explicite `stale context`,
- stockage local : `patientId`, `contextVersion`, `generatedAt`, payload agrégé minimal.

## 17.3 Divergence de contexte

Quand un draft ou un form mobile a un `contextVersion` ancien :

- **ne pas casser le draft**,
- afficher une bannière non bloquante,
- proposer “Actualiser le contexte” sans réinitialiser les saisies.

## 17.4 Écriture offline clinique structurée

À ne pas activer massivement en Wave 2 pour les faits autoritaires.

### Pourquoi

L’`OfflineOperation` mobile actuel stocke surtout :

- `method`
- `path`
- `body`
- `fields`
- `files`

Il ne porte pas encore de métadonnées avancées de gouvernance clinique.

### Recommandation

- Wave 2 : offline read cache seulement
- Wave 3 : queue contrôlée pour observations provisoires non critiques
- Wave 4 : métadonnées enrichies pour validation structurée offline si nécessaire

---

## 18. Audit et médico-légal

## Audit générique

Réutiliser l’infrastructure existante :

- `AuditService`
- `AuditLog`
- forensic hash chain

## Extensions recommandées

Ajouter à `AuditResourceType` :

- `CLINICAL_CONTEXT`
- `CLINICAL_OBSERVATION`
- `PATIENT_CLINICAL_FACT`
- `ENCOUNTER_CONTEXT_SNAPSHOT`

## Actions à tracer systématiquement

- create
- update métier contrôlé
- validate
- reject
- supersede
- resolve
- promote-to-patient-context
- snapshot-generated
- snapshot-replayed
- context-read of sensitive critical data (optionnel via flag)

## Données minimales toujours présentes

- `membershipId`
- `userId/tenantId`
- `sourceType`
- `sourceId`
- `resourceType`
- `resourceId`
- `timestamp`
- `oldValues/newValues` si applicable
- `traceId/correlationId`

---

## 19. Multi-tenant et sécurité

Tous les nouveaux objets sont :

- `tenantId` scoped,
- `departmentId` aware si nécessaire,
- auditables,
- protégés contre les fuites inter-tenant.

## Règles d’accès

- contrôle tenant systématique,
- vérification department access là où le contexte dépend d’un service/department,
- aucun accès global cross-tenant “pour continuité”.

## Règle pratique

Utiliser les patterns déjà présents de `assertDepartmentAccess(...)` pour les accès contextualisés et garder le moteur clinique aligné sur les règles existantes.

---

## 20. Feature flags

Le backend dispose déjà d’un `FeatureFlagService` env-driven. Il faut l’utiliser comme autorité principale.

## Flags recommandés

- `CLINICAL_CONTEXT_ENGINE`
- `CLINICAL_CONTEXT_READ`
- `CLINICAL_CONTEXT_SHADOW_WRITE`
- `CLINICAL_CONTEXT_WAITING_QUEUE_TRIAGE`
- `CLINICAL_CONTEXT_PROBLEM_LIST`
- `CLINICAL_CONTEXT_SNAPSHOTS`
- `CLINICAL_CONTEXT_ALERTS`
- `CLINICAL_CONTEXT_MOBILE_CACHE`

## Stratégie client

### Web/mobile

Pas besoin d’un gros framework de feature flags au départ.

Le client peut :

- appeler l’endpoint seulement si la capability est présente,
- ou lire un petit objet `capabilities` dans la réponse agrégée,
- toujours garder un fallback legacy.

---

## 21. Stratégie de rollback

Le rollback doit être simple car l’architecture est additive.

### Si problème majeur

1. désactiver `CLINICAL_CONTEXT_READ`
2. désactiver `CLINICAL_CONTEXT_SHADOW_WRITE`
3. garder les tables en place
4. revenir au rendu legacy existant
5. rejouer/backfiller ultérieurement

### Important

Aucun rollback ne doit nécessiter la suppression des nouvelles tables.

---

## 22. Risques principaux

1. **Dual-write inconsistant** si la shadow write échoue silencieusement.
   - mitigation : fail-open + audit + reprocessing job.
2. **Sur-agrégation lente** si l’on relit tout l’historique à chaque affichage.
   - mitigation : bornes temporelles + cache + projections ciblées.
3. **Conflits mobile offline** si on active trop tôt l’écriture structurée offline.
   - mitigation : lecture offline d’abord, write offline clinique plus tard.
4. **Explosion de règles cliniques dans le frontend**.
   - mitigation : règles côté backend uniquement.
5. **Mauvaise gouvernance de review**.
   - mitigation : `ClinicalGovernanceService` central.
6. **Pollution de la Problem List** par parsing agressif.
   - mitigation : promotion explicite + review obligatoire selon source.
7. **Migrations DB fragiles**.
   - mitigation : petites migrations, index non concurrentiels si TypeORM transactionnel, batchs sûrs.

---

## 23. Plan d’implémentation incrémental

## Étape A — Socle backend (safe)

- créer le module `clinical-context`
- créer les 3 entités
- créer les migrations DB
- créer les services de base
- créer l’endpoint `GET /patients/:id/clinical-context`

## Étape B — Backfill initial

- migrer le Patient master vers `PatientClinicalFact`
- aucun changement UI obligatoire

## Étape C — Shadow write

- consultation → observations
- followup → observations
- promotion explicite → facts
- audit + invalidation cache

## Étape D — Web read path

- créer `clinicalContextApi`
- brancher `PatientClinicalSidebar`
- brancher `PrefillReviewBanner`
- fallback legacy si endpoint absent / flag off

## Étape E — Mobile read path

- repository + provider
- cache local read-only
- `contextVersion` dans la vue
- banner de divergence

## Étape F — Waiting queue triage

- modal additif “Pré-tri / constantes”
- `ClinicalObservation(PROVISIONAL)`
- confirmation médecin dans consultation

## Étape G — Snapshots & governance avancée

- snapshots encounter
- accepted/rejected items
- review workflow complet

---

## 24. Checklist de non-régression

## Consultation

- [ ] submit consultation inchangé
- [ ] analyse IA inchangée
- [ ] autosave inchangé
- [ ] drafts inchangés
- [ ] `actualConsultationId` / `hasBeenCreated` inchangés

## Hospitalisation

- [ ] submit hospitalisation inchangé
- [ ] suivi hospitalisation inchangé
- [ ] alertDoctor inchangé

## Waiting queue

- [ ] admission rapide inchangée
- [ ] update status inchangé
- [ ] queue websocket inchangé
- [ ] pas de transformation en mini-consultation

## Web

- [ ] aucune logique clinique lourde dans React
- [ ] sidebar découplée du form state
- [ ] aucun rerender massif induit
- [ ] tags RTK Query existants inchangés

## Mobile

- [ ] submit consultation inchangé
- [ ] analyse consultation inchangée
- [ ] drafts offline inchangés
- [ ] replay queue inchangé
- [ ] stale context géré sans perte de saisie

## Backend

- [ ] aucun endpoint existant cassé
- [ ] routes historiques inchangées
- [ ] permissions existantes inchangées
- [ ] tenant isolation préservée
- [ ] audit non régressé

---

## 25. Décision d’architecture

### Décision principale

**Le Clinical Continuity Engine doit être introduit comme une couche parallèle versionnée, gouvernée et agrégée, branchée progressivement derrière des feature flags, avec dual-write puis shadow-read, avant toute tentative de remplacement du legacy.**

### Conséquence concrète

On ne “refond” pas Mediqora.
On **stabilise d’abord un noyau clinique structuré sous les workflows actuels**, puis on laisse l’UX existante en profiter progressivement.
