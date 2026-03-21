# AppMed Developer Platform Guide

## Vue d'ensemble

La Developer Platform AppMed expose des APIs d'intégration pour systèmes tiers:

> Nouveau : si tu veux un guide ultra simple (niveau débutant total), lis aussi :
> `docs/GUIDE_DEVELOPER_PLATFORM_DEBUTANT_AZ.md`
>
> Version pas-à-pas avec captures d'écran à produire :
> `docs/GUIDE_DEVELOPER_PLATFORM_CAPTURES_ECRAN.md`

- laboratoires
- pharmacies
- assurances
- systèmes nationaux de santé
- plateformes IA

## Couverture fonctionnelle (modules métier exposés)

Oui — la Developer Platform couvre bien les modules cliniques et administratifs d'AppMed.
Les intégrateurs peuvent consommer ces domaines via les endpoints métier (`/api/...`), OAuth/API keys et webhooks.

- patients
- consultations
- analyses IA cliniques
- examens (labo/imagerie)
- hospitalisations
- ordonnances / prescriptions
- staff (identité, rôles, invitations)
- rendez-vous / appointments
- programmes hospitaliers (schedules)
- file d'attente
- soins infirmiers
- pharmacie
- facturation / paiements
- transferts inter-structures

Exemples d'événements déjà pris en charge:

- `patient.created`, `patient.updated`
- `consultation.created`, `consultation.ai_completed`
- `exam.requested`, `exam.validated`
- `hospitalization.admitted`, `hospitalization.discharged`
- `prescription.issued`
- `staff.invited`, `staff.role_changed`

## Modèles d'authentification supportés

Le système AppMed fonctionne avec **2 auth systems internes** + auth machine:

1. **Staff auth** (RBAC hospitalier)
   - JWT staff/membership
   - accès administration plateforme développeur
2. **User auth** (propriétaire structure)
   - JWT user
   - accès selon politiques de sécurité
3. **OAuth client auth** (intégrations externes)
   - authorization_code
   - client_credentials
4. **API Key auth** (intégrations serveur à serveur)

## Endpoints principaux

### Overview

- `GET /api/developer/overview`

### API Keys

- `GET /api/developer/api-keys`
- `POST /api/developer/api-keys`
- `DELETE /api/developer/api-keys/:id`
- `POST /api/developer/api-keys/:id/rotate`

### Webhooks

- `GET /api/developer/webhooks`
- `POST /api/developer/webhooks`
- `PATCH /api/developer/webhooks/:id`
- `DELETE /api/developer/webhooks/:id`
- `GET /api/developer/webhooks/:id/deliveries`
- `POST /api/developer/webhooks/deliveries/process`
- `POST /api/developer/webhooks/deliveries/:id/retry`
- `GET /api/developer/webhooks/deliveries/dead-letter`
- `POST /api/developer/webhooks/deliveries/:id/replay`
- `POST /api/developer/webhooks/verify-signature`
- `POST /api/developer/webhooks/sandbox/simulate`

### Events

- `GET /api/developer/events`
- `POST /api/developer/events/registry`
- `POST /api/developer/events/publish`

### API Logs & Usage

- `GET /api/developer/api-logs`
- `GET /api/developer/usage/dashboard`

### OAuth Applications

- `GET /api/developer/applications`
- `POST /api/developer/applications`
- `PATCH /api/developer/applications/:id/deactivate`
- `POST /api/developer/applications/:id/rotate-secret`

### OAuth Runtime

- `POST /api/developer/oauth/authorize`
- `POST /api/developer/oauth/token`
- `POST /api/developer/oauth/introspect`

## Signature Webhook

Header utilisé:

- `X-AppMed-Signature`

Format:

- `t=<timestamp>,v1=<hmac_sha256>`

## Sandbox

Fonctionnalités disponibles:

- faux patients: `GET /api/developer/overview/sandbox/fake-patients`
- simulation d'événement webhook: `POST /api/developer/webhooks/sandbox/simulate`

## Observabilité

Métriques Prometheus dédiées:

- `appmed_developer_api_requests_total`
- `appmed_developer_api_request_duration_seconds`
- `appmed_developer_webhook_deliveries_total`
- `appmed_developer_webhook_delivery_duration_seconds`
- `appmed_developer_oauth_tokens_issued_total`

Labels clés:

- `auth_system` (`staff`, `user`, `oauth_client`, `api_key`, `anonymous`, `unknown`)
- `actor_type`
- `environment`

## Rotation de secrets

Voir:

- `docs/security/DEVELOPER_SECRET_ROTATION_RUNBOOK.md`
