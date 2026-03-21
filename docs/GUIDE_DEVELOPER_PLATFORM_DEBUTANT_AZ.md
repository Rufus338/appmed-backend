# Guide Débutant AppMed Developer Platform (A → Z)

> Objectif : t’aider à te connecter et utiliser la plateforme développeur AppMed **comme si c’était la première fois de ta vie**.
> 
> Ce guide est écrit très simplement, étape par étape.

---

## 0) C’est quoi cette plateforme ?

Imagine que ton application AppMed est une grande maison.

- Les **modules métier** (patients, consultations, examens, etc.) sont les pièces de la maison.
- La **Developer Platform** est la porte officielle pour que d’autres systèmes entrent proprement.

Exemples de systèmes externes : labo, pharmacie, assurance, IA, télémedecine.

---

## 1) Ce qu’il te faut avant de commencer

Tu dois avoir :

1. Un compte AppMed (staff ou user)
2. Le backend AppMed qui tourne
3. Le frontend AppMed qui tourne
4. L’accès à la page Swagger (`/api/docs`)
5. Le rôle autorisé pour la plateforme développeur (souvent admin hôpital)

---

## 2) Les 4 manières de se connecter (important)

AppMed supporte 4 façons d’authentification :

1. **Staff auth** (personnel médical/admin)
2. **User auth** (propriétaire/compte structure)
3. **OAuth client auth** (applications externes)
4. **API Key auth** (serveur à serveur)

### Pour toi au début :

- Tu te connectes d’abord en **staff** ou **user** pour administrer la plateforme.
- Ensuite tu crées des **API Keys** ou des **applications OAuth** pour les intégrations externes.

---

## 3) Première connexion (staff ou user)

### Étape 3.1 — Ouvre l’application web

Va sur ton frontend AppMed (souvent `http://localhost:5173` en local).

### Étape 3.2 — Connecte-toi

- Mets email + mot de passe
- Si workflow staff : choisis ta structure si demandé

### Étape 3.3 — Ouvre le menu Developer Platform

Dans le menu latéral :

- clique **Developer Platform** (`/developer`)

Tu verras les onglets :

- Overview
- API Keys
- Webhooks
- Logs
- Usage
- Events
- Applications
- Documentation

---

## 4) Lire la santé générale (Overview)

Dans **Overview**, tu vois :

- nombre de clés API
- webhooks actifs
- applications OAuth
- nombre d’événements
- trafic des 30 derniers jours
- taux d’erreur

Si un chiffre paraît bizarre (ex: erreurs hautes), va dans **Logs** puis **Webhooks**.

---

## 5) Créer ta première API Key (simple et rapide)

### Quand utiliser API Key ?

Quand un serveur externe doit appeler AppMed directement.

### Étapes

1. Va dans onglet **API Keys**
2. Clique créer
3. Choisis :
   - nom de la clé
   - environnement (`sandbox` ou `production`)
   - scopes (droits)
4. Sauvegarde
5. **Copie la clé tout de suite** (après on ne montre plus la valeur complète)

### Bonnes pratiques

- Commence en `sandbox`
- Donne seulement les scopes nécessaires
- Mets une expiration si possible
- Utilise whitelist IP si disponible

---

## 6) Faire un premier appel API

Tu peux tester depuis Swagger (`/api/docs`) ou Postman.

Principe :

- ajouter `Authorization: Bearer <ta_cle_ou_ton_token>`
- appeler un endpoint métier (`/api/patients`, `/api/consultations`, etc.)

Si ça marche, tu verras les traces dans :

- **Logs**
- **Usage**

---

## 7) Créer un webhook (recevoir des événements automatiquement)

Un webhook = AppMed envoie un message vers ton URL quand quelque chose arrive.

Exemples :

- patient créé
- consultation terminée
- examen validé

### Étapes

1. Va dans **Webhooks**
2. Ajoute :
   - nom
   - URL de destination
   - événements abonnés
3. Sauvegarde
4. Teste avec **Simuler patient.created**

### Vérification signature

AppMed envoie :

- `X-AppMed-Signature`

Ton serveur doit vérifier cette signature pour éviter les faux appels.

---

## 8) Comprendre les retries et la Dead-Letter Queue

Si ton URL webhook est en panne :

1. AppMed réessaie (exponential backoff)
2. Après trop d’échecs, le message passe en **dead-letter**

Dans l’onglet **Webhooks** :

- tu vois la Dead-letter queue
- tu peux rejouer (`replay`) une livraison

---

## 9) Créer une application OAuth (intégration avancée)

OAuth est utile quand une application tierce doit agir avec un cadre standard sécurisé.

### Étapes

1. Va dans **Applications**
2. Crée une app avec :
   - nom
   - redirect URIs
   - scopes
   - grant types (`authorization_code` / `client_credentials`)
3. Sauvegarde
4. Copie `client_id` + `client_secret`

### Flows disponibles

- `authorization_code` (applications avec utilisateur final)
- `client_credentials` (machine-to-machine)

### Test rapide

Utilise endpoint token OAuth puis introspection.

---

## 10) Utiliser la Sandbox

Toujours commencer ici.

Fonctions utiles :

- faux patients : `GET /api/developer/overview/sandbox/fake-patients`
- simulation webhook : `POST /api/developer/webhooks/sandbox/simulate`

Ne passe en production qu’après validation complète.

---

## 11) Lire les logs et métriques

### Logs

Dans **Logs** tu vois :

- endpoint
- méthode
- code HTTP
- latence
- trace_id

Les données médicales sensibles sont masquées automatiquement.

### Usage

Dans **Usage** tu vois :

- total requests
- error rate
- average latency

### Grafana (ops)

Dashboard dédié : `developer-platform-dashboard.json`

Tu peux filtrer par :

- environnement
- `auth_system` (`staff`, `user`, `oauth_client`, `api_key`)
- endpoint

---

## 12) Sécurité (très important)

Règles d’or :

1. Ne jamais exposer tes secrets dans Git
2. Rotation régulière des secrets
3. Limiter les scopes
4. Utiliser sandbox d’abord
5. Vérifier la signature webhook
6. Activer audit & monitoring

Runbook rotation :

- `docs/security/DEVELOPER_SECRET_ROTATION_RUNBOOK.md`

---

## 13) Checklist de démarrage (prête à cocher)

- [ ] Je me connecte en staff/user
- [ ] J’ouvre `/developer`
- [ ] Je crée une API key sandbox
- [ ] Je fais un appel API test
- [ ] Je crée un webhook
- [ ] Je simule `patient.created`
- [ ] Je vérifie Logs + Usage
- [ ] Je crée une application OAuth
- [ ] Je teste token + introspection
- [ ] Je valide Grafana
- [ ] Je prépare passage production

---

## 14) Dépannage rapide

### “401 Unauthorized”

- token/clé manquant(e) ou invalide
- clé révoquée/expirée
- mauvais header Authorization

### “403 Forbidden”

- rôle insuffisant
- scope insuffisant
- IP non autorisée

### Webhook ne reçoit rien

- URL incorrecte
- endpoint externe down
- signature rejetée
- événement non abonné

### Trop d’erreurs dans Grafana

- regarder Top Error Endpoints
- vérifier latence p95
- vérifier auth_system qui échoue

---

## 15) Résumé ultra-court

1. Connecte-toi (staff/user)
2. Crée API key ou OAuth app
3. Teste en sandbox
4. Active webhook + signature
5. Surveille logs/métriques
6. Passe en production proprement

Tu peux maintenant utiliser AppMed Developer Platform de A à Z, même sans expérience avancée.
