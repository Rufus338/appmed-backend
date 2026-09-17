# MediQora On-Premise — Guide complet d'installation et d'exploitation

> **Document dédié.** Ce guide décrit de bout en bout le fonctionnement du déploiement
> on-premise de MediQora, tel qu'implémenté dans le code backend et frontend.
> Il ne décrit **pas** le SaaS existant (inchangé) et n'est pas mélangé à la
> documentation générale.
>
> Dernière mise à jour : 2026-09-17 — aligné sur le module `src/deployment/`.

---

## 0. À lire avant de commencer (périmètre réel)

### Ce qui est DÉJÀ dans le code (ce dépôt)

| Élément | Fichier / table | État |
|---|---|---|
| Entités `deployment_profile`, `deployment_license`, `license_audit_log`, `ai_service_contract`, `ai_usage_log` | `src/deployment/entities/` + migration additive | ✅ |
| Vérification de licence Ed25519 | `src/deployment/license/license-verifier.service.ts` | ✅ |
| Activation / évaluation / révocation de licence | `src/deployment/license.service.ts` | ✅ |
| Empreinte serveur stable | `src/deployment/install-fingerprint.service.ts` | ✅ |
| Heartbeat (cron 6 h + endpoint) | `src/deployment/license-heartbeat.service.ts` | ✅ |
| Point central des droits | `src/deployment/entitlement/entitlement.service.ts` | ✅ |
| Client AI Gateway | `src/deployment/ai/ai-gateway.client.ts` | ✅ |
| Endpoints HTTP | `src/deployment/instance.controller.ts` | ✅ |
| Intégration aux modules métier (quotas, IA, pharmacie, messagerie, planning) | `quota.service.ts`, `subscription*.ts`, guards | ✅ |
| Page d'administration frontend (instance) | `Mediqora-frontend/src/features/deployment/` | ✅ |
| **License Authority** (émission `.lic` + heartbeat) | `src/license-authority/` + table `installation_registry` | ✅ |
| **AI Gateway** (entrée IA, contrat, budget, coûts) | `src/ai-gateway/` + table `ai_gateway_request_log` | ✅ |
| **Console admin centralisée** | `/owner-control/installations` (frontend) | ✅ |

### Services cloud désormais inclus dans ce dépôt

Les deux services sont implémentés dans **ce même dépôt**, à activer uniquement
sur l'instance **CLOUD MediQora** :

1. **License Authority** — génère et signe les `.lic` (clé privée Ed25519),
   tient le registre des installations et répond au heartbeat.
2. **AI Gateway** — seul détenteur des clés fournisseur ; vérifie l'installation,
   le contrat IA, le budget, journalise les coûts et relaie au modèle.

> ⚠️ La clé privée de licence (`MEDIQORA_LICENSE_AUTHORITY_PRIVATE_KEY`) ne doit
> exister **que** sur l'instance cloud. Sans elle, la License Authority est
> désactivée et l'émission renvoie une erreur explicite. Sur un serveur
> hospitalier, elle doit rester **absente**.

> 🔁 Ces deux tables nécessitent la migration
> `20260917000000-CreateLicenseAuthorityAndAiGateway` (`npm run migration:run`).

---

## 1. Vue d'ensemble

```text
                       MEDIQORA
                          │
              ┌───────────┴───────────┐
              │                       │
            CLOUD                 ON-PREMISE
              │                       │
        Subscription              Deployment License
          (plans, quotas)         (Ed25519, signée)
              │                       │
         QuotaService             Entitlements
              │                       │
              └───────────┬───────────┘
                          │
              EntitlementService (point unique)
                          │
                    MediQora Core
                          │
        ┌─────────────────┴─────────────────┐
        │                                   │
   AI Gateway (cloud)              License Authority (cloud)
        │                                   │
   Provider IA                    Génération / heartbeat / révocation
```

**Règle d'or de rétrocompatibilité :** si aucune ligne n'existe dans
`deployment_profile`, le mode est `CLOUD` et **tout** se comporte exactement
comme le SaaS actuel. Aucun hôpital existant n'est affecté.

---

## 2. Les 4 notions à ne jamais confondre

