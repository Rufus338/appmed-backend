# Guide utilisateur Mediqora

> Version fonctionnelle : Mars 2026  
> Public : directions d’hôpitaux, admins locaux, médecins, infirmiers, secrétaires, pharmaciens, laborantins

---

## 1) Pourquoi Mediqora ? (la solution apportée)

Mediqora est une plateforme de gestion hospitalière qui centralise le parcours de soins dans un seul système :

- **Gestion de la structure** (hôpital/clinique/pharmacie/laboratoire)
- **Gestion du personnel** (staff, rôles, permissions)
- **Gestion patient** (création, suivi, dossier)
- **Flux cliniques** (consultation, examens, ordonnances, hospitalisation)
- **Pilotage opérationnel** (dashboard, traçabilité, audit)
- **Contrôle d’usage** (quotas et abonnements)

### Ce que cela change concrètement

- Moins d’erreurs liées aux fichiers dispersés
- Moins de perte d’information entre services
- Plus de visibilité en temps réel sur les activités médicales
- Plus de sécurité (accès basé rôle + audit)

---

## 2) Vue d’ensemble des profils

## 2.1 Types d’utilisateurs

1. **User (structure/hôpital)** : compte principal de l’établissement
2. **Staff** : personnel rattaché à la structure (médecin, infirmier, secrétaire, pharmacien, etc.)

## 2.2 Rôles staff (exemples)

- `ADMIN_HOPITAL`
- `MEDECIN_DIRECTEUR`, `MEDECIN_CHEF_SERVICE`, `MEDECIN_SUPERVISEUR`, `MEDECIN_SIMPLE`, `MEDECIN_STAGIAIRE`
- `INFIRMIER_CHEF`, `INFIRMIER_SUPERVISEUR`, `INFIRMIER_SIMPLE`, `INFIRMIER_STAGIAIRE`
- `PHARMACIEN`, `LABORANTIN`, `SECRETAIRE`

Chaque rôle a des permissions précises (lecture, création, modification, suppression, validation, etc.).

---

## 3) Démarrage rapide (ordre recommandé)

1. Créer le compte structure (hôpital)
2. Vérifier l’email
3. Se connecter
4. Configurer les informations de base de la structure
5. Inviter/créer le staff
6. Vérifier les rôles et permissions
7. Créer les premiers patients
8. Démarrer consultations → examens → ordonnances
9. Surveiller quotas et plan d’abonnement

---

## 4) Création du compte structure (User)

La page d’inscription est en **3 étapes** :

### Étape 1 – Authentification

- Email
- Nom d’utilisateur
- Mot de passe (sécurisé)
  - minimum 12 caractères
  - au moins 1 majuscule
  - au moins 1 minuscule
  - au moins 1 chiffre
  - au moins 1 caractère spécial

### Étape 2 – Informations structure

- Nom légal
- Numéro d’enregistrement
- Type de structure (hôpital, clinique, etc.)
- Forme juridique

### Étape 3 – Contact

- Adresse
- Téléphone
- Pays
- Ville

Une fois validé, le compte est créé et un email de vérification est envoyé.

---

## 5) Vérification email et activation

Après inscription :

1. Ouvrir l’email reçu
2. Cliquer sur le lien de vérification
3. Le compte passe en état **activé**
4. L’utilisateur peut se connecter

Si le lien est expiré/invalide, la page affiche une erreur et il faut demander un renvoi d’email de vérification.

---

## 6) Connexion (login)

## 6.1 Connexion standard

- Email + mot de passe
- En cas d’erreur : message explicite (identifiants invalides, trop de tentatives, email non vérifié)

## 6.2 Connexion staff multi-structure

Pour certains profils staff, un workflow en 2 temps est possible :

1. Authentification identité
2. Sélection de la structure si la même identité est rattachée à plusieurs établissements

## 6.3 MFA (si activé)

- Saisie d’un code de vérification supplémentaire
- Permet de renforcer la sécurité des comptes sensibles

---

## 7) Gestion du staff

## 7.1 Création / invitation staff

Processus recommandé :

1. L’admin invite un staff via email
2. Le staff ouvre le lien d’invitation
3. Le staff complète son activation (mot de passe + acceptation des conditions)
4. Le compte staff est rattaché à la structure

## 7.2 Bonnes pratiques d’organisation

- Créer les comptes nominativement (pas de comptes partagés)
- Donner le rôle minimum nécessaire
- Désactiver immédiatement les comptes non utilisés

---

## 8) Permissions (RBAC) simplifiées

Le système applique un contrôle d’accès par :

- **Rôle** (ex: infirmier, médecin, admin)
- **Ressource** (patient, consultation, examen, ordonnance, etc.)
- **Action** (créer, lire, modifier, supprimer, valider)

### Exemple simple

