# Guide utilisateur Mediqora V2 — Formation terrain

> Objectif : former rapidement chaque profil avec des étapes concrètes et vérifiables.  
> Public : admin d’hôpital, médecins, infirmiers, secrétaires, pharmaciens, laborantins.

---

## 1) Comment utiliser ce manuel

Ce guide est organisé par **profil** et par **horizon de temps** :

- **Jour 1** : démarrer sans bloquer le service
- **Semaine 1** : stabiliser les opérations
- **Mois 1** : optimiser la qualité, la sécurité et la performance

Chaque section contient :

- des actions simples
- des points de contrôle
- des erreurs à éviter

---

## 2) Parcours Admin (direction / admin hôpital)

## 2.1 Jour 1 — Mise en route

### Checklist

- [ ] Créer le compte structure (hôpital/clinique)
- [ ] Vérifier l’email de la structure
- [ ] Se connecter avec le compte principal
- [ ] Renseigner les paramètres de base de l’établissement
- [ ] Créer les départements/services
- [ ] Inviter les premiers profils clés :
  - admin local secondaire
  - médecin responsable
  - secrétaire principale

### Contrôles de fin de journée

- [ ] Chaque compte invité a reçu un email
- [ ] Les rôles attribués correspondent aux responsabilités réelles
- [ ] Un test de connexion staff est validé

### Erreurs fréquentes à éviter

- Donner trop de droits “au cas où”
- Partager un compte entre plusieurs personnes
- Oublier la vérification email avant exploitation

---

## 2.2 Semaine 1 — Stabilisation

### Checklist

- [ ] Valider la matrice de permissions par service
- [ ] Définir qui peut créer/modifier/supprimer les données cliniques
- [ ] Paramétrer les circuits de validation (consultation/examens/ordonnances)
- [ ] Contrôler les premiers indicateurs quota (staff, patients, consultations)
- [ ] Organiser une mini-formation par profil (30–45 min)

### Contrôles qualité

- [ ] Les secrétaires ne voient que ce qui est utile à leur mission
- [ ] Les suppressions critiques sont limitées aux rôles autorisés
- [ ] Les actions sensibles sont auditables

---

## 2.3 Mois 1 — Pilotage

### Checklist

- [ ] Revue des comptes inactifs (désactivation)
- [ ] Revue des permissions (principe du moindre privilège)
- [ ] Analyse des blocages quota
- [ ] Ajustement du plan d’abonnement si nécessaire
- [ ] Revue sécurité (MFA, mots de passe, gestion départs)

### KPI recommandés

- Taux de complétude des dossiers
- Délai moyen consultation → examen → ordonnance
- Nombre d’incidents d’accès refusé (positif si contrôle effectif)
- Pourcentage de comptes avec MFA activé

---

## 3) Parcours Médecin / Infirmier (opérations cliniques)

## 3.1 Jour 1 — Prise en main clinique

### Checklist

- [ ] Se connecter avec son compte nominatif
- [ ] Vérifier le service/département d’affectation
- [ ] Ouvrir un dossier patient test
- [ ] Créer une consultation test
- [ ] Prescrire un examen test
- [ ] Générer une ordonnance test

### Points de vigilance

- Toujours rattacher les actes au bon patient
- Toujours documenter les informations essentielles
- Ne pas contourner les étapes de validation

---

## 3.2 Semaine 1 — Routine fiable

### Checklist

- [ ] Utiliser systématiquement les champs structurés (pas uniquement texte libre)
- [ ] Vérifier le statut des examens prescrits
- [ ] Assurer la continuité entre équipe de jour et de garde
- [ ] Corriger les informations erronées via workflow officiel (pas de suppression sauvage)

### Bonnes pratiques

- Une action = une trace claire
- Une prescription = un contexte clinique explicite
- Une validation = un responsable identifiable

---

## 3.3 Mois 1 — Excellence clinique numérique

### Checklist

- [ ] Standardiser les modèles de consultation (service par service)
- [ ] Réduire les doublons de saisie
- [ ] Utiliser les indicateurs pour prioriser les cas
- [ ] Participer à la revue qualité mensuelle

---

## 4) Parcours Secrétariat / Accueil

## 4.1 Jour 1 — Front desk opérationnel

### Checklist

