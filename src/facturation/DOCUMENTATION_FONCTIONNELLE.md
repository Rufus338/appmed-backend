# Module Finances & Facturation — Documentation fonctionnelle

> Version : 5.9.1  
> Date : 31 juillet 2026  
> Projet : Mediqora SIH — Niveau Enterprise

---

## 0. Journal d'avancement

### v5.7.2 — Facturation auto des consultations à la création, tarif par département (30 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 74 | **Facturation auto à la création** : la facture (BROUILLON) est générée automatiquement lors de `POST /consultations`, plus uniquement à la validation | `consultation.service.ts` | 🔴 Évolution |
| 75 | **Tarif par département** : `genererFactureDepuisConsultation()` résout le tarif via `serviceConcerne = department.name` — `CONSULTATION_SPECIALISEE` d'abord, puis `CONSULTATION_GENERALE` | `facturation.service.ts` | 🔴 Évolution |
| 76 | **Événement enrichi** : `ConsultationFacturableEvent` inclut désormais `departmentId` pour la résolution du tarif | `finances.events.ts` | 🟡 Évolution |
| 77 | **Listener mis à jour** : passage du `departmentId` à `genererFactureDepuisConsultation()` | `finances-event-listener.service.ts` | 🟢 Correction |
| 78 | **Idempotence renforcée** : vérification anti-doublon avant création — retourne la facture existante si déjà présente | `facturation.service.ts` | 🔴 Critique |
| 79 | **Erreur catalogue manquant** : `NotFoundException` explicite si aucun tarif n'est configuré pour le département + warning dans la réponse | `facturation.service.ts` | 🟡 UX |
| 80 | **Tests d'intégration** : 7 scénarios (générale, spécialisée, idempotence, update, erreur, fallback, sans département) | `consultation-billing.integration.spec.ts` | 🟢 Tests |
| 81 | **Fix dépendance circulaire** : remplacé appel direct `FacturationService` par événement `EventEmitter2` (`consultation.facturable`) dans `create()` — évite la circularité `ConsultationModule ↔ FacturationModule` | `consultation.service.ts`, `consultation.module.ts` | 🔴 BugFix |
| 82 | **RBAC CLINICAL_READ** : `SUPER_ADMIN` ajouté dans les rôles de lecture clinique (backend) — cohérence avec le bypass du guard | `role-groups.ts` (backend) | 🟡 Permissions |
| 83 | **RBAC BILLING frontend** : `CAISSIER`, `COMPTABLE`, `RECEPTIONNISTE` ajoutés dans `BILLING_CREATE_ROLES` et `BILLING_READ_ROLES` — synchronisation exacte avec le backend | `roleGroups.ts` (frontend) | 🟡 Permissions |
| 84 | **UX TarifsManager** : dropdown département filtré automatiquement selon le type de tarif (CONSULTATION/BOTH uniquement) + désactivé pour les autres types | `TarifsManager.tsx` | 🟢 UX |

### v5.7.1 — Comptabilité assurances, corrections cautions, paiements partiels (29 juillet 2026)

