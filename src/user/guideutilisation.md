# Guide Utilisateur MediQora

### Plateforme de Gestion des Soins de Santé — Documentation Officielle

---

> **À propos de ce guide**
> Ce document est destiné à l'ensemble du personnel utilisant MediQora, des administrateurs aux stagiaires. Chaque section correspond à un module de la plateforme. Lisez attentivement les parties relatives à votre rôle avant votre première connexion.

---

## Table des matières

1. [Démarrage et authentification](#1-démarrage-et-authentification)
2. [Rôles, hiérarchie et autorisations (RBAC)](#2-rôles-hiérarchie-et-autorisations-rbac)
3. [Gestion des patients et file d'attente](#3-gestion-des-patients-et-file-dattente)
4. [La consultation médicale](#4-la-consultation-médicale)
5. [Module soins infirmiers](#5-module-soins-infirmiers)
6. [Hospitalisation et suivi clinique](#6-hospitalisation-et-suivi-clinique)
7. [Bloc opératoire](#7-bloc-opératoire)
8. [Pharmacie et médicaments](#8-pharmacie-et-médicaments)
9. [Facturation et plannings](#9-facturation-et-plannings)
10. [Abonnements et quotas](#10-abonnements-et-quotas)

---

## 1. Démarrage et authentification

### 1.1 Création du compte établissement (Administrateur)

L'ouverture d'un espace MediQora pour un établissement de soins se déroule en trois étapes simples :

1. **Inscription de la structure** : rendez-vous sur la page d'inscription et complétez les informations institutionnelles : nom de l'établissement, type (hôpital, clinique, centre de santé…), adresse postale complète et numéro de téléphone.
2. **Activation** : un lien de vérification est automatiquement envoyé à l'adresse email fournie. Cliquez sur ce lien pour activer la structure. Sans cette étape, aucun accès n'est possible.
3. **Première connexion** : utilisez vos identifiants administrateur. Le mot de passe doit comporter **au minimum 12 caractères**, combinant majuscules, minuscules, chiffres et caractères spéciaux.

### 1.2 Accès du personnel (Staff)

Chaque membre du personnel accède à MediQora via un compte individuel créé par l'administrateur. Celui-ci lui assigne un **rôle précis** qui détermine l'étendue de ses droits (voir section 2).

**Bonnes pratiques de sécurité :**

- Ne communiquez jamais vos identifiants à un collègue.
- Déconnectez-vous systématiquement en quittant votre poste de travail.
- Chaque action — création, modification, validation — est horodatée, signée électroniquement et conservée dans le **journal d'audit** du système. Cette traçabilité est irréversible.

---

## 2. Rôles, hiérarchie et autorisations (RBAC)

MediQora applique un système de contrôle d'accès basé sur les rôles (**RBAC — Role-Based Access Control**). Chaque utilisateur dispose uniquement des accès nécessaires à l'exercice de sa fonction, ni plus ni moins. Ce principe garantit la confidentialité des données médicales et la sécurité de la plateforme.

### 2.1 Vue d'ensemble des rôles

Le système reconnaît quatre grandes familles de rôles :

| Famille                 | Rôles inclus                                                                    |
| :---------------------- | :------------------------------------------------------------------------------ |
| **Administration**      | Admin Hôpital, Médecin Directeur                                                |
| **Corps médical**       | Médecin Chef de Service, Médecin Superviseur, Médecin Simple, Médecin Stagiaire |
| **Corps infirmier**     | Infirmier Chef, Infirmier Superviseur, Infirmier Simple, Infirmier Stagiaire    |
| **Support & Pharmacie** | Secrétaire, Pharmacien, Laborantin                                              |

### 2.2 Description détaillée des rôles

#### Administration

**Admin Hôpital**
Niveau de droits le plus élevé sur les aspects administratifs et systèmes. Gère le personnel, les structures, les abonnements, la facturation et les permissions. Dispose d'un accès exclusif à l'observabilité (métriques, logs) et à la gestion des utilisateurs. **N'a pas accès à la saisie clinique directe** (consultations, prescriptions, examens).

**Médecin Directeur**
Cumule les droits administratifs et cliniques dans leur totalité. Seul avec l'Admin Hôpital à pouvoir supprimer des données cliniques. Supervise les statistiques globales et les tableaux de bord de direction.

#### Corps médical

**Médecin Chef de Service / Médecin Superviseur**
Encadrement de l'équipe médicale. Crée, modifie et valide les consultations, ordonnances et examens. Approuve les traitements. Peut transférer des patients. Accède à l'analyse IA.

**Médecin Simple**
Saisie complète de l'activité clinique propre : consultations, prescriptions, examens. Accès à l'IA. Ne peut pas supprimer de données — cette action est réservée à la direction.

**Médecin Stagiaire**
Droits de lecture clinique complète. La création et modification de contenu s'effectuent sous la supervision d'un médecin senior. Pas d'accès à l'IA ni aux fonctions de suppression.

#### Corps infirmier

**Infirmier Chef / Infirmier Superviseur**
Coordination et validation des soins infirmiers. Peut créer et modifier des consultations, des ordonnances et des examens, et réaliser des exports de données. Accès à l'IA pour l'analyse des consultations.

**Infirmier Simple**
Saisie des soins, suivis et observations. Peut créer et modifier des consultations et des ordonnances. Accès à l'analyse IA. Ne peut pas supprimer de données cliniques.

**Infirmier Stagiaire**
Droits de lecture sur l'ensemble des données cliniques. Exécute les soins sous supervision. Pas d'accès à la création de consultations ni à l'IA.

#### Support & Pharmacie

**Secrétaire**
Gestion administrative : création des dossiers patients, planification des rendez-vous, gestion de la file d'attente, facturation. Accès en lecture aux données cliniques. Pas d'accès à la saisie médicale.

**Pharmacien**
Gestion du stock de médicaments, dispensation sur ordonnance, création et modification des prescriptions. Accès restreint à la facturation pharmacie. Lecture des données cliniques.

**Laborantin**
Traitement des échantillons, saisie et modification des résultats d'analyses. Lecture des données cliniques. Peut exporter les résultats.

### 2.3 Matrice de permissions synthétique

| Module                      | Lecture                                     | Création / Modification                                    | Suppression / Archive         |
| :-------------------------- | :------------------------------------------ | :--------------------------------------------------------- | :---------------------------- |
| **Patients**                | Tous les rôles                              | Médecins, Infirmiers (hors stagiaires), Secrétaires, Admin | Admin & Médecin Directeur     |
| **Consultations**           | Tous les rôles                              | Médecins seniors, Infirmiers seniors                       | Admin & Médecin Directeur     |
| **Validation consultation** | —                                           | Médecins seniors uniquement                                | —                             |
| **Ordonnances**             | Tous les rôles                              | Médecins seniors, Infirmiers seniors, Pharmaciens          | Admin & Médecin Directeur     |
| **Examens**                 | Tous les rôles                              | Médecins, Infirmiers seniors                               | Admin & Médecin Directeur     |
| **Hospitalisations**        | Tous les rôles                              | Médecins uniquement                                        | Admin & Médecin Directeur     |
| **Actes chirurgicaux**      | Tous les rôles                              | Médecins (hors stagiaires)                                 | Admin Hôpital uniquement      |
| **IA & Analyse**            | Médecins seniors, Infirmiers seniors, Admin | —                                                          | —                             |
| **Facturation**             | Admin, Direction, Secrétaires, Pharmaciens  | Secrétaires, Pharmaciens, Admin                            | Super Admin uniquement        |
| **Médicaments (stock)**     | Tous les rôles                              | Médecins & Pharmaciens                                     | Super Admin uniquement        |
| **Rendez-vous**             | Tous + Secrétaires                          | Médecins, Infirmiers seniors, Secrétaires                  | Admin, Direction, Secrétaires |
| **Gestion du staff**        | —                                           | Admin & Médecin Directeur                                  | Admin & Médecin Directeur     |
| **Permissions & rôles**     | —                                           | Admin Hôpital uniquement                                   | Admin Hôpital uniquement      |

> **Important :** Les stagiaires (médicaux et infirmiers) disposent uniquement des droits de lecture clinique. Toute action de saisie ou de modification s'effectue sous la supervision d'un membre senior de leur équipe.

---

## 3. Gestion des patients et file d'attente

### 3.1 Créer un nouveau dossier patient

Le dossier patient est le cœur du système. Il centralise l'intégralité des informations médicales et administratives d'un individu. Sa création est autorisée aux médecins, infirmiers (hors stagiaires), secrétaires et à l'administration.

**Procédure de création :**

1. Naviguez vers **Patients** > **Nouveau Patient**.
2. **Identité :** renseignez le nom, le prénom et la date de naissance. L'âge est calculé automatiquement.
3. **Données médicales critiques :** précisez immédiatement le **groupe sanguin** et la liste des **allergies connues**. Ces informations sont prioritaires et apparaissent en évidence dans tous les écrans cliniques.
4. **Contact d'urgence :** saisissez obligatoirement le nom complet et le numéro de téléphone d'une personne à contacter en cas d'urgence.
5. Cliquez sur **Sauvegarder**. Un identifiant unique (ID) est automatiquement attribué au patient. Cet ID sera utilisé dans toutes les interactions ultérieures.

> **Rappel :** La suppression ou l'archivage d'un dossier patient est une action irréversible réservée à l'Admin Hôpital et au Médecin Directeur.

### 3.2 Gérer la file d'attente

La file d'attente organise la prise en charge des patients dans chaque unité de soins.

**Ajouter un patient à la file :**

1. Le secrétaire sélectionne le patient dans le système et l'ajoute à l'unité concernée (ex. : Urgences, Consultations Externes).
2. Il renseigne un **motif de visite** court mais précis (ex. : _fièvre depuis 48h_, _douleur thoracique_).
3. Il attribue un **niveau de priorité** :
   - `NORMAL` : consultation de routine, sans urgence immédiate.
   - `URGENT` : prise en charge rapide requise.
   - `CRITIQUE` : situation menaçant le pronostic vital — prise en charge immédiate.

**Appel du patient :**
Le médecin ou l'infirmier responsable clique sur **"Appeler le patient"** pour signaler le début de la prise en charge. Cette action est horodatée et visible par l'ensemble de l'équipe.

---

## 4. La consultation médicale

Une consultation peut être initiée par tout médecin senior ou infirmier senior. Elle se déroule en trois étapes structurées.

### 4.1 Étape 1 — Saisie clinique

**Anamnèse**
Décrivez les plaintes principales du patient ainsi que l'histoire de la maladie (début, évolution, facteurs aggravants ou soulageants, antécédents pertinents).

**Signes vitaux**
Renseignez les paramètres suivants (des alertes automatiques se déclenchent si les valeurs sont hors normes) :

- Température (°C)
- Tension artérielle : systolique / diastolique (mmHg)
- Pouls (bpm)
- Saturation en oxygène — SpO2 (%)
- Poids (kg) et Taille (cm) — l'**IMC est calculé automatiquement**

**Examen physique**
Décrivez vos observations par appareil : Tête et Cou, Thorax, Abdomen, Membres. La saisie est libre et permet d'inclure tous les détails cliniques pertinents.

**Scores cliniques (optionnel)**
MediQora intègre plusieurs scores d'évaluation standardisés. Renseignez les données nécessaires pour obtenir un score automatique :

- **GCS / Glasgow** : évaluation de la conscience
- **qSOFA** : dépistage du sepsis
- **Score de Wells** : probabilité de thrombose veineuse profonde ou d'embolie pulmonaire

### 4.2 Étape 2 — Assistance par intelligence artificielle

Cliquez sur **"Analyser avec l'IA"** pour activer l'assistant diagnostique.

Sur la base des informations saisies (anamnèse, signes vitaux, examen physique, scores), l'IA propose :

- une liste de **diagnostics différentiels** classés par probabilité ;
- des **examens complémentaires** suggérés.

> Cette fonctionnalité est réservée aux **médecins seniors et infirmiers seniors**. Son utilisation consomme des **jetons IA** décomptés de votre forfait (voir section 10).

### 4.3 Étape 3 — Prescription et clôture

**Rédiger une ordonnance**

1. Dans le champ de recherche, tapez le nom en DCI (Dénomination Commune Internationale) du médicament.
2. Pour chaque médicament ajouté, renseignez :
   - **Dose** (ex. : 500 mg)
   - **Fréquence** (ex. : 3 fois par jour, toutes les 8 heures)
   - **Durée** (ex. : 7 jours)
3. Répétez l'opération pour chaque médicament de l'ordonnance.

**Clôturer la consultation**

1. Renseignez le **Diagnostic Final** (en utilisant si possible la terminologie CIM-10).
2. Précisez l'**Issue de la consultation** :
   - Retour à domicile
   - Transfert vers une autre unité ou un autre établissement
   - Hospitalisation
3. Cliquez sur **"Valider la consultation"**.

> ⚠️ **La validation d'une consultation est une action définitive et irréversible.** Seule la Direction médicale peut modifier ou supprimer une consultation validée. Vérifiez l'intégralité du dossier avant de confirmer.

---

## 5. Module soins infirmiers

Ce module est dédié à la coordination et à la documentation des soins infirmiers, indépendamment du cycle d'hospitalisation.

### 5.1 Tableau de bord infirmier

À l'ouverture de session, le tableau de bord infirmier affiche en temps réel :

- La **file d'attente des soins urgents**, triée par priorité.
- Les **constantes en attente de prise** pour les patients hospitalisés.
- Les **alertes médicales actives** nécessitant une intervention ou un suivi.

### 5.2 Créer un formulaire d'observation (Unified Observation Form)

Ce formulaire permet de documenter de façon structurée l'état du patient à un instant T.

**Signes vitaux détaillés**

- Renseignez la **tension artérielle** en précisant la **position du patient** (couché ou assis) et le **bras utilisé** (gauche ou droit). Ces informations influencent l'interprétation clinique.

**Oxygénation**

- Si le patient bénéficie d'une oxygénothérapie, cochez la case correspondante et précisez le **débit en L/min**. Indiquez également le dispositif utilisé (lunettes nasales, masque simple, masque haute concentration…).

**Glycémie et douleur**

- Notez le taux de glycémie capillaire (mmol/L ou g/L selon le paramétrage).
- Évaluez la douleur sur l'**Échelle Visuelle Analogique (EVA)** de 0 (aucune douleur) à 10 (douleur maximale imaginable).

**Notes d'observation**

- Rédigez librement vos observations cliniques contextuelles : comportement, plaintes exprimées, aspect général, anomalies constatées. Ces notes sont horodatées et intégrées au dossier médical.

---

## 6. Hospitalisation et suivi clinique

### 6.1 Admettre un patient

L'ouverture d'un dossier d'hospitalisation est réservée aux médecins (hors stagiaires). Pour admettre un patient :

1. Sélectionnez le **patient** dans le système (il doit déjà posséder un dossier).
2. Choisissez l'**unité d'accueil** (ex. : Médecine Interne, Pédiatrie, Chirurgie).
3. Désignez le **médecin responsable** du séjour.
4. Renseignez les informations logistiques : **numéro de chambre** et **numéro de lit**.
5. Saisissez le **motif d'admission** et le **plan de traitement initial** prévu.
6. Validez l'admission. Le patient est désormais visible dans les tableaux de suivi de l'unité.

### 6.2 Renseigner un suivi quotidien (Follow-up)

Chaque membre de l'équipe de garde — médecin ou infirmier senior — peut saisir un suivi. Ce suivi constitue le journal clinique du séjour.

**Choisissez le type de suivi :**

- `VITAL_SIGNS` : relevé des constantes (tension, pouls, température, SpO2…)
- `MEDICATION` : administration ou modification d'un traitement
- `CARE` : soins réalisés (pansement, perfusion, nursing…)
- `OBSERVATION` : note clinique libre sur l'évolution du patient

**Renseignez les détails de l'intervention** : soyez précis, objectif et complet. Ces informations seront lues par les équipes de relève.

**Déclencher une alerte médicale**
Si l'état du patient se dégrade, cochez impérativement **"Alerter le médecin responsable"**. Une notification prioritaire est immédiatement envoyée au médecin en charge du patient.

**Analyse IA de suivi**
Cliquez sur **"Générer l'Analyse IA"** pour obtenir un résumé synthétique des dernières 24 heures et une évaluation de la tendance clinique (Amélioration / Stabilité / Détérioration). Cette fonctionnalité est disponible pour les médecins seniors et les infirmiers seniors, et consomme des jetons IA.

---

## 7. Bloc opératoire

Ce module permet de tracer chaque acte chirurgical avec rigueur et exhaustivité. La création et la modification d'un protocole opératoire sont réservées aux **médecins** (hors stagiaires). La suppression est du ressort exclusif de l'**Admin Hôpital**.

### 7.1 Remplir le protocole opératoire

**Phase pré-opératoire**

- Indiquez l'**indication chirurgicale** justifiant l'intervention.
- Renseignez le **diagnostic pré-opératoire**.
- Évaluez le **score ASA** (risque anesthésique de 1 — patient sain — à 6 — patient en état de mort cérébrale avec don d'organes).

**Phase opératoire**

- Constituez l'**équipe chirurgicale** : chirurgien principal, anesthésistes, assistants (assistants-chirurgiens, IADE, IBODE…).
- Notez l'**heure de début** et l'**heure de fin** de l'intervention (la durée est calculée automatiquement).
- Précisez le **type d'anesthésie** : générale, locorégionale, locale, sédation.
- Rédigez, dans des champs distincts :
  - le **déroulement de l'intervention** (voie d'abord, gestes réalisés, technique utilisée) ;
  - les **constats peropératoires** (découvertes anatomiques, complications éventuelles) ;
  - les **actes posés** (résection, suture, pose d'implants…).

**Phase post-opératoire**

- Confirmez le **diagnostic post-opératoire**.
- Rédigez les **consignes de surveillance** destinées à l'équipe de la salle de réveil (SSPI) et à l'équipe d'hospitalisation.

---

## 8. Pharmacie et médicaments

### 8.1 Gérer le stock de médicaments

La création et la modification de la fiche d'un médicament sont réservées aux **médecins et aux pharmaciens**. La suppression d'une référence est de la compétence du seul **Super Admin**.

Pour créer une fiche médicament, renseignez :

- Le **nom commercial** et la **DCI** (Dénomination Commune Internationale).
- La **forme galénique** (comprimés, ampoules, gélules, sirop, poudre pour perfusion…).
- Le **dosage unitaire** et les numéros de **lots**.
- La **date de péremption** (le système génère une alerte avant expiration).

### 8.2 Créer une dispensation

La dispensation concrétise la délivrance d'un médicament à un patient sur la base d'une ordonnance médicale.

1. Sélectionnez le **patient** concerné et identifiez l'ordonnance correspondante.
2. Cliquez sur **Ajouter un médicament** et commencez à saisir son nom. Le **stock disponible** s'affiche en temps réel à côté de chaque résultat.
3. Indiquez la **quantité délivrée** pour chaque ligne.
4. Rappelez la **posologie** telle qu'elle doit figurer sur l'étiquette du médicament (dose, fréquence, durée, voie d'administration).
5. Cliquez sur **Créer la dispensation**. Le stock est automatiquement mis à jour et l'acte de dispensation est intégré à la facturation.

> Un avertissement s'affiche si la quantité demandée dépasse le stock disponible.

---

## 9. Facturation et plannings

### 9.1 Créer une facture

La création et la modification des factures sont accessibles aux **secrétaires, pharmaciens et administrateurs**.

1. Sélectionnez le **patient** et choisissez la **date** et la **devise** (FC, USD, EUR, selon le paramétrage de l'établissement).
2. Cliquez sur **Ajouter une ligne** pour chaque prestation à facturer.
3. Pour chaque ligne, renseignez :
   - Le **type d'acte** : Consultation, Examen biologique, Examen d'imagerie, Pharmacie, Hospitalisation, Acte chirurgical.
   - Une **description claire** de la prestation (ex. : _Consultation générale du 27/04/2026_).
   - Le **prix unitaire** : le total TTC est calculé automatiquement.
4. Validez la facture pour enregistrer la créance. Vous pouvez ensuite y associer des paiements partiels (acomptes) ou complets.

### 9.2 Créer un planning du personnel

Le module de planning permet d'affecter et d'organiser le personnel soignant et administratif.

1. Sélectionnez le **membre du personnel** et son **département** de rattachement.
2. Définissez la **période** couverte (date de début et date de fin).
3. Précisez le **type d'affectation** :
   - Garde de nuit / Garde de week-end
   - Consultation programmée
   - Bloc opératoire
   - Permanence administrative
4. **Rotations automatiques :** pour gagner du temps, utilisez les modèles de rotation périodique (ex. : _2 jours de garde / 2 jours de repos_). Le système génère l'agenda complet sur la période sélectionnée, que vous pouvez ajuster manuellement si besoin.

---

## 10. Abonnements et quotas

### 10.1 Plans disponibles

MediQora propose plusieurs niveaux d'abonnement adaptés à la taille et aux besoins de chaque établissement : **Free**, **Start**, **Pro**, **Pro+**, et **Entreprise**. Chaque plan définit des limites d'utilisation mensuelle.

### 10.2 Surveiller sa consommation

Accédez au module **Abonnement** pour consulter en temps réel :

- La **progression des quotas** pour les Patients, les Consultations et les Hospitalisations (représentée par une barre de progression colorée).
- Le **solde de jetons IA** restants pour le mois en cours (utilisés lors des analyses en consultation et en suivi hospitalier).

> Lorsqu'une barre de progression vire au rouge, la limite du forfait est proche ou atteinte. De nouveaux actes ne pourront pas être créés dans la catégorie concernée tant que le quota n'aura pas été étendu.

### 10.3 Changer de forfait

Si les limites de votre plan actuel sont insuffisantes pour votre activité, **l'administrateur** peut effectuer une montée en gamme directement depuis le module **Abonnement**, en un seul clic. La mise à jour des quotas est effective immédiatement après la validation du changement.

---

_Documentation MediQora — Version à jour au 27 Avril 2026_
_Pour toute question, contactez le support via le module de messagerie interne de la plateforme._
