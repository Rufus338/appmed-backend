# Guide d'onboarding — Ajout de personnel (Staff)

Ce guide explique comment ajouter un membre du personnel dans MediQora, avec
les **trois parcours** désormais disponibles : invitation email, création
manuelle directe, et rattachement d'un profil existant à un autre hôpital.

---

## 1. Qui peut faire quoi

| Action | Rôles autorisés |
|---|---|
| Inviter un membre par **email** | Administrateurs habilités à gérer le staff |
| **Ajouter manuellement** un membre | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| Rattacher un profil existant (autre hôpital) | `SUPER_ADMIN`, `ADMIN_HOPITAL`, `MEDECIN_DIRECTEUR` |
| Fusionner deux profils (doublon) | `SUPER_ADMIN` uniquement |

> Le backend reste l'autorité finale : un rôle supérieur ou égal au vôtre ne
> peut pas être attribué (protection contre l'escalade de privilèges). La liste
> des rôles proposés dans le formulaire est donc déjà filtrée.

---

## 2. Parcours A — Inviter par email (inchangé)

1. **Staff → Gestion du Staff**.
2. Cliquez sur **« Inviter par email »**.
3. Renseignez l'email et le rôle, puis validez.
4. Le collaborateur reçoit un lien, vérifie son email, consent au RGPD, définit
   son mot de passe et complète son identité (prénom, nom, téléphone…).

C'est le parcours recommandé quand vous connaissez l'email valide de la personne.

---

## 3. Parcours B — Inscription manuelle (nouveau, sans email obligatoire)

Idéal pour un agent sans email ou pour créer un accès immédiat en main propre.

1. **Staff → Gestion du Staff** → bouton **« Ajouter manuellement »**.
2. Remplissez le formulaire :
   - **Prénom***, **Nom***, Postnom (optionnel)
   - **Identifiant de connexion** : email **et/ou** téléphone au format
     international (ex. `+243976543210`). **Au moins l'un des deux est requis.**
   - Profession, N° d'ordre, Département, Fonction, Matricule (optionnels)
   - **Rôle*** (un seul rôle — règle appliquée)
3. Choisissez le **mode d'activation** :

| Mode | Comportement | Quand l'utiliser |
|---|---|---|
| **Accès immédiat — mot de passe provisoire** | Le compte est **actif** tout de suite. Un mot de passe provisoire (min. 8 caractères) est exigé et **doit être changé** à la 1ʳᵉ connexion. | Vous remettez les accès en personne. |
| **Code à communiquer** | Le compte est **en attente d'activation**. Un **code à 6 chiffres** s'affiche **une seule fois** ; vous le transmettez à la personne. | Sans email/SMS fiable. |
| **Envoi par SMS** | Un code est **envoyé par SMS** au numéro saisi. | Un fournisseur SMS est configuré. |

4. Cliquez sur **« Créer le membre »**.
5. **Important** : le code ou le mot de passe provisoire est affiché **une
   seule fois** (bouton copier). Notez-le avant de fermer.

Le membre apparaît immédiatement dans la liste ; un badge indique
**« En attente d'activation »** tant que le compte n'est pas activé.

---

## 4. Parcours C — Activer un compte en attente (côté membre)

Concerne les créations en mode **Code** ou **SMS**.

1. Le membre ouvre **`/activate-account`** (lien fourni avec le code).
2. Il saisit son **email ou téléphone**, le **code** reçu, puis **choisit son
   mot de passe** (min. 8 caractères, au moins 1 lettre et 1 chiffre).
3. Le compte passe **ACTIVE**, le rattachement devient effectif et il peut se
   connecter normalement.

> Bouton **« Recevoir un code par SMS »** : renvoie un nouveau code au numéro
> associé (si le fournisseur SMS est configuré). Le code n'est jamais affiché
> à l'écran dans ce cas.

---

## 5. Parcours D — Rattacher un staff existant à un autre hôpital

Cas : une personne possède déjà un profil MediQora (créé par un autre
établissement, éventuellement avec un téléphone uniquement). **Son
consentement est obligatoire** avant que le rattachement devienne effectif.

1. Recherchez le profil par **téléphone / email / identifiant public**
   (résultats **masqués** : `J*** D***`, profession, nombre de structures).
2. Lancez le **rattachement** : un **code** est généré (ou envoyé par SMS).
3. Le `StaffMembership` est créé au statut **en attente d'activation**.
4. La personne valide le code (via **`/activate-account`**) → le rattachement
   passe **ACTIVE**.

> Aucune duplication de profil : la personne garde un identifiant unique et un
> seul mot de passe pour tous les hôpitaux.

---

## 6. Règles de sécurité appliquées

- **Unicité du profil** : un email ou un téléphone vérifié = un seul profil
  global, réutilisable par plusieurs hôpitaux.
- **Téléphone normalisé E.164** et unique dès qu'il est vérifié par OTP.
- **Mot de passe** : minimum **8 caractères** + verrouillage progressif après
  plusieurs échecs.
- **Mot de passe temporaire** : changement forcé à la première connexion.
- **Code d'activation** : à 6 chiffres, usage unique, valable 10 minutes,
  5 tentatives maximum, stocké haché, jamais journalisé.
- **Anti-énumération** : les recherches inter-hôpitaux renvoient des données
  masquées et sont limitées, globalement tous établissements confondus.
- **Connexion** : possible par **email OU téléphone**. Un compte non activé est
  refusé avec un message clair.
- **Traçabilité** : chaque création / rattachement / activation est audité.

---

## 7. Configuration (administrateur technique)

Dans `.env` :

```
SMS_WEBHOOK_URL=      # endpoint HTTP recevant { to, message } ; vide = SMS désactivé
SMS_API_KEY=          # clé Bearer optionnelle
DEFAULT_PHONE_COUNTRY=CD   # indicatif par défaut pour les numéros locaux
```

Sans `SMS_WEBHOOK_URL`, le mode **SMS** ne délivre pas de message : utilisez
alors le mode **Code à communiquer**.

---

## 8. Résolution de problèmes

| Symptôme | Cause probable | Solution |
|---|---|---|
| « Un profil existe déjà… utilisez le rattachement » | Email/téléphone déjà connu dans un autre hôpital | Utilisez le **rattachement** (consentement). |
| Le membre ne peut pas se connecter | Compte **en attente d'activation** | Faites-lui activer via `/activate-account` avec le code. |
| Le code ne fonctionne plus | Expiré (10 min) ou déjà utilisé | Générez un nouveau code. |
| Pas de SMS reçu | Fournisseur SMS non configuré | Réutilisez le mode **Code à communiquer**. |
| Le bouton « Ajouter manuellement » est grisé | Rôle non autorisé | Seuls super admin / admin hôpital / médecin directeur. |
| Rôle absent de la liste | Rôle supérieur ou égal au vôtre | Choisissez un rôle inférieur ou contactez un super admin. |
| Doublon de profil (même personne, 2 comptes) | Changement de numéro / faute de frappe | Demandez une **fusion** (super admin). |

---

## 9. Référence API (développeurs)

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| `POST` | `/staff/invite` | Admin | Invitation email (existant) |
| `POST` | `/staff/direct` | Auth staff | Création manuelle |
| `POST` | `/staff/attach` | Auth staff | Rattachement (OTP requis) |
| `POST` | `/staff/attach/verify` | Public | Validation du consentement |
| `GET` | `/staff/directory/search` | Auth staff | Recherche masquée |
| `POST` | `/staff/activation/request-otp` | Public | Renvoyer un code par SMS |
| `POST` | `/staff/activation/activate` | Public | Activer + définir le mot de passe |
| `POST` | `/staff/merge-identities` | Super admin | Fusion de doublons |

Exemple de création manuelle :

```json
POST /staff/direct
{
  "prenom": "Jean",
  "nom": "Dupont",
  "phone": "+243976543210",
  "email": "jean.dupont@hopital.com",
  "role": "INFIRMIER_SIMPLE",
  "onboardingChannel": "CODE"
}
```

Réponse (extrait) :

```json
{
  "identityId": "…",
  "membershipId": "…",
  "accountStatus": "PENDING_ACTIVATION",
  "mustChangePassword": false,
  "activation": { "channel": "CODE", "expiresAt": "…", "code": "654321" }
}
```