| # | Correctif | Fichier | Niveau |
|---|-----------|---------|--------|
| 66 | **Caution factureId** : colonne `facture_id` nommée explicitement dans `MouvementCaution` (corrige l'erreur 500) | `caution.entity.ts` | 🔴 Critique |
| 67 | **Paiement partiel** : bouton "Payer le solde" visible pour les factures PARTIELLE | `FactureDetails.tsx` | 🔴 Critique |
| 68 | **Comptabilité assurances** : 3 colonnes financières (`montantTotalFacture`, `montantTotalPaye`, `montantRestantDu`) sur `Assurance` + endpoint `POST /assurances/:id/regler` | `assurance.entity.ts`, `facturation.service.ts`, `facturation.controller.ts` | 🟡 Nouveau |
| 69 | **Règlement assurance frontend** : bouton 💳 + dialog avec montant/date/référence + colonnes financières dans tableau | `AssurancesList.tsx`, `facturationApi.ts` | 🟡 Nouveau |
| 70 | **Paiement assurance backend** : `enregistrerPaiementAssurance()` répartit le montant sur les factures non payées, met à jour les totaux | `facturation.service.ts` | 🟡 Nouveau |
| 71 | **Documentation + tests** : rapport de validation, scénarios de tests documentés | `DOCUMENTATION_FONCTIONNELLE.md` | 🟢 Documentation |
| 72 | **Fix build backend** : nom de méthode dupliqué `getPatientsByAssurance` dans le service supprimé | `facturation.service.ts` | 🟢 Build |
| 73 | **Fix build frontend** : `useForm()` dupliqué dans `AssurancesList.tsx` supprimé | `AssurancesList.tsx` | 🟢 Build |

### v5.9.0 — Workflow Pharmacie : statuts métier, file de travail, rapports (31 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 117 | **Statuts métier file de travail** : À payer / Payé–Non dispensé / Payé–Dispensé — le bouton "Valider la dispensation" n'apparaît qu'après paiement | `WorkQueue.tsx` | 🔴 Évolution |
| 118 | **Enrichissement facture** : chaque dispensation renvoie `_montantPaye`, `_montantNet`, `_statutFacture` (même sur cache HIT) | `pharmacie.service.ts` | 🔴 Évolution |
| 119 | **Annulation sécurisée** : bloquée si la facture est payée (même partiellement) | `pharmacie.service.ts` | 🔴 Critique |
| 120 | **Cascade annulation → facture** : la facture liée passe en ANNULEE (lignes supprimées, montants à zéro) quand la dispensation est annulée | `pharmacie.service.ts` | 🔴 Critique |
| 121 | **Navigation post-ordonnance** : redirection vers l'onglet Ordonnances de Pharmacie (plus `/prescriptions`) | `CreateOrdonnancePage.tsx` | 🟢 UX |
| 122 | **Onglet Rapports Pharmacie** : CA, coût d'achat, marge brute, taux de marge, top médicaments, période, export CSV | `PharmacieReports.tsx` | 🔴 Nouveau |
| 123 | **Alertes stock < 3** : `COALESCE(seuilMinimum, 3)` — stock insuffisant signalé automatiquement | `pharmacie.service.ts` | 🔴 Évolution |
| 124 | **Restriction rapports** : accès SUPER_ADMIN, ADMIN_HOPITAL, MEDECIN_DIRECTEUR, PHARMACIEN uniquement | `PharmacieReports.tsx` | 🟡 Sécurité |

### v5.9.1 — Pharmacie/Facturation : filtres, tri, paiement partiel (31 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 125 | **Statut Partiellement payé** : 4e colonne de la file de travail (payé > 0 mais < net) avec bouton "Dispenser les lignes payées" | `WorkQueue.tsx` | 🔴 Évolution |
| 126 | **Exclusion ANNULEE** : dispensations et factures annulées masquées par défaut (retour API + frontend) | `pharmacie.service.ts`, `FacturesList.tsx` | 🔴 Évolution |
| 127 | **Recherche dispensations** : paramètre `search` (patient, nomClient, n° dispensation) | `pharmacie.service.ts`, `pharmacie.controller.ts` | 🔴 Évolution |
| 128 | **Tri créations** : dispensations par `createdAt DESC`, catalogue par `nom ASC` | `pharmacie.service.ts` | 🟢 UX |
| 129 | **Filtres facturation** : statut + type + tri date décroissante dans `FacturesList` | `FacturesList.tsx` | 🟢 UX |
| 130 | **Rapport CA/marge complet** : période 7/30/90/365 jours, top 10 médicaments, export CSV | `PharmacieReports.tsx` | 🔴 Nouveau |

### 🔍 Rapport d'audit niveau production

#### 13 workflows vérifiés
| Workflow | Facture auto | Anti-doublon | Paiement requis | Dispensation sélective | Statut |
|----------|-------------|--------------|-----------------|----------------------|--------|
| Consultation → Facturation | ✅ `genererFactureDepuisConsultation` (auto à la création) | ✅ v5.7.2 | ❌ (BROUILLON) | ❌ | ✅ |
| Suivi consultation → Facturation | ✅ idem (auto à la création) | ✅ v5.7.2 | ❌ | ❌ | ✅ |
| Hospitalisation → Facturation | ✅ `genererFactureDepuisHospitalisation` | ✅ v5.7.0 | ❌ | ❌ | ✅ |
| Journée hospitalisation → Facturation | ✅ `genererFactureJourHospitalisation` | ✅ v5.7.0 | ❌ | ❌ | ✅ |
| Suivi hospitalisation → Facturation | ✅ `genererFactureDepuisSuiviHospitalisation` | ✅ v5.7.0 | ❌ | ❌ | ✅ |
| Sortie hospitalisation → Facturation | ✅ idem | ✅ v5.7.0 | ❌ | ❌ | ✅ |
| Labo/Imagerie → Facturation | ✅ `genererFactureDepuisExamen` | ✅ v5.7.0 | ✅ `assertExamPaidForRealization` | ❌ | ✅ |
| **Pharmacie → Facturation** | ✅ **`genererFactureDispensation`** (BROUILLON) | ✅ **v5.8.1** | ✅ **`dispenser()` ligne par ligne** | ✅ **v5.8.3** | ✅ |
| **Ordonnances → Dispensation → Facturation** | ✅ **auto-dispensation → facture BROUILLON** | ✅ **v5.8.1** | ✅ | ✅ | ✅ |
| **Actes infirmiers → Facturation** | ✅ **`genererFactureDepuisActeInfirmier`** | ✅ **v5.8.0** | ❌ | ❌ | ✅ |
| **Clients externes → Dispensation → Facturation** | ✅ **auto-création patient + facture BROUILLON** | ✅ **v5.8.4** | ✅ | ✅ | ✅ |
| Actes chirurgicaux → Facturation | ✅ `genererFactureDepuisActeChirurgical` | ✅ v5.7.0 | ❌ | ❌ | ✅ |
| Prescription externe → Facturation | ✅ `QuickDispenseDialog` → facture BROUILLON | ✅ v5.8.4 | ✅ | ✅ | ✅ |

#### Cohérence des montants — Vérifiée ✅

| Opération | Calcul | Résultat |
|-----------|--------|----------|
| Montant HT | Sum des `ligne.montantHT` | ✅ |
| Montant TVA | Sum des `ligne.montantTVA` | ✅ |
| Montant TTC | HT + TVA | ✅ |
| Remise | Sum des `remise.montant` | ✅ |
| Montant Net | max(0, TTC − Remise) | ✅ |
| Montant Payé | min(totalPaiements, Net) clampé | ✅ `CHK_facture_montants` |
| Reste à payer | Net − Payé | ✅ |
| Assurance | Net × taux / 100 | ✅ via `calculeRepartition` |
| Caution | déduction automatique dans `enregistrerPaiement` | ✅ MouvementCaution créé |
| Paiement partiel | Net − Payé > 0 → statut PARTIELLE | ✅ |
| Paiement multiple | Sum des paiements VALIDES | ✅ |

#### RBAC — 19 rôles vérifiés ✅

| Rôle | Créer facture | Lire facture | Valider | Supprimer | Cautions | Rapports | Refund | Consultation (read) |
|------|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| SUPER_ADMIN | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| ADMIN_HOPITAL | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| MEDECIN_DIRECTEUR | ❌ | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ | ✅ |
| MEDECIN_CHEF_SERVICE | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| MEDECIN_SUPERVISEUR | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| MEDECIN_SIMPLE | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| MEDECIN_STAGIAIRE | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| INFIRMIER_CHEF | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| INFIRMIER_SUPERVISEUR | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| INFIRMIER_SIMPLE | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| INFIRMIER_STAGIAIRE | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| AIDE_SOIGNANT | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| PHARMACIEN | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| LABORANTIN | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| TECHNICIEN_LABO | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| SECRETAIRE | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| RECEPTIONNISTE | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |
| CAISSIER | ✅ | ✅ | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| COMPTABLE | ✅ | ✅ | ✅ | ❌ | ✅ | ✅ | ✅ | ✅ |

#### Performance — Vérifiée ✅

| Aspect | Statut | Détail |
|--------|--------|--------|
| N+1 sur getFacture | ✅ Anti-N+1 | `createQueryBuilder` avec 7 `leftJoinAndSelect` en une requête |
| Cache Redis | ✅ Actif | Cache versionné, TTL configurable, invalidation à chaque mutation |
| Cache version bump | ✅ | `facturation:cache-version:{userId}` incrémenté |
| Transactions | ✅ SQL | `enregistrerPaiement()`, `createFacture()`, `deleteFacture()` en transaction |
| Verrous pessimistes | ✅ | Stock pharmacie : `pessimistic_write` |
| findOne simples | ⚠️ 29 appels | Acceptable pour des lookups unitaires sans relations |

#### Anomalies résiduelles (non bloquantes)
1. Annulation dispensation/examen ne cascade pas vers la facture (amélioration future)
2. Les erreurs MUI Grid v6 (`item` prop) sont préexistantes et non liées à cette session
3. `canExportDocuments` manque dans le hook permissions (préexistant)

### v5.8.4 — Clients externes + Paiement sélectif par ligne (30 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 112 | **Client externe** : `nomClient` + `telephoneClient` sur Dispensation pour les patients sans dossier médical | `dispensation.entity.ts` | 🔴 Évolution |
| 113 | **Auto-création patient** : si pas de `patientId` mais `nomClient`, un patient minimal (`firstName=nomClient`, `lastName=Externe`) est créé automatiquement pour permettre la facturation | `dispensation.service.ts` | 🔴 Évolution |
| 114 | **QuickDispense toggle** : bascule Patient interne / Client externe dans le dialogue de dispense rapide | `QuickDispenseDialog.tsx` | 🟢 UX |
| 115 | **Paiement global ou sélectif** : si caissier paie sans cibler de ligne → toutes lignes éligibles. Si lignes ciblées → seules ces lignes | `pharmacie.service.ts` | 🔴 Évolution |
| 116 | **Matching par ligneDispensationId** : FK précise `LigneFacture.ligneDispensationId` → matching par ID au lieu de texte | `ligne-facture.entity.ts`, `pharmacie.service.ts` | 🔴 Critique |

### v5.8.3 — Dispensation sélective par médicament payé (30 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 108 | **Statut calculé globalement** : après dispensation, relecture de TOUTES les lignes pour déterminer le statut — reste PARTIELLE tant qu'une ligne impayée existe | `pharmacie.service.ts` | 🔴 BugFix |
| 109 | **Bouton "Continuer la dispensation"** : visible pour les statuts `PARTIELLE` (en plus de `EN_ATTENTE`) | `DispensationDetails.tsx` | 🟢 UX |
| 110 | **Checkboxes par médicament** : interface de dispensation avec cases à cocher + quantité à dispenser | `DispensationDetails.tsx` | 🟢 UX |

### v5.8.2 — Ordonnances (libre + statut déplacé dans Pharmacie) (30 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 104 | **Bug ordonnance libre** : `patientId` ajouté sur l'entité `Ordonnance` — le patient est affiché partout (liste, détail, impression) même sans consultation/hospitalisation | `ordonnance.entity.ts`, `ordonnance.service.ts` | 🔴 BugFix |
| 105 | **Menu retiré** : "Ordonnances" supprimé du sidebar | `Sidebar.tsx` | 🔴 Évolution |
| 106 | **Onglet Pharmacie** : l'onglet "Ordonnances" de Pharmacie affiche désormais `OrdonnancesPage` complet (liste, recherche, filtres, création) | `PharmaciePage.tsx` | 🟢 UX |
| 107 | **Statut dispensation** : `statutDispensation` calculé automatiquement (NON_DISPENSEE/PARTIELLEMENT/TOTALEMENT) avec chip coloré dans la liste | `ordonnance.service.ts`, `OrdonnancesPage.tsx` | 🔴 Évolution |

### v5.8.1 — Facturation Pharmacie automatique (30 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 100 | **Facture BROUILLON pharmacie** : `genererFactureDispensation` crée une facture BROUILLON (type PHARMACIE) | `facturation.service.ts` | 🔴 Évolution |
| 101 | **Idempotence dispensation** : colonne `dispensationId` sur Facture + vérification anti-doublon | `facture.entity.ts`, `facturation.service.ts` | 🔴 Critique |
| 102 | **Prix via catalogue** : prix résolu via `medicament.prixVente` | `facturation.service.ts` | 🔴 Évolution |
| 103 | **Injection directe FacturationService** : `DispensationService.create()` appelle `genererFactureDispensation()` directement (élimine la perte d'événement) | `dispensation.service.ts` | 🔴 BugFix |

### v5.8.0 — Refonte Soins infirmiers + Facturation auto (30 juillet 2026)

| # | Changement | Fichier | Niveau |
|---|-----------|---------|--------|
| 85 | **CATHETER_DEVICE** : nouveau type d'acte infirmier — pose de cathéters, sondes, drains avec champs spécialisés | `nurse-action.entity.ts` | 🔴 Évolution |
| 86 | **Contexte d'acte** : `ContexteActe` (CONSULTATION/HOSPITALISATION/LIBRE) + FK consultation/hospitalisation | `nurse-action.entity.ts` | 🔴 Évolution |
| 87 | **Metadata JSONB** : stockage flexible des données spécifiques à chaque type d'acte (médicament, dose, voie, dispositif...) | `nurse-action.entity.ts` | 🔴 Évolution |
| 88 | **Formulaire dynamique** : champs qui s'adaptent au type d'acte — Admin médicaments, Cathéter, Plaies, Surveillance... | `NurseActionForm.tsx` | 🟢 UX |
| 89 | **Facture BROUILLON auto** : `genererFactureDepuisActeInfirmier` crée une facture en BROUILLON | `facturation.service.ts` | 🔴 Évolution |
| 90 | **Idempotence** : colonne `acteInfirmierId` sur Facture | `facture.entity.ts` | 🔴 Critique |
| 91 | **Tarif par type d'acte** : résolution par code = typeActe, fallback type=ACTE_INFIRMIER, prix=0 si aucun | `facturation.service.ts` | 🔴 Évolution |
| 92 | **UserId résolu** : depuis `patient.user.id` (corrige userId=0 qui cassait la facturation) | `nurse-action.service.ts` | 🔴 BugFix |
| 93 | **Permissions** : SUPER_ADMIN + AIDE_SOIGNANT ajoutés | `nurse-action.service.ts` | 🟡 Permissions |
| 94 | **Menu sidebar** : SUPER_ADMIN voit "Soins Infirmiers" | `usePermissions.ts` | 🟢 UX |
| 95 | **Validation DTO** : champs `lieu` et `materielUtilise` ajoutés au DTO (corrige erreur 400 whitelist) | `create-nurse-action.dto.ts` | 🔴 BugFix |

### v5.6.0 — Paiements partiels, auto-validation dispensation, événement paiement (29 juillet 2026)

| # | Changement | Fichiers impactés |
|---|-----------|-------------------|
| 55 | **Bug lignes payées sans paiement** : `getExamPaymentStatuses()` corrigé — les lignes à 0€ ne sont plus considérées comme payées | `examens.service.ts` |
| 56 | **Fallback tarif examen** : `genererFactureDepuisExamen()` cherche d'abord par `codeExamen`, puis par type générique | `facturation.service.ts` |
| 57 | **assertExamPaidForRealization** : vérifie `montantTTC > 0` et `montantPaye > 0` avant de valider | `examens.service.ts` |
| 58 | **Dispensation ligne par ligne** : `dispenser()` vérifie le paiement pour chaque ligne individuellement. Seules les lignes payées sont débloquées | `pharmacie.service.ts` |
| 59 | **Événement paiement** : `PaiementEnregistreEvent` émis après chaque `enregistrerPaiement()` ; EventEmitter2 injecté dans `FacturationService` | `finances.events.ts`, `facturation.service.ts` |
| 60 | **Auto-validation dispensation** : `@OnEvent(PAIEMENT_ENREGISTRE)` dans `PharmacieService` met à jour le statut de la dispensation (COMPLETE/PARTIELLE) automatiquement après paiement | `pharmacie.service.ts` |

### v5.5.0 — RBAC, Navigation, Pharmacie, Cautions, Devis (29 juillet 2026)

| # | Changement | Fichiers impactés |
|---|-----------|-------------------|
| 48 | **SUPER_ADMIN** ajouté dans DISPENSATION_CREATE/DISPENSE/MEDICATION/STOCK roles | `role-groups.ts` |
| 49 | **Protection suppression tarif** : vérification d'utilisation dans les factures avant suppression | `facturation.service.ts` |
| 50 | **Navigation persistante** : l'onglet actif est sauvegardé dans localStorage pour Facturation & Pharmacie | `FacturationPage.tsx`, `PharmaciePage.tsx` |
| 51 | **Ordonnances** : affichage du nom patient au lieu de l'ID | `OrdonnanceValidationList.tsx` |
| 52 | **Cautions** : autocomplete patient avec recherche + hospitalisations filtrées | `CautionsList.tsx` |
| 53 | **Devis** : autocomplete patient avec recherche | `DevisList.tsx` |
| 54 | **Contrôle paiement** : vérification du statut facture avant dispensation (backend) | `facturation.service.ts` |

### v5.2.1 — Restauration module Labo & Imagerie (29 juillet 2026)

| # | Correction | Fichiers impactés |
|---|-----------|-------------------|
| 23 | **Labo & Imagerie** : 14 composants restaurés (CatalogueExamens, ExamensEnAttente, LaboDashboard, PrescrireExamenForm, RapportsLabo, ResultatsDisponibles, SaisieResultatsLabo/Imagerie, BonExamenPrintView, BonResultatsComplet, ImagerieFileUpload, PrintExamRow, ResultatParametreRow) | `examens/components/*` |
| 24 | **useParametresCatalogue** : hook restauré | `examens/hooks/useParametresCatalogue.ts` |
| 25 | **examTransformations** : utilitaire restauré | `examens/utils/examTransformations.ts` |
| 26 | **ExamensPage** : interface à 6 onglets restaurée (Dashboard, Prescrire, Catalogue, En attente, Résultats, Rapports) | `examens/ExamensPage.tsx` |
| 27 | **BonDemandeExamensForm** : intégration catalogue (Autocomplete, prix, code, estDansCatalogue) | `consultations/components/BonDemandeExamensForm.tsx` |
| 28 | **Exports** : index.ts et components/index.ts mis à jour | `examens/index.ts`, `examens/components/index.ts` |

### v5.2.0 — Corrections formulaire paiement + fiabilité facturation (28 juillet 2026)

| # | Correction | Fichiers impactés |
|---|-----------|-------------------|
| 13 | **Remise fix** : `CHK_facture_montants` ne crash plus — `montantPaye` clampé dans `calculerMontants()` | `facture.entity.ts` |
| 14 | **Édition facture** : patient pré-rempli et désactivé en mode édition | `CreateFactureForm.tsx` |
| 15 | **Paiement auto-sélection** : dropdown facture désactivé quand `factureId` vient de l'URL | `CreatePaiementForm.tsx` |
| 16 | **Lignes détaillées** : toutes les lignes affichées avec statut (✅ Payé / 🟡 Partiel / 🔴 Non payé) | `CreatePaiementForm.tsx` |
| 17 | **Thème sombre** : `info.50` → `action.hover` (compatible MUI v6) | `CreatePaiementForm.tsx` |
| 18 | **Résumé remise** : brut → remise → net → payé → reste visible dans le formulaire de paiement | `CreatePaiementForm.tsx` |
| 19 | **Dashboard** : montant brut + remises + net + encaissé + impayé | `FinancesDashboard.tsx` |
| 20 | **RBAC** : 6 rôles ajoutés, SUPER_ADMIN bypass, CLINICAL_READ 19 rôles, sync front↔back | `permissions.ts`, `roleGroups.ts`, `usePermissions.ts`, guards backend |
| 21 | **PHI résilient** : déchiffrement non-bloquant, placeholder `[DONNÉE_CHIFFRÉE]` au lieu du blob brut | `phi-encryption.subscriber.ts` |
| 22 | **Code tarif auto** : champ code verrouillé, auto-généré = `type` sélectionné | `TarifsManager.tsx`, `create-tarif.dto.ts` |

### v5.1.1 — Tarification fine + Factures modifiables + Journalières (27 juillet 2026)

| # | Amélioration | Fichiers impactés |
|---|-------------|-------------------|
| 9 | **Soins Infirmiers** : lookup par `code = typeActe` (INJECTION, WOUND_CARE...) + fallback `ACTE_INFIRMIER` | `facturation.service.ts`, `nurse-action.service.ts` |
| 10 | **Consultation** : facture en `BROUILLON` (modifiable avant validation par le caissier) | `facturation.service.ts` |
| 11 | **Hospitalisation** : factures journalières automatiques (1 facture/jour calculée à la sortie) + sortie | `hospitalization.service.ts` |
| 12 | **PaiementBons** : composant générique (tous modules : Labo, Imagerie, Pharmacie, Consultation, Hospitalisation, Chirurgie) | `PaiementBons.tsx`, `FacturationPage.tsx` |

#### Comment créer les tarifs par acte infirmier

```
Dans Finances → Tarifs, créer une entrée par type d'acte :
┌────────────────────┬──────────────┬───────────────────┬─────────┐
│ type               │ code         │ libelle           │ prixHT  │
├────────────────────┼──────────────┼───────────────────┼─────────┤
│ ACTE_INFIRMIER     │ INJECTION    │ Injection          │ 3 000   │
│ ACTE_INFIRMIER     │ WOUND_CARE   │ Pansement          │ 5 000   │
│ ACTE_INFIRMIER     │ PERFUSION    │ Perfusion          │ 8 000   │
│ ACTE_INFIRMIER     │ VITAL_SIGNS  │ Constantes vitales │ 2 000   │
│ ...                │ ...          │ ...                │ ...     │
└────────────────────┴──────────────┴───────────────────┴─────────┘
Le lookup : d'abord par code (typeActe), puis fallback sur le tarif générique.
```

#### Workflow consultation (modifiable)

```
Création consultation → médecin termine → valide
    ↓
Facture en BROUILLON (prix du catalogue, modifiable)
    ↓
Caissier ajuste le prix si nécessaire (spécialité, urgence...)
    ↓
Caissier valide → Facture en VALIDEE
    ↓
Paiement possible
```

#### Workflow hospitalisation (journalier)

```
Admission → Facture admission (HOSPITALISATION_ADMISSION)
    ↓
Jour 1, Jour 2, ... Jour N
    ↓
Sortie → Calcul automatique : N factures journalières (CHAMBRE_SIMPLE/VIP)
       + 1 facture sortie (HOSPITALISATION)
```

### v5.1.0 — Synchronisation automatique cross-module

**Principe :** Tous les modules métier utilisent désormais le **même moteur de facturation** basé sur EventEmitter2, identique à celui du Laboratoire.

#### Corrections appliquées

| # | Correction | Fichiers impactés |
|---|-----------|-------------------|
| 1 | **DTO Paiement** : accepte `currency` et `montantEnFC` (whitelist) | `dto/create-paiement.dto.ts` |
| 2 | **Migration Caisse** : création des tables `caisse` + `mouvement_caisse` | `migrations/20260727000000-CreateCaisseAndMouvementCaisse.ts` |
| 3 | **EventEmitterModule** centralisé dans `app.module.ts` (un seul `forRoot()`) | `app.module.ts`, `hospitalization.module.ts`, `offline.module.ts`, `schedule.module.ts`, `consultation.module.ts`, `nurse.module.ts`, `examens.module.ts` |
| 4 | **Consultation** : facture créée à la **validation** (Post-Consultation), pas à la création | `consultation.service.ts` |
| 5 | **Pharmacie** : EventEmitter2 injecté + événement `dispensation.facturable` après `dispenser()` | `pharmacie.service.ts` |
| 6 | **Hospitalisation** : événement `hospitalisation.sortie` ajouté dans `dischargePatient()` | `hospitalization.service.ts`, `finances-event-listener.service.ts` |
| 7 | **Soins Infirmiers** : événements `acte-infirmier.facturable` pour chaque acte du batch | `nurse-action.service.ts` |
| 8 | **Statut facture Pharmacie** : `BROUILLON` → `VALIDEE` (permet le paiement immédiat) | `facturation.service.ts` |

#### État des événements de facturation

| Événement | Module | Statut |
|-----------|--------|--------|
| `consultation.facturable` | Consultation | ✅ Émis à la **validation** (Post-Consultation) |
| `examen.facturable` | Examens (Labo/Imagerie) | ✅ Émis à la création |
| `dispensation.facturable` | Pharmacie | ✅ Émis après `dispenser()` |
| `hospitalisation.facturable` | Hospitalisation | ✅ Émis à l'admission |
| `hospitalisation.sortie` | Hospitalisation | ✅ Émis à la sortie |
| `acte-infirmier.facturable` | Soins Infirmiers | ✅ Émis par acte (individuel + batch) |

### Etat de synchronisation actuel

| Statut | Endpoints back | Hooks front | Couverture |
|--------|----------------|-------------|------------|
| Synchronisés | 56 endpoints | 56 hooks RTK | 100% |

- Navigation simplifiée : 11 → 8 onglets (Dashboard, Factures, Encaissements, Tarifs, Assurances, Cautions, Devis, Rapports)
- `CaisseManager` : fonctionnel avec endpoints réels (ouverture, fermeture, caisse du jour, solde théorique)
- `CaisseService` + `CaisseController` : nouveaux endpoints REST exposés
- `StatistiqueService.getStatsByProfessionnel()` : nouvel endpoint d'agrégation par médecin/professionnel
- `facturationApi.ts` : ajout des hooks Caisse (5) et StatsProfessionnel (1)

### Restent à traiter
- Lier les examens Labo/Imagerie au catalogue tarifaire (`tarifId` sur `examen`)
- Tests CI complets
- Exécuter la migration `20260727000000-CreateCaisseAndMouvementCaisse`

### Regle de conduite

Cette documentation doit etre mise a jour apres chaque etape de sync frontend/backend du module facturation.

---

## 1. Architecture du module

### 1.1 Principe fondateur

Le module **Finances & Facturation** est le **point central unique** de toutes les operations financières de l'hopital.  
Aucun autre module metier ne gere directement les paiements.

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                           FINANCES & FACTURATION                                   │
│                                                                                    │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────┐  │
│  │ Factures │  │Paiements │  │ Cautions │  │  Caisse  │  │  Devis   │  │Stats │  │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────────┘  └──────┘  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────┐  │
│  │ Remises  │  │Assurances│  │Compte    │  │ Packages │  │ Controle │  │Compta│  │
│  │          │  │avancées  │  │financier │  │ medicaux │  │ avant    │  │ (futur)  │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │realisation│  └──────┘  │
│  ┌──────────┐  ┌──────────┐  ┌──────────┐  ┌──────────┐  └──────────┘            │
│  │ Journal  │  │Dashboard │  │ Rapports │  │ Catalogue│  ┌──────────┐            │
│  │ financier│  │executif  │  │  financier│  │ des tarifs│  │ Taux de │            │
│  └──────────┘  └──────────┘  └──────────┘  └──────────┘  │ change   │            │
│                                                           └──────────┘            │
└──────────────────────────────────────────────────────────────────────────────────┘
                              ▲
                              │ Événements de facturation (EventEmitter2)
                              │
       ┌──────────┬───────────┼───────────┬──────────┐
       │          │           │           │          │
 Consultation  Hospitalisation  Examens   Pharmacie  Bloc op.
       │                                          │
 Soins Infirmiers                          Actes chirurgicaux
```

### 1.2 Flux de facturation automatique

1. Un module metier cree un acte (consultation, examen, dispensation, etc.)
2. Le module emet un **evenement** via `EventEmitter2`
3. Le `FinancesEventListenerService` capture l'evenement
4. Le service consulte le **catalogue des tarifs** pour le prix
5. Une **facture** est creee automatiquement (statut VALIDEE par defaut)
6. La caution est deduite automatiquement si applicable

---

## 2. Modeles de donnees

### 2.1 Facture

| Champ | Type | Description |
|-------|------|-------------|
| `id` | PK | Identifiant unique |
| `userId` | FK -> User | Structure de sante |
| `patientId` | FK -> Patient | Patient concerne |
| `numeroFacture` | string | Numero unique (FACT-AAAA-XXXXX) |
| `dateFacture` | date | Date d'emission |
| `dateEcheance` | date? | Date d'echeance |
| `consultationId` | FK? | Source consultation |
| `hospitalizationId` | FK? | Source hospitalisation |
| `acteChirurgicalId` | FK? | Source acte chirurgical |
| `montantHT` | decimal | Montant hors taxes |
| `montantTVA` | decimal | Montant TVA |
| `montantTTC` | decimal | Montant TTC |
| `montantRemise` | decimal | Remise appliquee |
| `montantNet` | decimal | Montant net a payer |
| `montantPaye` | decimal | Montant deja paye |
| `montantRestant` | decimal | Reste a payer |
| `montantAssurance` | decimal | Part assurance |
| `montantPatient` | decimal | Part patient |
| `statut` | enum | BROUILLON, VALIDEE, ENVOYEE, PAYEE, PARTIELLE, ANNULEE, IMPAYEE |
| `type` | enum | CONSULTATION, HOSPITALISATION, ACTE_CHIRURGICAL, EXAMEN, PHARMACIE, MIXTE |
| `currency` | string | Devise (defaut: FC) |
| `creeParMembershipId` | UUID? | Createur |
| `valideeParMembershipId` | UUID? | Validateur |
| `dateValidation` | timestamp? | Date de validation |

### 2.2 LigneFacture

| Champ | Type | Description |
|-------|------|-------------|
| `type` | enum | CONSULTATION, EXAMEN, EXAMEN_LABO, EXAMEN_IMAGERIE, ACTE_MEDICAL, ACTE_CHIRURGICAL, HOSPITALISATION, MEDICAMENT, AUTRE |
| `description` | text | Description de la ligne |
| `quantite` | int | Quantite |
| `prixUnitaire` | decimal | Prix unitaire HT |
| `montantHT` | decimal | Montant HT (prixUnitaire * quantite) |
| `montantTTC` | decimal | Montant TTC |

### 2.3 Paiement

| Champ | Type | Description |
|-------|------|-------------|
| `factureId` | FK | Facture concernee |
| `montant` | decimal | Montant paye |
| `modePaiement` | enum | ESPECES, CHEQUE, VIREMENT, CARTE_BANCAIRE, MOBILE_MONEY, ASSURANCE, AUTRE |
| `datePaiement` | date | Date du paiement |
| `statut` | enum | VALIDE, ANNULE, REMBOURSE |
| `encaisseParMembershipId` | UUID? | Caissier |

### 2.4 Caution

| Champ | Type | Description |
|-------|------|-------------|
| `patientId` | FK | Patient |
| `hospitalizationId` | int? | Hospitalisation liee |
| `montant` | decimal | Montant de la caution |
| `montantUtilise` | decimal | Montant deja utilise |
| `montantRembourse` | decimal | Montant rembourse |
| `soldeDisponible` | decimal | Solde restant |
| `statut` | enum | ACTIVE, EPUISEE, REMBOURSEE, PARTIELLEMENT_REMBOURSEE |
| `encaisseParMembershipId` | UUID? | Caissier ayant encaisse |

### 2.5 Tarif (Catalogue)

| Champ | Type | Description |
|-------|------|-------------|
| `type` | enum | Voir ci-dessous |
| `categorie` | enum? | CONSULTATION, HOSPITALISATION, LABORATOIRE, IMAGERIE, CHIRURGIE, PHARMACIE, SOINS_INFIRMIERS, ADMINISTRATIF, PRESTATION_EXTERNE |
| `code` | string | Code unique du tarif |
| `libelle` | string | Libelle |
| `prixHT` | decimal | Prix hors taxes |
| `tauxTVA` | decimal | Taux TVA |
| `dureeEstimee` | int? | Duree estimee en minutes |
| `serviceConcerne` | string? | Service concerne |

---

## 3. Workflows metier — v5.7.2 (mise à jour 30/07/2026)

### 3.0 Consultation → Facturation automatique (NOUVEAU)

```
POST /consultations { patientId, medecinMembershipId, departmentId, ... }
  → [ConsultationService.create()]
    → Sauvegarde consultation + quota
    → emit('consultation.facturable', { consultationId, patientId, departmentId, ... })
    → [FinancesEventListenerService.handleConsultationFacturable()]
      → [FacturationService.genererFactureDepuisConsultation()]
        → Verifie idempotence (checkFactureExistante)
        → Resolution tarif :
           1. CONSULTATION_SPECIALISEE + serviceConcerne = department.name
           2. CONSULTATION_GENERALE + serviceConcerne = department.name
           3. Fallback CONSULTATION_GENERALE (sans serviceConcerne)
           4. NotFoundException si aucun tarif trouve
        → Creation facture BROUILLON + ligne facture
    → Retour consultation creee
```

**Pourquoi un evenement et pas un appel direct ?**
Pour eviter la dependance circulaire `ConsultationModule ↔ FacturationModule`. L'evenement est le meme pattern utilise pour les autres modules (hospitalisation, examens, pharmacie, actes chirurgicaux).

### 3.1 Creation d'une facture (manuelle)

```
[Module metier] → evenement → [FinancesEventListener] 
    → [FacturationService.genererFacture*] 
    → [Recherche tarif catalogue] 
    → [Creation facture + lignes] 
    → [Calcul montants] 
    → [Audit log]
```

### 3.2 Paiement d'une facture

```
[Utilisateur] → POST /paiements 
    → [Verification facture existe] 
    → [Verification montant <= restant] 
    → [Transaction: creation paiement + maj statut facture] 
    → [Si solde = 0 → PAYEE, si > 0 → PARTIELLE]
```

### 3.3 Gestion des cautions

```
[Admission] → Encaissement caution → [Caution creee (ACTIVE)]
    ↓
[Actes realises] → Deduction caution → [MouvementCaution]
    ↓
[Sortie] → Remboursement solde → [Caution (REMBOURSEE)]
```

### 3.4 Catalogue des tarifs

```
[Administrateur] → POST /tarifs → [Tarif cree]
[Administrateur] → PUT /tarifs/:id → [Tarif modifie]
[Administrateur] → DELETE /tarifs/:id → [Tarif supprime]
[Modules] → Utilisent le catalogue pour auto-facturation
```

---

## 4. Ecrans et navigation

### 4.1 Dashboard Financier (`/finances`)

| Element | Description |
|---------|-------------|
| KPIs | CA jour, Recettes encaissees, Impayes, Factures emises |
| Taux de recouvrement | Pourcentage de factures payees |
| Filtres periode | Aujourd'hui, Cette semaine, Ce mois, Cette annee, Personnalise |
| Onglet Synthese | Detail des montants (HT, TTC, remises, net, encaisse) |
| Onglet Par service | Recettes par service (Consultation, Hospitalisation, Labo, etc.) |
| Onglet Moyens de paiement | Repartition par mode de paiement |
| Acces rapide | Boutons vers Nouvelle facture, Encaisser, Factures, Cautions, Tarifs |

### 4.2 Liste des factures (`/finances/factures`)

| Element | Description |
|---------|-------------|
| Tableau | Factures avec numero, patient, montant, statut, date |
| Recherche | Par ID patient |
| Actions | Voir, Modifier (brouillon), Supprimer (admin), Valider, PDF |
| Pagination | Curseur ou offset |

### 4.3 Details facture (`/finances/factures/:id`)

| Element | Description |
|---------|-------------|
| En-tete | Numero, date, statut, patient |
| Lignes | Tableau des prestations |
| Paiements | Historique des paiements |
| Remises | Remises appliquees |
| Actions | Valider, Appliquer remise, Exporter PDF, Enregistrer paiement |

### 4.4 Creation facture (`/finances/factures/nouvelle`)

| Element | Description |
|---------|-------------|
| Patient | Selection du patient |
| Date facture | Date d'emission |
| Lignes | Ajout/suppression de lignes de prestation |
| Devise | Choix de la devise (FC, USD, EUR) |
| Validation | Zod schema |

### 4.5 Catalogue des tarifs (dans `/finances/factures`)

| Element | Description |
|---------|-------------|
| Tableau | Code, libelle, categorie, prix HT, prix TTC, duree, statut |
| Filtre | Par type de tarif |
| Creation | Dialog avec type, code, libelle, prix, TVA, duree, service |
| Edition | Modification d'un tarif existant |
| Suppression | Suppression (admin uniquement) |

---

## 5. Permissions (RBAC)

| Permission | Roles autorises |
|------------|----------------|
| `BILLING_CREATE_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, CAISSIER, COMPTABLE, PHARMACIEN, RECEPTIONNISTE, SECRETAIRE |
| `BILLING_READ_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, MEDECIN_DIRECTEUR, COMPTABLE, CAISSIER, PHARMACIEN, RECEPTIONNISTE, SECRETAIRE |
| `BILLING_UPDATE_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, CAISSIER, PHARMACIEN, RECEPTIONNISTE, SECRETAIRE |
| `BILLING_VALIDATE_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, CAISSIER |
| `BILLING_DISCOUNT_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, MEDECIN_DIRECTEUR, COMPTABLE |
| `BILLING_DELETE_ROLES` | SUPER_ADMIN uniquement |
| `BILLING_REFUND_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE |
| `BILLING_CAUTION_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, CAISSIER |
| `BILLING_REPORT_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE, MEDECIN_DIRECTEUR |
| `BILLING_EXPORT_ROLES` | SUPER_ADMIN, ADMIN_HOPITAL, COMPTABLE |

### Contrat frontend cible

Le frontend doit afficher ou masquer les actions selon ces groupes:

| Ecran / action | Garde recommandee |
|----------------|-------------------|
| Liste / detail factures | `BILLING_READ_ROLES` |
| Creation / modification brouillon | `BILLING_CREATE_ROLES` / `BILLING_UPDATE_ROLES` |
| Validation facture | `BILLING_VALIDATE_ROLES` |
| Application d'une remise | `BILLING_DISCOUNT_ROLES` |
| Rapport des remises | `BILLING_REPORT_ROLES` |
| Suppression facture / tarif / package | `BILLING_DELETE_ROLES` |
| PDF facture | `BILLING_EXPORT_ROLES` |
| Statistiques financieres | `BILLING_REPORT_ROLES` |
| Cautions / prises en charge / repartition | `BILLING_CAUTION_ROLES` |
| Remboursement caution | `BILLING_REFUND_ROLES` |

### Hooks frontend attendus

Le front peut se brancher directement sur ces blocs:

- `factures`
- `paiements`
- `remises`
- `tarifs`
- `assurances`
- `prises-en-charge`
- `statistiques`
- `stats/moyens-paiement`
- `cautions`
- `comptes`
- `devis`
- `packages`
- `autoriser/patient/:patientId`

Le front doit traiter ces écrans comme source unique de vérité pour la navigation finances:

- `Dashboard Financier`
- `Liste des factures`
- `Detail facture`
- `Creation facture`
- `Catalogue des tarifs`
- `Assurances / prises en charge`
- `Cautions`
- `Comptes financiers`
- `Devis`
- `Packages`
- `Controle avant realisation`

---

## 6. API

### 6.1 Factures

| Methode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/facturation/factures` | Liste paginee des factures |
| GET | `/api/facturation/factures/:id` | Details d'une facture |
| POST | `/api/facturation/factures` | Creer une facture manuelle |
| PUT | `/api/facturation/factures/:id` | Modifier une facture (brouillon) |
| DELETE | `/api/facturation/factures/:id` | Supprimer une facture (brouillon, admin) |
| PATCH | `/api/facturation/factures/:id/valider` | Valider une facture |
| GET | `/api/facturation/factures/:id/pdf` | Exporter en PDF |

### 6.2 Paiements

| Methode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/api/facturation/paiements` | Enregistrer un paiement (une facture) |
| POST | `/api/facturation/paiements/groupes` | Paiement groupé : plusieurs factures du même patient en une transaction |
| GET | `/api/facturation/paiements/facture/:factureId` | Paiements d'une facture |
| GET | `/api/facturation/factures?onlyUnpaid=true` | Créances : factures dont le solde restant > 0 (partielles incluses) |
| GET | `/api/facturation/patients/:patientId/factures-a-payer` | Factures à payer d'un patient (interactif, sélection unitaire/globale) |
| GET | `/api/facturation/patients-avec-factures` | Vue « Factures » par patient : agrégat (nb factures, impayées, totaux) |
| GET | `/api/facturation/paiements` | Historique des paiements déjà encaissés (filtres période/mode/patient) |

Le paiement groupé (`POST /paiements/groupes`) réutilise exactement le cœur du
paiement simple facture par facture (assurance → caution → direct) : la logique
unitaire n'est pas dupliquée ni modifiée. Une facture entièrement payée ou
annulée est refusée ; toutes les factures doivent appartenir au même patient.

Sélection ligne par ligne : chaque allocation peut porter `ligneFactureIds`
(examens, médicaments…). Une seule ligne cochée → paiement ciblé ; plusieurs
lignes → paiement de la somme de leur reste dû (logique FIFO identique au
frontend). Tous les paiements créés partagent un `groupeId` qui permet
d'imprimer un **reçu unique** (`GET /api/print/paiements-groupes/:groupeId/impression`).

### 6.3 Remises

| Methode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/api/facturation/factures/:factureId/remises` | Appliquer une remise (`BILLING_DISCOUNT_ROLES`) |
| POST | `/api/facturation/remises/groupes` | Remise groupée sur plusieurs factures d'un même patient (`BILLING_DISCOUNT_ROLES`) |
| POST | `/api/facturation/remises/groupes/simuler` | Simulation (validation inline + ventilation prévisualisée) |
| GET | `/api/facturation/factures/:factureId/remises` | Remises d'une facture |
| GET | `/api/facturation/stats/remises` | Rapport des remises par auteur / type / mois (`BILLING_REPORT_ROLES`) |
| GET | `/api/facturation/remises/audit` | Audit détaillé : date, auteur, facture, montant initial, remise, solde final |

**Remise globale ventilée** : le corps peut contenir `montantGlobal` +
`repartition` (`PROPORTIONNELLE` par TTC ou `EGALE`). La remise est répartie
automatiquement sur chaque facture (plafonnée par facture, reliquat reporté),
puis **persistée ligne par ligne** : chaque facture reste soldable
indépendamment. Les remises du lot partagent un `groupeRemiseId`.

Chaque remise enregistre l'auteur (`accordeeParMembershipId`) et l'horodatage
(`createdAt`), ce qui permet la tracabilite « qui a accorde combien, quand ».
Le total des remises est egalement expose dans le rapport global
`GET /api/facturation/statistiques` via le bloc `remises`.

La remise groupée s'applique aux factures non annulées et non entièrement
payées, y compris **partiellement payées** : dans ce cas la remise est
plafonnée au reste à payer de chaque facture (le net ne peut pas descendre
sous ce qui a déjà été encaissé).

### 6.4 Cautions

| Methode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/api/facturation/cautions` | Creer une caution |
| GET | `/api/facturation/cautions` | Lister les cautions |
| GET | `/api/facturation/cautions/:id` | Details d'une caution |
| POST | `/api/facturation/cautions/:id/deduire` | Deduire un montant |
| POST | `/api/facturation/cautions/:id/rembourser` | Rembourser une caution |
| GET | `/api/facturation/cautions/stats/resume` | Stats des cautions |

### 6.5 Tarifs

| Methode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/facturation/tarifs` | Liste paginee des tarifs |
| POST | `/api/facturation/tarifs` | Creer un tarif |
| PUT | `/api/facturation/tarifs/:id` | Modifier un tarif |
| DELETE | `/api/facturation/tarifs/:id` | Supprimer un tarif |

### 6.6 Statistiques

| Methode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/facturation/statistiques` | Statistiques globales (dont bloc `remises` par auteur) |
| GET | `/api/facturation/stats/moyens-paiement` | Stats par mode de paiement |
| GET | `/api/facturation/stats/remises` | Rapport detaille des remises (auteur, type, mois) |

---

## 7. Evenements de facturation

| Evenement | Emetteur | Declencheur |
|-----------|----------|-------------|
| `consultation.facturable` | Module Consultation | Nouvelle consultation creee |
| `hospitalisation.facturable` | Module Hospitalisation | Nouvelle admission |
| `hospitalisation.jour.facturable` | Module Hospitalisation | Chaque jour d'hospitalisation |
| `examen.facturable` | Module Examens | Nouveau bon d'examens |
| `dispensation.facturable` | Module Pharmacie | Dispensation effectuee |
| `acte-infirmier.facturable` | Module Soins Infirmiers | Acte infirmier realise |
| `acte-chirurgical.facturable` | Module Bloc | Intervention chirurgicale |

---

## 8. Regles metier

1. **Centralisation** : Seul le module Finances peut gerer les paiements
2. **Auto-facturation** : Les factures sont creees automatiquement sur evenement
3. **Catalogue** : Les tarifs sont recuperes depuis le catalogue configurable
4. **Cautions** : Deduction automatique du solde disponible avant paiement
5. **Devises** : Support multi-devises avec conversion automatique
6. **Audit** : Toutes les operations financieres sont tracees
7. **RBAC** : Permissions fines par role (principe du moindre privilege)
8. **Validation** : Seules les factures validees peuvent etre payees
9. **Remises** : Applicables uniquement sur facture en brouillon, par les seuls roles `BILLING_DISCOUNT_ROLES` (super admin, admin hopital, medecin directeur, comptable). Toute remise est tracee (auteur + date) et comptabilisee dans le compte financier du patient ainsi que dans le rapport global de comptabilite.
10. **Suppression** : Reservee au SUPER_ADMIN (securite financiere)
11. **Paiement groupé** : un caissier peut regrouper plusieurs factures d'un meme patient et les regler en une operation. Chaque facture conserve son propre paiement et son statut ; les factures deja payees sont exclues, les factures partielles ou impayees sont eligibles. Le caissier peut cibler des lignes precises (examens, medicaments). La remise groupee suit les memes regles de traçabilite que la remise simple et est plafonnee au reste a payer sur les factures partiellement payees. Un recu unique est imprimable par paiement groupe.

---

## 9. Compte Financier du Patient

Chaque patient possede un **Compte Financier unique** qui regroupe automatiquement toutes ses operations financieres.

| Champ | Type | Description |
|-------|------|-------------|
| `id` | PK | Identifiant unique |
| `userId` | FK | Structure de sante |
| `patientId` | FK | Patient concerne |
| `statut` | enum | ACTIF, BLOQUE, FERME |
| `totalFacture` | decimal | Somme de toutes les factures |
| `totalPaye` | decimal | Total encaisse |
| `totalDu` | decimal | Total du |
| `totalAssurance` | decimal | Part couverte par les assurances |
| `totalRemise` | decimal | Remises totales |
| `totalAvance` | decimal | Avances |
| `totalRembourse` | decimal | Remboursements |
| `totalCaution` | decimal | Total des cautions |
| `soldeCautionDisponible` | decimal | Solde caution utilisable |

### Endpoints API

| Methode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/facturation/comptes` | Lister les comptes |
| GET | `/api/facturation/comptes/:id` | Detail d'un compte |
| POST | `/api/facturation/comptes/patient/:patientId` | Creer/recuperer le compte d'un patient |
| POST | `/api/facturation/comptes/:compteId/recalculer` | Recalculer la synthese |
| POST | `/api/facturation/comptes/:compteId/lier-facture/:factureId` | Lier une facture |

---

## 10. Assurances et Prises en charge

### Types d'assurance supportes

| Type | Description |
|------|-------------|
| PRIVEE | Assurance privee |
| MUTUELLE | Mutuelle de sante |
| ENTREPRISE | Prise en charge par l'entreprise |
| ONG | Prise en charge par une ONG |
| ETAT | Prise en charge par l'Etat |
| PRISE_EN_CHARGE_FAMILIALE | Prise en charge familiale |
| GRATUITE | Gratuite totale |
| AUTRE | Autre type |

### Moteur de calcul

Le `AssuranceCalculationService` calcule automatiquement la repartition :

```
Montant total
    ↓
[Verifier plafond annuel] → si atteint → 100% patient
    ↓
[Appliquer taux prise en charge] → Part assurance = montant * taux%
    ↓
[Verifier plafond par acte]
    ↓
[Verifier franchise]
    ↓
[Verifier plafond annuel restant]
    ↓
Resultat : partAssurance / partPatient / franchise / plafondAtteint
```

### Endpoints API

| Methode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/api/facturation/assurances` | Lister les assurances |
| POST | `/api/facturation/assurances` | Creer une assurance |
| PUT | `/api/facturation/assurances/:id` | Modifier |
| GET | `/api/facturation/prises-en-charge/patient/:patientId` | PEC d'un patient |
| POST | `/api/facturation/prises-en-charge` | Creer une PEC |
| POST | `/api/facturation/factures/:factureId/calculer-repartition` | Calculer repartition |

---

## 11. Devis

Le module **Devis** permet de creer des estimations de couts pour des prestations importantes (chirurgie, hospitalisation, soins couteux).

### Workflow

```
Devis (BROUILLON)
    ↓ [Validation]
Devis (VALIDE)
    ↓ [Paiement client]
Devis (TRANSFORME) → Facture (VALIDEE)
```

### Statuts du devis

| Statut | Description |
|--------|-------------|
| BROUILLON | En cours d'edition |
| EN_ATTENTE | En attente de validation |
| VALIDE | Approuve, peut etre transforme en facture |
| REFUSE | Rejete |
| TRANSFORME | Deja converti en facture |
| EXPIRE | Periode de validite depassee |

### Entites

- **Devis** : numeroDevis, patient, statut, montants (HT/TVA/TTC/Net), lignes, validite
- **LigneDevis** : type, code, libelle, quantite, prixUnitaire, montants

### Endpoints API

| Methode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/api/facturation/devis` | Creer un devis |
| GET | `/api/facturation/devis` | Lister les devis |
| GET | `/api/facturation/devis/:id` | Detail d'un devis |
| PUT | `/api/facturation/devis/:id` | Modifier un devis (brouillon) |
| POST | `/api/facturation/devis/:id/valider` | Valider un devis |
| POST | `/api/facturation/devis/:id/refuser` | Refuser un devis |
| POST | `/api/facturation/devis/:id/transformer-en-facture` | Convertir en facture |

---

## 12. Packages medicaux

Les **packages medicaux** sont des forfaits predefinis regroupant plusieurs prestations.

### Exemples

| Package | Prestations incluses |
|---------|---------------------|
| Forfait Accouchement | Consultation prenatale (x4), echographie (x2), NFS, chambre simple (x3j), medicaments, soins infirmiers (x3j), accouchement |
| Forfait Cesarienne | Consultation, examens pre-operatoires, bloc, chambre (x5j), soins intensifs (x1j), medicaments |
| Forfait Dialyse | Seance de dialyse (x12), examens biologiques, medicaments, consultation nephrologue |
| Forfait Bilan annuel | Consultation generale, NFS, glycemie, bilan lipidique, ECG, imagerie thoracique |

### Entites

- **PackageMedical** : code, libelle, categorie, prixForfaitaire, lignes
- **PackageMedicalLigne** : type, code, libelle, quantite, prixUnitaire, tarifId (optionnel)

### Endpoints API

| Methode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/api/facturation/packages` | Creer un package |
| GET | `/api/facturation/packages` | Lister les packages |
| GET | `/api/facturation/packages/:id` | Detail d'un package |
| PUT | `/api/facturation/packages/:id` | Modifier un package |
| DELETE | `/api/facturation/packages/:id` | Supprimer un package |
| POST | `/api/facturation/packages/:packageId/generer-facture/:patientId` | Generer une facture depuis un package |

---

## 13. Module Caisse

Gere l'ouverture et la fermeture de la caisse journaliere avec tracabilite complete.

### Entites

- **Caisse** : dateOuverture, dateFermeture, statut (OUVERTE/FERMEE/SUSPENDUE), fondInitial, totalRecettes, totalDepenses, soldeTheorique, soldeReel, ecart
- **MouvementCaisse** : type (RECETTE/DEPENSE/RETRAIT/APPROVISIONNEMENT/AJUSTEMENT), montant, description, modePaiement

Chaque mouvement est signe par `effectueParMembershipId`.

---

## 14. Controle avant realisation

Le `PaymentAuthorizationService` est le moteur unique de verification financiere.

### Statuts retournes

| Statut | Description |
|--------|-------------|
| AUTHORIZED | Acte autorise (paye ou solde suffisant) |
| PARTIAL_OK | Paiement partiel accepte |
| REFUSED | Non paye, montant trop eleve |
| INSURANCE | Prise en charge par assurance |
| EMERGENCY | Urgence autorisee sans verification |
| NOT_REQUIRED | Pas de verification necessaire |

### Endpoint

| Methode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/api/facturation/autoriser/patient/:patientId` | Verifier autorisation |

---

## 12. Module Caisse

Gere l'ouverture et la fermeture de la caisse journaliere.

### Entites

- **Caisse** : ouverture/fermeture, fond initial, recettes, depenses, solde theorique, solde reel, ecart
- **MouvementCaisse** : chaque mouvement (RECETTE, DEPENSE, RETRAIT, APPROVISIONNEMENT, AJUSTEMENT)

Chaque mouvement est signe par l'utilisateur connecte via `effectueParMembershipId`.

---

## 13. Dashboard Executif

### Indicateurs affiches

- Chiffre d'affaires du jour / mois / annee
- Recettes encaissees
- Impayes
- Taux de recouvrement
- Factures emises / payees / validees / impayees
- Evolution mensuelle (graphique barres)
- Repartition encaisse/impaye (graphique donut)
- Repartition par moyen de paiement (graphique + tableau)

### Fonctionnalites

- Filtres periode : Aujourd'hui, Cette semaine, Ce mois, Cette annee, Personnalise
- 4 onglets : Synthese, Tendance mensuelle, Moyens de paiement, Par service
- **Export CSV** : Telechargement du rapport financier
- Graphiques Recharts (BarChart, PieChart)

---

## 14. Evenements de facturation automatique

Les evenements sont maintenant **connectes a tous les modules metier** :

| Evenement | Module emetteur | Fichier emetteur |
|-----------|----------------|------------------|
| `consultation.facturable` | Consultation | `consultation.service.ts` |
| `hospitalisation.facturable` | Hospitalisation | `hospitalization.service.ts` |
| `examen.facturable` | Examens | `examens.service.ts` |
| `dispensation.facturable` | Pharmacie | `dispensation.service.ts` |
| `acte-chirurgical.facturable` | Bloc operatoire | `acte-chirurgical.service.ts` |
| `acte-infirmier.facturable` | Soins Infirmiers | `nurse-action.service.ts` |

---

## 15. Tests

### Backend

| Fichier de test | Type | Contenu |
|----------------|------|---------|
| `facturation.service.spec.ts` | Unitaire | Creation facture, validation, auto-facturation, tarifs, assurances, stats |
| `facturation.permissions.spec.ts` | Permissions RBAC | Verification des 9 groupes BILLING_*_ROLES |

### Frontend

| Fichier de test | Type | Contenu |
|----------------|------|---------|
| `facturation.permissions.test.tsx` | Permissions | Affichage selon READ/CREATE, visibilite bouton Nouvelle Facture |

---

## 20. Navigation simplifiée (v5.0)

La navigation est passée de 11 à **8 onglets** pour éliminer les redondances :

| # | Onglet | Contenu | Justification |
|---|--------|---------|---------------|
| 1 | Dashboard | KPIs financiers + synthèse | Vue rapide pour la direction |
| 2 | Factures | Liste, création, détail, validation | Gestion des factures |
| 3 | Encaissements | Paiements + Caisse (fusionnés) | Tout l'argent qui rentre |
| 4 | Tarifs | Catalogue des tarifs + Packages | Référence unique des prix |
| 5 | Assurances | Organismes + prises en charge | Gestion des tiers payants |
| 6 | Cautions | Dépôts patients + déductions | Gestion des acomptes |
| 7 | Devis | Estimations + transformation | Cycle de vie des devis |
| 8 | Rapports | Financiers, par médecin, export | Aide à la décision |

**Fusions appliquées :**
- `Paiements` + `Caisse` → `Encaissements`
- `Packages` → intégré dans `Tarifs`
- `Comptes` → données visibles dans Rapports

---

## 21. Module Caisse — Fonctionnement métier

### 21.1 Principe
La caisse représente la session d'encaissement journalière. Chaque jour, un caissier ouvre la caisse avec un fond initial, enregistre les recettes et dépenses, puis la ferme en fin de journée.

### 21.2 Cycle de vie

```
Ouverture (matin)
    ↓
Encaissements (journée)
    ↓
Fermeture (soir)
    ↓
Contrôle des écarts
```

### 21.3 Workflow détaillé

**Ouverture :**
1. Le caissier saisit le fond initial (monnaie disponible)
2. Le système crée une caisse avec `statut = OUVERTE`
3. La date d'ouverture est enregistrée

**Pendant la journée :**
- Chaque paiement valide est automatiquement comptabilisé
- Les recettes (`totalRecettes`) sont mises à jour en temps réel
- Le solde théorique = fond initial + recettes - dépenses

**Fermeture :**
1. Le caissier compte physiquement l'argent en caisse
2. Il saisit le `soldeReel` (montant compté)
3. Le système calcule l'écart = soldeReel - soldeTheorique
4. La caisse passe en `statut = FERMEE`
5. Les notes de fermeture sont enregistrées

**Changement d'équipe :**
- Une caisse peut être suspendue (`SUSPENDUE`) pour passation
- La nouvelle équipe rouvre une nouvelle caisse

**Annulation de paiement :**
- Un paiement annulé (`statut = ANNULE`) n'est pas compté dans les recettes
- Un remboursement (`statut = REMBOURSE`) est tracé

### 21.4 Endpoints API

| Méthode | Endpoint | Description |
|---------|----------|-------------|
| POST | `/caisse/ouvrir` | Ouvrir la caisse (fondInitial) |
| POST | `/caisse/:id/fermer` | Fermer la caisse (soldeReel, notes) |
| GET | `/caisse` | Historique des caisses |
| GET | `/caisse/jour` | Caisse du jour |
| GET | `/caisse/:id` | Détail avec paiements |

---

## 22. Tableau de performance par professionnel

### 22.1 Principe
Chaque facture conserve l'identité de son créateur via `creeParMembershipId`. Le système agrège ces données pour produire des rapports par professionnel.

### 22.2 Données affichées
- Nom et prénom du professionnel
- Nombre de consultations réalisées
- Nombre de factures émises
- Montant total facturé
- Montant encaissé
- Montant restant à payer
- Période (jour, semaine, mois, année)

### 22.3 Filtres disponibles
- Par département
- Par service
- Par période (startDate/endDate)

### 22.4 Endpoint
| Méthode | Endpoint | Description |
|---------|----------|-------------|
| GET | `/statistiques/par-professionnel` | Agrégation par `creeParMembershipId` |

---

## 23. Distinction Devis vs Compte Patient

### Devis
- **Rôle :** Estimation préalable avant réalisation d'un acte
- **Quand :** Avant une intervention chirurgicale, une hospitalisation programmée, un package médical
- **Cycle :** BROUILLON → VALIDE → TRANSFORME (en facture)
- **Usage :** Le patient sait combien il va payer avant l'acte

### CompteFinancier (Compte Patient)
- **Rôle :** Solde cumulé de toutes les opérations financières d'un patient
- **Quand :** Consultable à tout moment
- **Contenu :** totalFacture, totalPaye, totalDu, cautions, assurances
- **Usage :** La structure sait où en est le patient financièrement

### Différence fondamentale
| | Devis | CompteFinancier |
|---|-------|-----------------|
| Moment | Avant l'acte | Après cumul des actes |
| Périmètre | Un acte/préstation | Tout l'historique |
| Action | Transformé en facture | Recalculé automatiquement |
| Visible par | Patient + Admin | Admin + Comptable |

---

## 24. Packages Médicaux

### 24.1 Définition
Un package médical est un **forfait prédéfini** regroupant plusieurs prestations à prix fixe, utilisé pour simplifier la facturation de parcours de soins standardisés.

### 24.2 Exemples
| Package | Prestations |
|---------|-------------|
| Forfait Accouchement | Consultations prénatales (x4), échographies (x2), NFS, chambre (x3j), accouchement |
| Forfait Césarienne | Consultation, examens pré-opératoires, bloc, chambre (x5j), soins intensifs |
| Forfait Dialyse | Séances dialyse (x12), examens biologiques, consultation néphrologue |
| Bilan annuel | Consultation, NFS, glycémie, bilan lipidique, ECG |

### 24.3 Fonctionnement
1. L'administrateur crée le package avec ses lignes
2. À l'admission : `POST /packages/:id/generer-facture/:patientId`
3. La facture est créée automatiquement avec toutes les lignes
4. Le prix forfaitaire remplace la somme des lignes si défini

### 24.4 Avantages
- Gain de temps (pas de saisie ligne par ligne)
- Standardisation des parcours
- Tarification transparente pour le patient
- Idéal pour les forfaits maternité, dialyse, bilans de santé

---

## 25. Synchronisation cross-module

### 25.1 Principe
Le catalogue des tarifs de Finances & Facturation est la **référence financière unique**. Les autres modules (Pharmacie, Labo, Imagerie) conservent leurs catalogues métier mais les prix sont synchronisés.

### 25.2 Pharmacie → Finances
- Les prix des médicaments sont gérés dans le module Pharmacie
- `FacturationPharmacieService` crée automatiquement les factures lors des dispensations
- Les ventes Pharmacie sont comptabilisées dans les statistiques financières
- **Pas de duplication :** Finances ne gère ni les stocks ni les fournisseurs

### 25.3 Labo/Imagerie → Finances
- Les examens prescrits sont visibles dans l'onglet Encaissements
- Le paiement d'un bon met à jour le statut dans Labo/Imagerie
- À terme : colonne `tarifId` sur `examen` pour lier au catalogue tarifaire

### 25.4 Soins Infirmiers → Finances
- Chaque acte infirmier réalisé émet un événement `acte-infirmier.facturable`
- `FinancesEventListenerService` crée automatiquement la facture
- Les tarifs sont issus du catalogue (catégorie SOINS_INFIRMIERS)

### 25.5 Architecture des événements
```
Module métier → EventEmitter2 → FinancesEventListenerService → FacturationService
```

| Service | Responsabilite | Dependances |
|---------|---------------|-------------|
| `FacturationService` | Facade principale : paiements, remises, cautions, tarifs, assurances, auto-facturation, devis, packages | Tous les repositories |
| `FactureService` | CRUD factures, validation, PDF, numerotation | Facture, LigneFacture, Paiement, Remise |
| `StatistiqueService` | Statistiques globales, moyens de paiement, cautions | Facture, Paiement, Caution + Cache |
| `CompteFinancierService` | Compte financier du patient | CompteFinancier, Facture, Paiement, Caution |
| `AssuranceCalculationService` | Calcul part assurance/patient, plafonds | Assurance, PriseEnCharge |
| `PaymentAuthorizationService` | Controle avant realisation des actes | Facture, PriseEnCharge |
| `DevisService` | Cycle de vie complet des devis | Devis, LigneDevis, Facture |
| `PackageMedicalService` | Forfaits medicaux et generation de factures | PackageMedical, Facture, Tarif |
| `FinancesEventListenerService` | Ecoute des evenements de facturation | FacturationService |

---

## 17. Preparation comptable

### Entites preparees pour le futur module de comptabilite

| Entite | Description |
|--------|-------------|
| `ExerciceComptable` | Exercice fiscal (code, libelle, dateDebut, dateFin, cloture) |
| `PlanComptable` | Plan de comptes SYSCOHADE ou personnalise (code, libelle, type) |
| `EcritureComptable` | Ecriture au grand livre (debit, credit, montant, factureId, exerciceId) |
| `TauxChange` | Taux de change historique par date |

### Interface d integration

L'interface `IComptabiliteIntegration` dans `accounting-integration.interface.ts` definit le contrat :
- `genererEcrituresFromFacture()` → Ecritures comptables depuis une facture
- `genererEcrituresFromPaiement()` → Ecritures comptables depuis un paiement
- `getSoldeCompte()` → Solde d'un compte comptable
- `cloturerExercice()` → Cloture d'un exercice

Ces fonctionnalites ne sont pas implementees. Elles sont uniquement preparees architecturalement.

---

## 18. Gestion multi-devise

### Architecture

Le systeme supporte deja :
- Devise principale configurable (FC, USD, EUR)
- Conversion automatique via `CurrencyService`
- Montants multidevises dans les statistiques (`montantsMultidevises`)
- `TauxChange` entity pour les taux historiques

### Entite TauxChange

| Champ | Description |
|-------|-------------|
| `deviseSource` | Devise source (ex: USD) |
| `deviseCible` | Devise cible (ex: FC) |
| `taux` | Taux de conversion |
| `dateTaux` | Date d application du taux |

---

## 19. Migration et index base de donnees

### Migration creee

| Fichier | Description |
|---------|-------------|
| `20260725100000-AddFinancesIndexesAndConstraints.ts` | Ajout de 8 index et 1 contrainte UNIQUE |

### Index ajoutes

| Table | Index | Colonnes |
|-------|-------|----------|
| `facture` | `IDX_facture_user_id` | `user_id` |
| `facture` | `IDX_facture_type` | `type` |
| `facture` | `IDX_facture_date_facture` | `dateFacture` |
| `facture` | `IDX_facture_assurance_id` | `assurance_id` |
| `paiement` | `IDX_paiement_statut` | `statut` |
| `paiement` | `IDX_paiement_mode_paiement` | `modePaiement` |
| `prise_en_charge` | `IDX_pec_user_id` | `user_id` |
| `devis` | `IDX_devis_user_id` | `user_id` |
| `devis` | `UQ_devis_numero` | `(user_id, numeroDevis)` UNIQUE |

### Commande d execution

```bash
cd Mediqora-backend
npm run migration:run
```

---

## 17. Tests

### Backend

| Fichier de test | Type | Contenu |
|----------------|------|---------|
| `facturation.service.spec.ts` | Unitaire | Creation facture, validation, auto-facturation, tarifs, assurances, stats |
| `facturation.permissions.spec.ts` | Permissions RBAC | Verification des 9 groupes BILLING_*_ROLES |

### Frontend

| Fichier de test | Type | Contenu |
|----------------|------|---------|
| `facturation.permissions.test.tsx` | Permissions | Affichage selon READ/CREATE, visibilite bouton Nouvelle Facture |

---

## 18. Notes d'audit (25 juillet 2026)

### Note globale : 81.4 / 100

| Categorie | Note |
|-----------|------|
| Architecture | 82/100 |
| Securite | 88/100 |
| Performances | 78/100 |
| Qualite du code | 72/100 |
| UX/UI | 85/100 |
| API | 84/100 |
| RBAC | 88/100 |
| Base de donnees | 75/100 |
| Maintenabilite | 74/100 |
| Documentation | 88/100 |

### Corrections appliquees

1. Transactions SQL securisees sur `createFacture()`, `updateFacture()`, `deleteFacture()`
2. 8 index + 1 contrainte UNIQUE ajoutes (migration `20260725100000`)
3. Permissions RBAC harmonisees (`BILLING_REFUND_ROLES` integre)
4. DTOs `CreateAssuranceDto` / `UpdateAssuranceDto` crees avec `class-validator`
5. Contrainte `UNIQUE(user_id, numeroDevis)` sur `devis`
6. Erreurs TypeScript corrigees dans 12 fichiers (modules facturation, consultation, examens, etc.)

---

## 22. Scenarios d'utilisation

### 22.1 Consultation simple
1. Medecin cree une consultation
2. Evenement `consultation.facturable` emis depuis `consultation.service.ts`
3. `FinancesEventListenerService` capture l'evenement
4. `FacturationService.genererFactureDepuisConsultation()` recherche le tarif dans le catalogue
5. Facture creee automatiquement (statut VALIDEE)
6. Caissier encaisse le paiement
7. Facture passee en PAYEE, compte financier du patient mis a jour

### 22.2 Hospitalisation avec caution
1. Patient admis, evenement `hospitalisation.facturable` emis
2. Caution de 500 000 FC encaissee via `POST /cautions`
3. Caution creee (ACTIVE, solde disponible: 500 000 FC)
4. Actes realises, deductions automatiques de la caution (transaction SQL)
5. Facture d'admission + factures journalieres automatiques
6. A la sortie, solde rembourse au patient via `POST /cautions/:id/rembourser`

### 22.4 Devis → Facture
1. Chirurgien cree un devis pour une intervention
2. `POST /devis` → Devis (BROUILLON)
3. `POST /devis/:id/valider` → Devis (VALIDE)
4. Patient paie le montant du devis
5. `POST /devis/:id/transformer-en-facture` → Facture liee au devis
6. Transaction SQL protege toute l'operation

### 22.5 Package medical
1. Administrateur cree un package "Forfait Accouchement"
2. `POST /packages` avec les lignes de prestations
3. A l'admission d'une patiente, `POST /packages/:id/generer-facture/:patientId`
4. Facture creee avec toutes les lignes du package
5. Si un prix forfaitaire est defini, il remplace la somme des lignes

### 22.6 Paiement partiel multiple
1. Facture de 100 000 FC emise
2. Patient paie 40 000 FC en especes
3. Patient paie 30 000 FC en Mobile Money
4. Systeme recalcule : paye = 70 000 FC, restant = 30 000 FC
5. Statut facture : PARTIELLE
6. Troisieme paiement de 30 000 FC → statut PAYEE

### 22.7 Assurance avec plafond
1. Patient avec assurance mutuelle (taux 80%, plafond 500 000 FC)
2. Facture de 200 000 FC
3. Moteur calcule : part assurance = 160 000 FC, part patient = 40 000 FC
4. Consommation PEC = 160 000 FC / 500 000 FC
5. Facture suivante de 300 000 FC : assurance = 240 000 FC
6. Troisieme facture : plafond atteint, 100% patient

### 22.8 Controle avant realisation
1. Laboratoire appelle `POST /autoriser/patient/:patientId`
2. Moteur verifie les impayes, cautions, prises en charge
3. Retourne AUTHORIZED / REFUSED / INSURANCE / EMERGENCY
4. Laboratoire realise ou refuse l'examen selon le statut

### 22.9 Facturation hors parcours
1. Acces rapide → Nouvelle facture
2. Selection du patient
3. Ajout manuel des lignes de prestation
4. Validation et impression PDF


## 26. Evénement PAIEMENT_ENREGISTRE

### 26.1 Principe
Chaque enregistrement de paiement emet un evenement paiement.enregistre via EventEmitter2.
Cet evenement est ecoute par les modules metier pour declencher des actions automatiques.

### 26.2 Emetteur
- **FacturationService** : apres chaque enregistrerPaiement()

### 26.3 Ecouteurs
| Module | Methode | Action |
|--------|---------|--------|
| Pharmacie | PharmacieService.handlePaiementEnregistre() | Met a jour le statut de la dispensation (COMPLETE/PARTIELLE) |
| Examens | ExamenService.handlePaiementEnregistre() | Invalide le cache pour recalculer les statuts de paiement |

### 26.4 Payload
`	ypescript
{
  factureId: number,
  userId: number,
  montantPaye: number,
  montantRestantApres: number,
  statutFacture: string, // PAYEE, PARTIELLE
  lignesFactureIds: number[]
}
`

## 27. Workflow complet de synchronisation

### 27.1 Prescription → Realisation
`
1. Prescription (Consultation/Ordonnance/Bon Examen)
       |
2. Evenement module metier (consultation.facturable, examen.facturable, etc.)
       |
3. FinancesEventListenerService capture l evenement
       |
4. FacturationService genere la facture automatiquement
       |
5. Caissier enregistre le paiement (enregistrerPaiement)
       |
6. PAIEMENT_ENREGISTRE emis par FacturationService
       |
7. PharmacieService/ExamenService ecoute et debloque
       |
8. Dispensation/Realisation autorisee
`

### 27.2 Statuts de paiement et consequences

| Statut facture | Pharmacie | Labo & Imagerie |
|---------------|-----------|-----------------|
| BROUILLON | Bloquee | Bloque |
| VALIDEE (non payee) | Bloquee | Bloque |
| PARTIELLE | Partiel (lignes payees uniquement) | Partiel (examens payes uniquement) |
| PAYEE | Complet | Complet |

### 27.3 Verification ligne par ligne

**Pharmacie** :
- Chaque ligne de dispensation est liee a une LigneFacture (via dispensationId)
- dispenser() verifie le paiement de chaque ligne individuellement
- L evenement PAIEMENT_ENREGISTRE met a jour automatiquement le statut

**Labo & Imagerie** :
- Chaque examen est lie a une LigneFacture (via examenId)
- ssertExamPaidForRealization() verifie le paiement avant realisation
- getExamPaymentStatuses() calcule isPayee pour chaque examen individuellement
- L evenement PAIEMENT_ENREGISTRE invalide le cache

## 28. Tests d integration

### Fichier de test
acturation.integration.spec.ts — Tests du workflow complet

### Scenarios couverts
- Examen non paye → realisation bloquee
- Examen partiellement paye → seules les lignes reglees sont realisables
- Examen totalement paye → toutes les lignes sont realisables
- Dispensation non payee → dispensation bloquee
- Evenement PAIEMENT_ENREGISTRE emis apres paiement
- Workflow Acte → Facture → Paiement → Deblocage

## 29. Couverture complete de l auto-facturation

Tous les actes facturables sont desormais connectes :

| Evenement | Handler | Service | Statut |
|-----------|---------|---------|--------|
| consultation.facturable | handleConsultationFacturable | genererFactureDepuisConsultation | ✅ |
| hospitalisation.facturable | handleHospitalisationFacturable | genererFactureDepuisHospitalisation | ✅ |
| hospitalisation.jour.facturable | handleHospitalisationJourFacturable | genererFactureJourHospitalisation | ✅ |
| hospitalisation.sortie | handleHospitalisationSortie | genererFactureDepuisHospitalisation | ✅ |
| examen.facturable | handleExamenFacturable | genererFactureDepuisExamen | ✅ |
| dispensation.facturable | handleDispensationFacturable | genererFactureDispensation | ✅ |
| acte-infirmier.facturable | handleActeInfirmierFacturable | genererFactureDepuisActeInfirmier | ✅ |
| acte-chirurgical.facturable | handleActeChirurgicalFacturable | genererFactureDepuisActeChirurgical | ✅ (v5.6.0) |
| hospitalisation.suivi.facturable | handleSuiviHospitalisationFacturable | genererFactureDepuisSuiviHospitalisation | ✅ |