| Notion | Où elle vit | Ce qu'elle gère | Requise en CLOUD | Requise en ON_PREMISE |
|---|---|---|---|---|
| **Deployment** | `deployment_profile` | Mode `CLOUD` / `ON_PREMISE`, `installation_id`, empreinte | Non (défaut CLOUD) | Oui |
| **SaaS Subscription** | `subscription` | Plans, quotas, durée | Oui | **Jamais créée** |
| **Deployment License** | `deployment_license` | Application autorisée, fonctionnalités, limites, expiration, IA autorisée | Non | Oui |
| **AI Service Contract** | `ai_service_contract` | IA activée/suspendue, budget, quota, expiration | Via plan SaaS | Oui (miroir local poussé par heartbeat) |

Décision clé : **une licence active n'implique pas que l'IA est active**.

```text
License = ACTIVE  +  AI = SUSPENDED   →   clinique OK, IA OFF
```

---

## 3. Prérequis serveur de l'hôpital

- Système Linux (recommandé) ou Windows Server.
- Node.js (version supportée par le backend) et le backend MediQora.
- **PostgreSQL hébergé chez l'hôpital** (base dédiée à cette instance).
- Accès réseau sortant HTTPS vers :
  - le serveur de licences MediQora (heartbeat) — **optionnel mais recommandé** ;
  - l'AI Gateway MediQora — **nécessaire uniquement pour l'IA**.
- Aucun accès entrant depuis Internet n'est requis.
- Les données patients ne quittent jamais le serveur de l'hôpital.
- **La clé privée Ed25519 n'est JAMAIS présente sur ce serveur.**

> Le fonctionnement clinique ne dépend **jamais** du heartbeat : une coupure
> Internet n'arrête pas MediQora (voir section 7).

---

## 4. Variables d'environnement

### 4.1 Mode de déploiement (obligatoire)

| Variable | Valeur | Rôle |
|---|---|---|
| `MEDIQORA_DEPLOYMENT_MODE` | `ON_PREMISE` | Force le mode si `deployment_profile` est vide. En CLOUD : ne pas définir. |

### 4.2 Licence (obligatoire)

| Variable | Exemple | Rôle |
|---|---|---|
| `MEDIQORA_LICENSE_PUBLIC_KEYS` | `{"mediqora-2026-01":"<base64 DER/PEM>"}` | **Clé publique** Ed25519 par `key_id` (rotation possible). Aucun secret. |
| `MEDIQORA_LICENSE_PUBLIC_KEY` + `MEDIQORA_LICENSE_KEY_ID` | `<clé>` + `mediqora-2026-01` | Variante mono-clé si la map n'est pas utilisée. |

### 4.3 Empreinte serveur (recommandé)

| Variable | Défaut | Rôle |
|---|---|---|
| `MEDIQORA_INSTALLATION_FINGERPRINT` | calculé | Force l'empreinte (sinon : platform + arch + hostname + machine-id + sel). |
| `MEDIQORA_INSTANCE_SALT` | fichier `instance-salt` | Sel persistant ; à conserver lors d'une migration. |
| `MEDIQORA_DATA_DIR` | `<cwd>/data` | Répertoire du sel d'instance. |

### 4.4 Synchronisation cloud / heartbeat (recommandé)

| Variable | Défaut | Rôle |
|---|---|---|
| `MEDIQORA_LICENSE_SERVER_URL` | `https://api.mediqora.org/api/license-authority` | Base URL de la License Authority. Si absente → heartbeat désactivé. |
| `MEDIQORA_LICENSE_SERVER_CREDENTIAL` | — | Credential d'installation (distinct de `installation_id`). |
| `MEDIQORA_LICENSE_SERVER_TIMEOUT_MS` | `15000` | Timeout HTTP du heartbeat. |
| `MEDIQORA_LICENSE_OFFLINE_GRACE_DAYS` | `45` | Fenêtre hors ligne avant passage en lecture seule (si heartbeat configuré). |
| `MEDIQORA_READONLY_GUARD_ENABLED` | `true` | Verrou global : en lecture seule, toutes les écritures sont refusées (sauf auth, instance, licence, heartbeat). Mettre `false` uniquement en urgence. |
| `MEDIQORA_APP_VERSION` | auto | Force la version applicative envoyée au cloud (sinon lue dans `package.json`). |
| `MEDIQORA_BUILD_FINGERPRINT` | auto | Force l'empreinte de build envoyée au cloud (sinon calculée sur `dist/`). Utile en CI. |

### 4.5 IA (obligatoire pour l'IA)