- [ ] Créer/mettre à jour les patients selon les procédures
- [ ] Vérifier identité et coordonnées avant enregistrement
- [ ] Planifier les rendez-vous
- [ ] Orienter les patients vers le bon service

### Règles essentielles

- Pas de modification médicale non autorisée
- Respect strict des données personnelles
- Pas de partage d’écran avec des informations sensibles visibles

---

## 4.2 Semaine 1 — Fluidité administrative

### Checklist

- [ ] Réduire les erreurs d’identité (nom/date/téléphone)
- [ ] Harmoniser les modes de saisie (formats standard)
- [ ] Gérer les rendez-vous manqués/annulés avec traçabilité

---

## 4.3 Mois 1 — Performance accueil

### Checklist

- [ ] Mesurer le temps d’enregistrement moyen
- [ ] Éliminer les causes principales de retour guichet
- [ ] Mettre en place une check-list d’accueil unique

---

## 5) Parcours Pharmacie / Laboratoire

## 5.1 Jour 1

- [ ] Vérifier les accès au périmètre autorisé
- [ ] Lire les prescriptions/examens assignés
- [ ] Mettre à jour les statuts selon traitement réel

## 5.2 Semaine 1

- [ ] Standardiser les validations
- [ ] Contrôler cohérence prescription ↔ dispensation / examen ↔ résultat

## 5.3 Mois 1

- [ ] Revue des délais de traitement
- [ ] Revue des écarts et anomalies

---

## 6) Abonnements et quotas (version opérationnelle)

## 6.1 Plans disponibles

- `free`
- `starter`
- `professional`
- `enterprise`

## 6.2 Quotas typiques suivis

- Staff
- Patients
- Consultations mensuelles
- Hospitalisations actives
- Actes chirurgicaux mensuels
- Usage IA

## 6.3 Réaction en cas de quota proche de la limite

1. Identifier le quota saturé
2. Vérifier s’il existe des données/flux non essentiels à réduire
3. Arbitrer : optimisation interne ou upgrade plan
4. Informer les équipes concernées

---

## 7) Procédures rapides incidents

## 7.1 “Je ne peux pas me connecter”

- Vérifier email/mot de passe
- Vérifier email confirmé
- Vérifier si verrouillage temporaire (trop de tentatives)
- Réinitialiser mot de passe si nécessaire
- Escalader à l’admin si compte désactivé

## 7.2 “Je n’ai pas accès à une action”

- Vérifier le rôle du compte
- Vérifier la ressource et l’action demandée
- Demander validation admin (pas de contournement)

## 7.3 “Lien d’invitation expiré”

- Renvoyer une invitation
- Révoquer l’ancienne invitation
- Tracer l’opération

---

## 8) Sécurité expliquée simplement

- **Compte nominatif uniquement** : une personne = un compte
- **Mot de passe fort** : minimum 12 caractères
- **MFA recommandé** pour profils sensibles
- **RBAC** : chacun voit/fait ce qu’il doit, pas plus
- **Audit** : les actions sensibles sont tracées
- **Offboarding** : désactiver immédiatement les comptes sortants

### Politique minimale recommandée

- Changement de mot de passe périodique
- Revue mensuelle des rôles
- Revue hebdomadaire des comptes inactifs
- Journal d’incidents sécurité

---

## 9) Plan de formation recommandé (90 minutes)

## 9.1 Tronc commun (20 min)

- Vision Mediqora
- Règles sécurité
- Rôles et responsabilités

## 9.2 Ateliers par profil (50 min)

- Admin (15 min)
- Clinique Médecin/Infirmier (20 min)
- Secrétariat + Pharmacie/Labo (15 min)

## 9.3 Validation pratique (20 min)

- Créer un patient
- Créer une consultation
- Lancer un examen
- Générer une ordonnance
- Vérifier un accès refusé (test permission)

---

## 10) Modèle de gouvernance simple

- **Sponsor** : Direction médicale
- **Owner applicatif** : Admin hôpital
- **Référents métier** : 1 par service
- **Rituel** : point hebdo 30 min (incidents, quotas, qualité)

---

## 11) Résumé exécutif

Si vous appliquez ce guide :

1. Vous démarrez vite sans chaos
2. Vous sécurisez les accès et les données
3. Vous stabilisez les flux consultation/examens/ordonnances
4. Vous maîtrisez les quotas avant blocage

Mediqora devient alors un levier d’efficacité clinique et administrative, pas juste un logiciel.
