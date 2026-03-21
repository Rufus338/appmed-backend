# Guide AppMed Developer Platform avec captures d’écran (pas-à-pas)

> Public: débutant total
>
> Objectif: te guider **écran par écran** pour te connecter, créer une clé API, configurer un webhook, tester OAuth et lire les métriques.

---

## Matériel nécessaire

- Ton navigateur (Chrome/Edge)
- Backend AppMed démarré
- Frontend AppMed démarré
- Un compte staff/user valide

---

## Règles simples pour faire les captures

1. Toujours capturer en plein écran.
2. Ne jamais montrer de mot de passe ni secret complet.
3. Flouter les emails sensibles, tokens, clés, IP publiques.
4. Sauvegarder les images avec des noms propres (ex: `01-login.png`).

---

## Parcours A → Z avec captures à faire

## 1) Connexion à l’application

### Étape 1.1

Action:

- Ouvrir le frontend AppMed

Capture:

- `01-page-login.png`
- Doit montrer le formulaire de connexion

### Étape 1.2

Action:

- Saisir email + mot de passe
- Cliquer Se connecter

Capture:

- `02-login-rempli.png`
- Ne pas exposer le mot de passe (masqué)

### Étape 1.3 (si demandé)

Action:

- Sélectionner la structure

Capture:

- `03-selection-structure.png`

---

## 2) Ouvrir Developer Platform

### Étape 2.1

Action:

- Dans le menu gauche, cliquer **Developer Platform**

Capture:

- `04-menu-developer-platform.png`

### Étape 2.2

Action:

- Vérifier la page `/developer` ouverte

Capture:

- `05-page-developer-overview.png`
- Montrer les onglets: Overview, API Keys, Webhooks, Logs, Usage, Events, Applications, Documentation

---

## 3) Créer une API Key (sandbox)

### Étape 3.1

Action:

- Ouvrir onglet **API Keys**

Capture:

- `06-onglet-api-keys.png`

### Étape 3.2

Action:

- Cliquer créer clé
- Remplir:
  - nom
  - environnement: `sandbox`
  - scopes

Capture:

- `07-form-create-api-key.png`

### Étape 3.3

Action:

- Valider création
- Copier la clé affichée (une seule fois)

Capture:

- `08-api-key-creee.png`
- Masquer partiellement la clé (laisser préfixe visible)

---

## 4) Tester un endpoint API

### Étape 4.1

Action:

- Ouvrir Swagger: `/api/docs`

Capture:

- `09-swagger-home.png`

### Étape 4.2

Action:

- Cliquer Authorize
- Coller `Bearer <token ou key>`

Capture:

- `10-swagger-authorize.png`

### Étape 4.3

Action:

- Tester un endpoint métier (ex: patients)

Capture:

- `11-swagger-request-response.png`
- Montrer code HTTP et réponse JSON

---

## 5) Configurer un Webhook

### Étape 5.1

Action:

- Ouvrir onglet **Webhooks**

Capture:

- `12-onglet-webhooks.png`

### Étape 5.2

Action:

- Créer webhook (nom, URL, événements)

Capture:

- `13-form-webhook.png`

### Étape 5.3

Action:

- Cliquer **Simuler patient.created**

Capture:

- `14-simuler-webhook.png`

### Étape 5.4

Action:

- Vérifier livraison (status success/pending/failed)

Capture:

- `15-webhook-delivery-status.png`

---

## 6) Dead-letter queue et replay

### Étape 6.1

Action:

- Descendre à la section Dead-letter queue

Capture:

- `16-dead-letter-queue.png`

### Étape 6.2

Action:

- Rejouer une livraison dead (si disponible)

Capture:

- `17-replay-delivery.png`

---

## 7) Créer une application OAuth

### Étape 7.1

Action:

- Ouvrir onglet **Applications**

Capture:

- `18-onglet-applications.png`

### Étape 7.2

Action:

- Créer application OAuth
- Remplir redirect URI + scopes + grant types

Capture:

- `19-form-oauth-app.png`

### Étape 7.3

Action:

- Voir `client_id` généré

Capture:

- `20-oauth-app-creee.png`
- Masquer `client_secret`

---

## 8) Tester OAuth Runtime

### Étape 8.1

Action:

- Tester endpoint `/api/developer/oauth/token`

Capture:

- `21-oauth-token-request.png`

### Étape 8.2

Action:

- Tester `/api/developer/oauth/introspect`

Capture:

- `22-oauth-introspect.png`

---

## 9) Lire Logs et Usage

### Étape 9.1

Action:

- Onglet **Logs**

Capture:

- `23-logs-api.png`
- Montrer endpoint, status, latency, trace_id

### Étape 9.2

Action:

- Onglet **Usage**

Capture:

- `24-usage-dashboard.png`
- Montrer total requests, error rate, avg latency

---

## 10) Vérifier les événements

### Étape 10.1

Action:

- Onglet **Events**

Capture:

- `25-events-registry.png`
- Montrer `patient.created`, `consultation.ai_completed`, etc.

---

## 11) Vérifier la doc intégrée

### Étape 11.1

Action:

- Onglet **Documentation**

Capture:

- `26-doc-examples.png`
- Montrer exemples curl/js/python

---

## 12) Observabilité Grafana (Ops)

### Étape 12.1

Action:

- Ouvrir Grafana
- Ouvrir dashboard **AppMed Developer Platform**

Capture:

- `27-grafana-dashboard-global.png`

### Étape 12.2

Action:

- Filtrer par `auth_system=staff`

Capture:

- `28-grafana-auth-staff.png`

### Étape 12.3

Action:

- Filtrer par `auth_system=user`

Capture:

- `29-grafana-auth-user.png`

### Étape 12.4

Action:

- Filtrer par endpoint

Capture:

- `30-grafana-endpoint-filter.png`

---

## 13) Check final (à cocher)

- [ ] Connexion OK
- [ ] Developer Platform visible
- [ ] API key sandbox créée
- [ ] Requête API test OK
- [ ] Webhook simulé
- [ ] Dead-letter vu/replay testé
- [ ] App OAuth créée
- [ ] Token OAuth + introspection OK
- [ ] Logs & usage vus
- [ ] Dashboard Grafana validé

---

## 14) Où ranger tes captures

Dossier conseillé:

- `docs/screenshots/developer-platform/`

Structure recommandée:

- `01-login.png`
- `02-login-rempli.png`
- ...
- `30-grafana-endpoint-filter.png`

---

## 15) Liens utiles

- Guide principal: `docs/DEVELOPER_PLATFORM_GUIDE.md`
- Guide ultra débutant: `docs/GUIDE_DEVELOPER_PLATFORM_DEBUTANT_AZ.md`
- Rotation secrets: `docs/security/DEVELOPER_SECRET_ROTATION_RUNBOOK.md`