| Variable | Défaut | Rôle |
|---|---|---|
| `MEDIQORA_AI_GATEWAY_URL` | `https://api.mediqora.org/api/ai-gateway` | Base URL de l'AI Gateway. |
| `MEDIQORA_AI_GATEWAY_CREDENTIAL` | — | Credential d'installation pour la Gateway. |
| `MEDIQORA_AI_GATEWAY_TIMEOUT_MS` | `120000` | Timeout HTTP de l'appel IA via la Gateway. |
| `OPENAI_MODEL` | `gpt-5-mini` | Nom de modèle **transmis** à la Gateway. |
| `OPENAI_FAST_MODE` | `false` | `true` → timeout client 20 s et plafond de tokens réduit. |
| `OPENAI_MAX_TOKENS` / `OPENAI_MAX_COMPLETION_TOKENS` | `4000/8000` | Plafond de génération (rapidité). |
| `OPENAI_LIGHT_PROMPT` / `OPENAI_SUMMARY_ONLY` | `false` | Prompts réduits (réponses plus rapides). |

### 4.6 Interdits sur le serveur de l'hôpital

```
OPENAI_API_KEY        ❌  jamais
ANTHROPIC_API_KEY     ❌  jamais
Clé privée de licence ❌  jamais
```

### 4.7 Variables côté instance CLOUD MediQora (autorité + gateway)

| Variable | Défaut | Rôle |
|---|---|---|
| `MEDIQORA_LICENSE_AUTHORITY_PRIVATE_KEY` | — | **Clé privée Ed25519** (base64 DER/PKCS8 ou PEM). Active la License Authority. |
| `MEDIQORA_LICENSE_KEY_ID` | `mediqora-authority` | Identifiant de clé inscrit dans les licences (`key_id`). |
| `AI_GATEWAY_OPENAI_API_KEY` | `OPENAI_API_KEY` | Clé fournisseur de l'AI Gateway (cloud uniquement). |
| `AI_GATEWAY_OPENAI_BASE_URL` | `OPENAI_BASE_URL` | Base URL du fournisseur. |
| `AI_GATEWAY_DEFAULT_MODEL` | `OPENAI_MODEL` | Modèle par défaut si l'installation n'en impose pas. |
| `AI_GATEWAY_FORCE_MODEL` | — | Impose un modèle à toutes les installations (recommandé en production). |
| `AI_GATEWAY_MAX_TOKENS` | — | Plafond de tokens appliqué par la Gateway (rapidité). |
| `AI_GATEWAY_USD_PER_1K_TOKENS` | `0` | Prix pour le contrôle de budget (`0` = contrôle désactivé). |
| `MEDIQORA_APPROVED_BUILD_FINGERPRINTS` | — | Liste d'empreintes de build approuvées (séparées par des virgules). Hors liste ⇒ `BUILD_MODIFIED`. |
| `MEDIQORA_APPROVED_BUILD_FINGERPRINT` | — | Variante mono-empreinte. |
| `MEDIQORA_EXPECTED_APP_VERSION` | — | Version attendue ; un écart déclenche l'anomalie `APP_VERSION_MISMATCH`. |

---

## 5. Procédure d'installation, étape par étape

### Phase A — Côté MediQora Cloud

1. Créer l'hôpital (le `User` / tenant) comme d'habitude.
2. Noter son `structure_public_id` (le `publicId` de la structure).
3. Préparer l'image/bundle on-premise contenant **uniquement la clé publique** de licence.

### Phase B — Installation sur le serveur de l'hôpital

1. Installer PostgreSQL localement et créer la base MediQora.
2. Déployer le backend + le frontend.
3. Configurer `.env` :
   - `MEDIQORA_DEPLOYMENT_MODE=ON_PREMISE`
   - `MEDIQORA_LICENSE_PUBLIC_KEYS=...`
   - `MEDIQORA_INSTANCE_SALT=...` (à conserver)
   - les variables IA et heartbeat (sections 4.4 / 4.5)
   - la configuration base de données et JWT habituelle
4. Démarrer la base puis le backend.
5. **Récupérer l'identité de l'instance** :
   `GET /api/instance` → noter `installationId` et `installFingerprint`.
   - En mode `ON_PREMISE`, ce premier appel **matérialise le profil local** et
     génère un `installation_id` (UUID) ainsi que l'empreinte serveur.
   - Ce sont **ces deux valeurs** qu'il faut transmettre à MediQora pour
     l'émission de la licence.
   - En `CLOUD`, aucun profil n'est créé (rétrocompatibilité préservée).
6. Exécuter la migration si nécessaire (tables du module `deployment`).