- Un secrétaire peut souvent créer/lire des données administratives patient
- Un médecin peut créer/valider une consultation
- La suppression de données critiques est réservée aux rôles de direction/admin

> Principe clé : **moindre privilège** (on donne uniquement ce qui est nécessaire)

---

## 9) Gestion patient (cycle de base)

## 9.1 Créer un patient

- Saisir les informations d’identité
- Compléter les infos administratives et médicales utiles
- Vérifier la cohérence des données

## 9.2 Lire / mettre à jour / archiver

- Les rôles autorisés peuvent consulter et mettre à jour selon permission
- L’archivage est privilégié à la suppression quand la politique l’exige

---

## 10) Consultation, examens, ordonnance (flux clinique)

## 10.1 Consultation

- Créer la consultation
- Documenter symptômes, observations, hypothèses
- Produire une décision clinique

## 10.2 Examens

- Prescrire / demander un examen
- Suivre le statut (demandé, en cours, validé)
- Rattacher le résultat au patient et à la consultation

## 10.3 Ordonnances

- Créer une ordonnance liée au contexte clinique
- Contrôler les permissions de validation/modification
- Assurer la traçabilité des changements

---

## 11) Quotas et plan d’abonnement

Mediqora fonctionne avec des plans de type :

- `free`
- `starter`
- `professional`
- `enterprise`

Chaque plan définit des limites (quotas) sur des axes comme :

- nombre de staff
- nombre de patients
- consultations mensuelles
- hospitalisations actives
- actes chirurgicaux mensuels
- quota d’usage IA

### Comportement attendu

- Alerte avant limite
- Blocage fonctionnel sur certaines actions quand le quota est dépassé
- Invitation à upgrade quand nécessaire

### Conseils gestion quota

- Suivre les indicateurs chaque semaine
- Anticiper le passage au plan supérieur avant saturation
- Former les équipes à l’usage prioritaire des fonctionnalités critiques

---

## 12) Sécurité (expliquée simplement)

La sécurité de Mediqora repose sur plusieurs couches :

## 12.1 Authentification forte

- Mots de passe robustes
- Hash sécurisé côté serveur (pas de mot de passe en clair)
- MFA possible pour renforcer l’accès

## 12.2 Autorisation (qui peut faire quoi)

- Contrôle par rôles et permissions
- Vérification systématique côté backend
- Protection des actions sensibles

## 12.3 Traçabilité et audit

- Journalisation des actions importantes
- Historique utile pour conformité et investigation

## 12.4 Gestion des sessions et tokens

- Tokens d’accès temporaires
- Rotation/renouvellement sécurisé
- Révocation possible selon contexte

## 12.5 Recommandations opérationnelles

- Ne jamais partager son compte
- Activer MFA pour les profils sensibles
- Changer régulièrement les mots de passe
- Désactiver rapidement les comptes sortants
- Revoir les permissions à chaque changement d’équipe

---

## 13) Procédure opérationnelle type (exemple)

### À l’ouverture d’un nouvel hôpital

1. Créer le compte structure
2. Vérifier l’email
3. Configurer les données établissement
4. Créer les départements
5. Inviter le staff clé (admin, direction médicale, secrétariat)
6. Vérifier permissions
7. Former à la création patient + consultation + examens + ordonnances
8. Activer supervision quota/abonnement

---

## 14) FAQ rapide

### Q1. Un staff peut-il appartenir à plusieurs structures ?

Oui, selon configuration, avec sélection de structure au login.

### Q2. Peut-on démarrer avec peu d’utilisateurs ?

Oui. Le système est modulaire et évolue avec votre structure.

### Q3. Que faire si l’email de vérification n’arrive pas ?

Vérifier spam/courrier indésirable, puis renvoyer l’email de vérification.

### Q4. Que se passe-t-il si on atteint un quota ?

Une alerte apparaît puis certaines actions peuvent être bloquées jusqu’à upgrade ou réajustement.

### Q5. Qui peut supprimer des données cliniques ?

Uniquement des rôles élevés autorisés par la politique de permission.

---

## 15) Glossaire simplifié

- **User** : compte principal de la structure
- **Staff** : personnel de la structure
- **RBAC** : gestion des accès par rôles
- **MFA** : authentification à deux facteurs
- **Quota** : limite d’utilisation selon abonnement
- **Audit** : journal des actions réalisées dans le système

---

## 16) Conclusion

Mediqora n’est pas seulement un outil de saisie : c’est un système de coordination hospitalière.

Pour réussir le déploiement :

1. Structurer les rôles dès le départ
2. Former les utilisateurs par parcours métier
3. Suivre les quotas et la sécurité en continu

Si vous souhaitez, on peut maintenant produire la **version 2 “manuel pas-à-pas avec captures d’écran”** (profil par profil : admin, médecin, infirmier, secrétaire, pharmacien).