### Phase C — Émission et activation de la licence

1. **Depuis la console admin** : `/owner-control/installations`
   - enregistrer l'installation (structure, nom, contact) → un **credential**
     est affiché **une seule fois** ; le transmettre à l'hôpital
     (`MEDIQORA_LICENSE_SERVER_CREDENTIAL` et `MEDIQORA_AI_GATEWAY_CREDENTIAL`) ;
   - vérifier/copier la **clé publique** affichée vers la configuration on-premise
     (`MEDIQORA_LICENSE_PUBLIC_KEYS`) ;
   - saisir l'`installation_id` et l'`installFingerprint` remontés par l'hôpital
     (via `GET /api/instance`) ;
   - générer la licence (durée, grâce, `aiEntitlement`) → télécharger le `.lic`,
     ou cocher « livrer au prochain heartbeat ».
2. Le fichier **`.lic`** est signé Ed25519 côté cloud.
3. Activer la licence, au choix :
   - **UI** : `/parametres/instance` → coller le contenu `.lic` → « Activer la licence » ;
   - **API** :
     ```
     POST /api/instance/license/activate
     Authorization: Bearer <JWT admin>
     { "licenseFile": "<contenu .lic ou JSON blindé>" }
     ```
4. Résultat attendu : `licenseState = VALID`, `deploymentModeLocked = true`,
   `installation_id` et `installFingerprint` enregistrés, ancienne licence
   passée en `SUPERSEDED` en cas de renouvellement.

### Phase D — Configuration de l'IA

1. Dans la console admin (`/owner-control/installations`), sélectionner
   l'installation → **Contrat IA** : statut `ACTIVE`, requêtes incluses, budget
   USD/mois, dépassement autorisé, expiration.
2. Le `credential` d'installation (émis en Phase C) sert pour la Gateway.
3. Renseigner côté hôpital `MEDIQORA_AI_GATEWAY_URL` et
   `MEDIQORA_AI_GATEWAY_CREDENTIAL`, puis redémarrer le backend.
4. Vérifier : `GET /api/instance/entitlements` → `ai.enabled = true`.

### Phase E — Vérifications de mise en service

```bash
# 1. Santé
GET /api/health

# 2. État de l'instance
GET /api/instance
# → deploymentMode=ON_PREMISE, license.licenseState=VALID, writeAllowed=true

# 3. Droits effectifs
GET /api/instance/entitlements
# → source=ON_PREMISE, limits.* = -1 (illimité), ai.enabled=true

# 4. Synchronisation cloud (si configurée)
POST /api/instance/heartbeat
# → { ok: true }  (ou skipped + reason si non configuré)
```

---

## 6. Ce qui se passe concrètement dans le code

### 6.1 Un hôpital CLOUD (inchangé)

- Pas de ligne `deployment_profile` → `DeploymentService.getMode()` = `CLOUD`.
- `EntitlementService` délègue au provider SaaS (`PlanConfigCloudEntitlementProvider`),
  qui lit `subscription` + `subscription-plan.config.ts`.
- `SubscriptionService` / `QuotaService` fonctionnent exactement comme avant.

### 6.2 Un hôpital ON_PREMISE

- Au premier `GET /api/instance`, un `deployment_profile` est créé avec un
  `installation_id` (UUID) et l'empreinte serveur calculée localement.
- `DeploymentService.getMode()` = `ON_PREMISE`.
- `SubscriptionService.getOrCreateDefaultSubscription` et
  `QuotaService.getOrCreateSubscription` retournent un abonnement **transitoire
  non persisté** (plan `ENTERPRISE`) : **aucun essai FREE/TRIALING n'est créé**.
- `QuotaService.getEffectiveLimit` et `SubscriptionService.checkLimits` lisent les
  limites de **la licence** (absent = `-1` illimité).
- `EntitlementService` renvoie les droits depuis la licence :
  - carte `features` renseignée → clé absente = **refusée** ;
  - carte `features` absente/vide → **tous** les modules accordés ;
  - limites absentes → **illimité**.
- Guards `PharmacyGuard` / `StaffMessagingGuard` et `requireScheduleAccess`
  consultent l'entitlement au lieu du plan SaaS.
- `SubscriptionIaQuotaService` exige **licence ET contrat IA**.
- `IAService` / `FollowUpIAService` appellent l'**AI Gateway** au lieu d'OpenAI.

---

## 7. Cycle de vie : expiration, hors ligne, révocation

### 7.1 Dégradation progressive

| État | Déclencheur | Comportement |
|---|---|---|
| `VALID` | licence valide | Fonctionnement normal, IA selon contrat |
| `GRACE` | `now > expires_at` | Fonctionnement complet + avertissements ; IA désactivée par politique |
| `READ_ONLY` | `now > expires_at + grace_period_days` | **Toutes** les écritures sont bloquées par un verrou global (intercepteur de licence) ; restent autorisés : authentification, lectures, exports, rapports, sauvegardes, état de licence, activation/renouvellement, heartbeat |
| `UNLICENSED` | aucune licence | Mode restreint (jamais illimité) |
| `READ_ONLY` (révoquée) | `status = REVOKED` | Révocation MediQora prioritaire |
| `READ_ONLY` (hors ligne) | `lastSeen > OFFLINE_GRACE_DAYS` (si heartbeat configuré) | La révocation/renouvellement cloud est considérée non appliquée |

La grâce par défaut est **30 jours**, configurable dans la licence
(`grace_period_days`) ; la fenêtre hors ligne est **45 jours** par défaut
(`MEDIQORA_LICENSE_OFFLINE_GRACE_DAYS`).

### 7.2 Coupure Internet

- Le clinique continue (patients, consultations, hospitalisations, suivis,
  pharmacie, planning, messagerie) selon la licence locale.
- Indisponibles : IA cloud, heartbeat, synchronisation, mises à jour, monitoring.
- Le heartbeat n'est **jamais** sur le chemin critique d'une opération clinique.

### 7.3 Sécurité anti-falsification (résumé)

- `expires_at`, `features`, `limits`, `ai_entitlement`, `installation_id`,
  `license_generation`, `deployment_mode` sont **dans le payload signé** : les
  modifier en base invalide la signature → `READ_ONLY`.
- Les droits et dates exposés viennent du **payload signé**, pas des colonnes SQL.
- `license_generation` est monotone (anti-retour à une ancienne licence).
- L'`installation_id` + l'empreinte serveur empêchent la copie vers un autre serveur.
- L'IA est décidée côté Gateway : impossible de la débloquer en modifiant la base locale.

---

## 8. L'IA : quel modèle, et comment la rendre rapide

### 8.1 Qui appelle quoi

```text
Médecin → Backend on-prem → (credential installation) → AI Gateway MediQora
                                                              │
                                                     Province / modèle
                                                              │
                                                         Réponse
```

- L'installation envoie : `POST {MEDIQORA_AI_GATEWAY_URL}/v1/completions`
  avec les en-têtes `x-mediqora-installation-id` et
  `x-mediqora-installation-credential`, et un corps
  `{ model, messages, maxTokens, temperature, metadata }`.
- La Gateway **détient les clés fournisseur** (OpenAI, etc.) et choisit/relaie le
  modèle. Elle renvoie `{ content, model?, tokensUsed?, requestId? }`.
- Côté on-prem, aucune clé fournisseur n'est nécessaire.

### 8.2 Quel modèle est utilisé ?

- Le backend on-prem transmet la valeur de `OPENAI_MODEL` (défaut `gpt-5-mini`).
- **La Gateway est l'autorité finale** : elle peut honorer ce `model`, le mapper,
  ou l'ignorer et imposer son propre modèle. C'est le bon endroit pour décider
  du modèle réellement utilisé, sans redéployer chez les hôpitaux.
- Recommandation : que la Gateway serve par défaut un modèle **rapide et
  économique** (ex. `gpt-5-mini` ou `gpt-4o-mini`) et réserve un modèle plus
  puissant à des modules précis si nécessaire.

### 8.3 Comment configurer pour des réponses rapides

Le chemin on-prem → Gateway ajoute un aller-retour réseau. Pour que la réponse
reste rapide :

1. **Choisir un modèle rapide** côté Gateway (c'est le premier facteur).
2. **Héberger la Gateway dans la même région que le fournisseur** et proche des
   hôpitaux (latence réduite). Éviter les allers-retours inter-continentaux.
3. **Activer le mode rapide on-prem** :
   ```
   OPENAI_FAST_MODE=true
   OPENAI_MAX_TOKENS=4000
   OPENAI_MAX_COMPLETION_TOKENS=4000
   ```
   → moins de tokens générés, timeout client réduit à 20 s.
4. **Réduire le prompt** si la qualité le permet :
   `OPENAI_LIGHT_PROMPT=true` ou `OPENAI_SUMMARY_ONLY=true`.
5. **Régler le timeout** : `MEDIQORA_AI_GATEWAY_TIMEOUT_MS` (défaut 120 s).
   En mode rapide, la valeur utile est plus basse côté client.
6. **Réutiliser les connexions HTTP** et éviter les DNS lents (TLS + keep-alive).
   Le backend force déjà `IPv4-first` au démarrage.
7. **Plafonner le budget de tokens** dans le contrat IA : un plafond bas rend la
   réponse plus rapide et le coût maîtrisé.
8. **Éviter les gros prompts** : le service avertit déjà au-delà de ~8000 tokens
   estimés.

> ⚠️ Le streaming n'est pas implémenté : la réponse arrive en un bloc, donc le
> temps perçu dépend surtout du modèle et du plafond de tokens. C'est le levier
> n°1 à régler côté Gateway. Une évolution vers le streaming est possible plus tard.

### 8.4 IA désactivée proprement

Si `ai_service_contract.status` n'est pas `ACTIVE` (ou expiration dépassée) :

- réponse locale immédiate « service IA non actif » ;
- **aucun appel réseau** ;
- le reste de l'application continue de fonctionner selon la licence.

---

## 9. Renouvellement, migration serveur, révocation

### 9.1 Renouvellement

1. Le heartbeat remonte `expires_at` et `license_generation`.
2. MediQora facture le contrat mensuel puis émet une licence `generation + 1`.
3. Livraison : push via heartbeat, ou fichier `.lic` à activer manuellement.
4. L'ancienne licence passe `SUPERSEDED` (conservée pour audit).

### 9.2 Migration légitime vers un nouveau serveur

1. L'empreinte change → `FINGERPRINT_MISMATCH` attendu.
2. Utilitaire : contacter MediQora avec le nouvel `installFingerprint`.
3. MediQora réémet une licence liée à la nouvelle empreinte.
4. Activer la nouvelle licence : le HWM de génération empêche tout retour arrière.

> Conserver `MEDIQORA_INSTANCE_SALT` lors d'une migration réduit les changements.

### 9.3 Révocation

- MediQora renvoie `revoked: true` au heartbeat → `license_audit_log` = `REVOKED`,
  licence marquée `REVOKED`, état `READ_ONLY`.
- Si l'installation est hors ligne, la révocation s'applique à l'expiration de la
  fenêtre hors ligne (section 7.1).

---

## 10. Dépannage rapide

| Symptôme | Cause probable | Action |
|---|---|---|
| `deploymentMode` reste `CLOUD` | `MEDIQORA_DEPLOYMENT_MODE` absent ou `deployment_profile` vide | Définir `ON_PREMISE`, redémarrer |
| Activation refusée `UNKNOWN_KEY` | `MEDIQORA_LICENSE_PUBLIC_KEYS` absent/mal formé | Vérifier la clé publique et le `key_id` |
| `SIGNATURE_INVALID` | Fichier altéré ou mauvaise clé | Re-télécharger la licence, vérifier la clé |
| `INSTALLATION_MISMATCH` | Licence émise pour une autre installation | Fournir le bon `installation_id` |
| `FINGERPRINT_MISMATCH` | Serveur changé / empreinte différente | Réémission (section 9.2) |
| `GENERATION_ROLLBACK` | Licence plus ancienne que le HWM | Utiliser la licence la plus récente |
| IA ne fonctionne pas, aucune clé OpenAI | Gateway non configurée | Renseigner URL + credential Gateway |
| IA indisponible malgré licence VALID | Contrat IA non `ACTIVE` | Corriger le contrat IA |
| Passé en `READ_ONLY` sans expiration | Heartbeat configuré mais hors ligne > 45 j | Rétablir la connexion / heartbeat |
| Heartbeat `skipped` | URL ou credential manquant, ou mode CLOUD | Vérifier `MEDIQORA_LICENSE_SERVER_*` |
| Frontend ne voit pas les droits | Enveloppe de réponse non dépliée | Le frontend gère `{status,data,timestamp}` |

---

## 11. Services cloud implémentés (License Authority & AI Gateway)

Ces services sont **dans ce dépôt** :

- `src/license-authority/` → routes publiques `/api/license-authority/v1/*` et
  routes admin `/api/license-authority/*` (JWT + compte user admin).
- `src/ai-gateway/` → route installation `/api/ai-gateway/v1/completions` et
  routes admin `/api/ai-gateway/*`.

> Les URLs côté hôpital doivent donc être :
> `MEDIQORA_LICENSE_SERVER_URL=https://api.mediqora.org/api/license-authority`
> et `MEDIQORA_AI_GATEWAY_URL=https://api.mediqora.org/api/ai-gateway`.

### 11.1 License Authority

**Émission de licence** (hors ligne, outil interne) : produit un `.lic`
contenant l'enveloppe signée :

```json
{
  "keyId": "mediqora-2026-01",
  "payloadRaw": "{... JSON canonique signé ...}",
  "signature": "<base64 Ed25519>"
}
```

Le `payloadRaw` contient : `license_id`, `key_id`, `license_type`, `edition`,
`structure_public_id`, `installation_id`, `install_fingerprint`,
`deployment_mode`, `issued_at`, `not_before`, `expires_at`,
`grace_period_days`, `license_generation`, `features`, `limits`,
`ai_entitlement`. Le `.lic` peut être blindé :

```
-----BEGIN MEDIQORA LICENSE-----
<base64 de l'enveloppe JSON>
-----END MEDIQORA LICENSE-----
```

**Heartbeat** — `POST {MEDIQORA_LICENSE_SERVER_URL}/v1/heartbeat`

```
Headers:
  x-mediqora-installation-id: <installation_id>
  x-mediqora-installation-credential: <credential>

Body:
  { "installationId": "...", "licenseGeneration": 2, "licenseState": "VALID" }

Réponse (tous les champs optionnels) :
  {
    "revoked": false,
    "aiContract": {
      "status": "ACTIVE",
      "providerMode": "CLOUD",
      "includedRequests": 2000,
      "monthlyBudgetUsd": 300,
      "overageAllowed": false,
      "expiresAt": "2027-01-01T00:00:00Z"
    },
    "license": "<même enveloppe signée, si renouvellement>"
  }
```

### 11.2 AI Gateway

`POST {MEDIQORA_AI_GATEWAY_URL}/v1/completions`

```
Headers:
  x-mediqora-installation-id: <installation_id>
  x-mediqora-installation-credential: <credential>

Body:
  { "model": "gpt-5-mini", "messages": [...], "maxTokens": 4000,
    "temperature": 0, "metadata": { "source": "IAService" } }

Réponse :
  { "content": "...", "model": "gpt-5-mini",
    "tokensUsed": 1234, "requestId": "abc-123" }
```

La Gateway (implémentée) authentifie l'installation, vérifie le contrat IA et le
budget/quota, choisit le modèle, journalise les coûts dans
`ai_gateway_request_log`, puis relaie au fournisseur.

**Routes admin associées** (JWT + compte user admin) :

```
GET  /api/license-authority/config
GET  /api/license-authority/installations
POST /api/license-authority/installations
GET  /api/license-authority/installations/:installationId
POST /api/license-authority/installations/:installationId/status
POST /api/license-authority/installations/:installationId/ai-contract
POST /api/license-authority/installations/:installationId/license
GET  /api/ai-gateway/usage
GET  /api/ai-gateway/logs
GET  /api/license-authority/anomalies
```

### 11.3 Remontée des anomalies (anti-fraude)

À chaque heartbeat, l'installation envoie `anomalies: [{ type, detail, occurredAt }]`
pour les événements suspects des dernières 24 h (`SIGNATURE_INVALID`,
`FINGERPRINT_MISMATCH`, `GENERATION_ROLLBACK`, `CLOCK_ANOMALY`,
`VERIFICATION_FAILED`). Le cloud les stocke dans `installation_anomaly`
(dédupliquées) et les expose dans la console admin → section
« Anomalies détectées ». Aucune action n'est bloquante : c'est de la
**détection**, pas une sanction automatique.

**Intégrité du binaire** : chaque heartbeat envoie aussi `appVersion` et
`buildFingerprint`. Le cloud les compare aux empreintes approuvées
(`MEDIQORA_APPROVED_BUILD_FINGERPRINTS`) et affiche une pastille
`Build vérifiée / Build modifiée / Build inconnue`. Une empreinte hors liste
ajoute automatiquement l'anomalie `BUILD_MODIFIED`.

---

## 12. Checklist avant mise en production

- [ ] `MEDIQORA_DEPLOYMENT_MODE=ON_PREMISE` défini et vérifié via `GET /api/instance`.
- [ ] Clé publique de licence installée ; clé privée **absente** du serveur.
- [ ] Aucune `OPENAI_API_KEY` / clé fournisseur sur le serveur hospitalier.
- [ ] Licence activée → `licenseState = VALID`, `deploymentModeLocked = true`.
- [ ] `GET /api/instance/entitlements` renvoie les droits attendus.
- [ ] Contrat IA `ACTIVE` et `ai.enabled = true` (ou volontairement `false`).
- [ ] Heartbeat configuré et `POST /api/instance/heartbeat` renvoie `ok: true`.
- [ ] Sauvegarde PostgreSQL locale + copie de la licence et du sel d'instance.
- [ ] Test de coupure Internet : le clinique continue, l'IA se coupe proprement.
- [ ] Test de dégradation : licence expirée → `GRACE`, puis `READ_ONLY`.
- [ ] Vérifier que le SaaS existant (hôpitaux sans `deployment_profile`) est inchangé.

---

## 13. Console d'administration centralisée

Accès : **`/owner-control/installations`** (compte `user` avec rôle `admin`).

Elle permet de tout centraliser :

1. **Clé publique de licence** — état de la License Authority, `key_id`, clé
   publique à copier dans la config des installations.
2. **Enregistrer une installation** — retourne le **credential** (affiché une
   seule fois) à remettre à l'hôpital.
3. **Installations** — liste : nom, `installation_id`, statut (Active /
   Suspendue / Révoquée), statut IA, génération de licence, dernière synchro.
4. **Licence** — durée, grâce, livraison au prochain heartbeat, génération et
   **téléchargement du `.lic`**.
5. **Contrat IA** — statut, requêtes incluses, budget USD/mois, dépassement.
6. **Consommation IA (30 jours)** — requêtes et tokens par installation.
7. **Anomalies détectées** — tentatives de fraude / altération remontées par les
   installations (signature invalide, empreinte différente, retour de licence,
   horloge suspecte).

Actions de sécurité disponibles : activer, suspendre ou révoquer une
installation (la révocation est appliquée à la prochaine synchronisation, ou à
l'expiration de la fenêtre hors ligne si l'installation est déconnectée).

---

## 14. Références de code

| Sujet | Fichier |
|---|---|
| Entités | `src/deployment/entities/*.entity.ts` |
| Migration | `src/migrations/20260916000000-CreateDeploymentTables.ts` |
| Vérification Ed25519 | `src/deployment/license/license-verifier.service.ts` |
| Cryptographie | `src/deployment/license/license-crypto.util.ts` |
| Licence (activation/évaluation/révocation) | `src/deployment/license.service.ts` |
| Empreinte serveur | `src/deployment/install-fingerprint.service.ts` |
| Heartbeat | `src/deployment/license-heartbeat.service.ts` |
| Entitlements | `src/deployment/entitlement/entitlement.service.ts` |
| Provider SaaS par défaut | `src/deployment/entitlement/cloud-entitlement.provider.ts` |
| Client AI Gateway | `src/deployment/ai/ai-gateway.client.ts` |
| Endpoints | `src/deployment/instance.controller.ts` |
| Intégration quotas | `src/quota/services/quota.service.ts` |
| Intégration abonnement | `src/subscription/subscription.service.ts` |
| Intégration IA | `src/ia/ia.service.ts`, `src/hospitalization/followup-ia.service.ts` |
| Frontend | `Mediqora-frontend/src/features/deployment/` |
| License Authority (émission, registre, heartbeat) | `src/license-authority/license-authority.service.ts`, `installation-heartbeat.controller.ts` |
| Registre des installations | `src/license-authority/entities/installation-registry.entity.ts` |
| AI Gateway (contrat, budget, coûts) | `src/ai-gateway/ai-gateway.service.ts`, `ai-gateway.controller.ts` |
| Journal IA cloud | `src/ai-gateway/entities/ai-gateway-request-log.entity.ts` |
| Migration 2 services | `src/migrations/20260917000000-CreateLicenseAuthorityAndAiGateway.ts` |
| Console admin | `Mediqora-frontend/src/features/license-authority/` |
| Verrou global lecture seule | `src/deployment/guards/license-readonly.guard.ts` |
| Registre des anomalies cloud | `src/license-authority/entities/installation-anomaly.entity.ts` |
| Migration anomalies | `src/migrations/20260917010000-CreateInstallationAnomalyTable.ts` |
