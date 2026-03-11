# 💳 Module Subscription - Abonnement MENSUEL avec Stripe

## Configuration minimale

Ajoutez ces variables d'environnement à votre fichier `.env` :

```env
# Stripe
STRIPE_SECRET_KEY=sk_test_xxx  # ou sk_live_xxx en production
STRIPE_PUBLISHABLE_KEY=pk_test_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx

# Prix mensuels (cents)
STRIPE_PRICE_STARTER=price_xxx     # 29$ / mois → 2900 cents
STRIPE_PRICE_PRO=price_xxx         # 59$ / mois → 5900 cents
STRIPE_PRICE_ENTERPRISE=price_xxx  # 99$ / mois → 9900 cents
```

## Plans validés

| Plan       | Prix/mois | Staff | Patients | Consultations | IA (appels/mois) | Hospitalisations actives | Schedule (programme) |
| ---------- | --------- | ----- | -------- | ------------- | ---------------- | ------------------------ | -------------------- |
| Free       | 0$        | 3     | 20       | 40            | 10               | 10                       | Non                  |
| Starter    | 29$       | 10    | 100      | 400           | 50               | 100                      | Non                  |
| Pro        | 59$       | 70    | 300      | 1000          | 200              | 300                      | Oui                  |
| Enterprise | 99$       | ∞     | ∞        | ∞             | ∞                | ∞                        | Oui                  |

### Notes business

- Les prix sont stockés en cents dans la colonne `monthly_price_cents`.
- `PlanType.PROFESSIONAL` reste l'enum interne ; affichage `Pro` uniquement côté UI.
- Le plan Enterprise donne un accès complet au module `Schedule` sans quotas supplémentaires.

## Correspondance technique des limites

| Champ DB                        | Type    | Nullable | Contraintes | Description                  |
| ------------------------------- | ------- | -------- | ----------- | ---------------------------- |
| `max_staff`                     | int     | non      | ≥0 ou -1    | Limite de personnel par plan |
| `max_patients`                  | int     | non      | ≥0 ou -1    | Patients actifs              |
| `max_monthly_consultations`     | int     | non      | ≥0 ou -1    | Consultations mensuelles     |
| `max_active_hospitalizations`   | int     | non      | ≥0 ou -1    | Hospitalisations simultanées |
| `max_monthly_surgeries`         | int     | non      | ≥0 ou -1    | Actes chirurgicaux mensuels  |
| `ia_quota_monthly` (nouveau)    | int     | non      | ≥0 ou -1    | Appels IA par mois           |
| `has_schedule_access` (nouveau) | boolean | non      | -           | Accès au module planning     |

## Quotas IA

Chaque appel IA incrémente une ligne dans `subscription_ia_quota` avant exécution. La table suit l'usage mensuel :

| Champ          | Type       | Nullable | Description                    |
| -------------- | ---------- | -------- | ------------------------------ |
| `id`           | serial     | non      | PK                             |
| `user_id`      | int        | non      | FK vers `user`                 |
| `period_month` | varchar(7) | non      | `YYYY-MM`                      |
| `used_calls`   | int        | non      | Appels IA consommés ce mois    |
| `quota_limit`  | int        | non      | Limite plan (-1 pour illimité) |

La logique backend vérifie `used_calls < quota_limit` (ou `quota_limit === -1`) avant d'exécuter tout traitement IA.

## Accès au module `Schedule`

- `Free` & `Starter` : module invisible dans le menu. Toute tentative directe retournent `403 Forbidden` avec un message contextualisé.
- `Pro` & `Enterprise` : accès complet (lecture et écriture) sans quota supplémentaire.
- Aucun acte médical critique (consultation/hospitalisation) n'est bloqué si l'utilisateur atteint un quota — seules les créations de nouvelles entités sont préventivement stoppées.

## Endpoints API

| Méthode | Endpoint                         | Description                            |
| ------- | -------------------------------- | -------------------------------------- |
| GET     | `/api/subscriptions`             | Récupère l'abonnement mensuel          |
| GET     | `/api/subscriptions/plans`       | Liste les plans                        |
| POST    | `/api/subscriptions/checkout`    | Crée une session Stripe Checkout       |
| POST    | `/api/subscriptions/create`      | Crée un abonnement via Stripe Elements |
| POST    | `/api/subscriptions/change-plan` | Change de plan (upgrade/downgrade)     |
| POST    | `/api/subscriptions/cancel`      | Annule l'abonnement                    |
| POST    | `/api/subscriptions/reactivate`  | Réactive l'abonnement                  |
| POST    | `/api/subscriptions/portal`      | Accède au portail Stripe               |

## Tracking maison

Un `TrackingService` backend enregistre chaque event dans la table `subscription_events`. Le frontend appelle `trackEvent(eventName, payload)` pour signaler :

- `subscription.paywall_view`
- `subscription.limit_reached`
- `subscription.upgrade_clicked`
- `subscription.trial_started`
- `subscription.converted`
- `schedule.access_blocked`
- `ia.quota_reached`

La table `subscription_events` :

| Champ        | Type         | Nullable | Description                    |
| ------------ | ------------ | -------- | ------------------------------ |
| `id`         | serial       | non      | PK                             |
| `user_id`    | int          | non      | FK vers `user`                 |
| `event_name` | varchar(100) | non      | Nom de l'événement             |
| `payload`    | jsonb        | oui      | Contexte (écran, limite, plan) |
| `created_at` | timestamptz  | non      | Timestamp                      |

## Observabilité & alerting

- Toute tentative d’écriture au-delà d’un quota logge `userId`, `planType`, `quota` et `event` via `Logger`.
- Les events sont exposés à Metabase via des vues agrégées.
- Exemple SQL de funnel :

```sql
SELECT event_name, count(*) AS occurrences
FROM subscription_events
WHERE event_name IN ('subscription.paywall_view','subscription.converted')
  AND created_at >= NOW() - INTERVAL '30 days'
GROUP BY event_name;
```

## Tests locaux

1. Installez Stripe CLI : https://stripe.com/docs/stripe-cli
2. `stripe listen --forward-to localhost:3000/api/subscriptions/webhook`
3. Cartes de test : `4242 4242 4242 4242` (succès), `4000 0000 0000 0002` (échec).

## Services avancés

### SubscriptionThresholdService

Calcule les seuils d'utilisation des quotas (80% warning, 100% blocked) et déclenche automatiquement les événements de tracking.

### SubscriptionIaQuotaService

Gère les quotas mensuels d'appels IA avec incrémentation atomique et vérification des limites avant exécution.

### ScheduleGuard

Guard NestJS qui protège l'accès au module Schedule selon le plan (Pro/Enterprise uniquement).

### TrackingService

Service centralisé pour enregistrer tous les événements de souscription dans `subscription_events`.

## Intégration frontend

### Hooks React

- `useSubscriptionThreshold` : Calcul des seuils de quotas
- `useIaRequest` : Gestion des requêtes IA avec quota
- `useTracking` : Wrapper pour les événements de tracking

### Composants

- `QuotaAlertBanner` : Bannière d'alerte à 80%/100% des limites
- `ScheduleGate` : Gate pour bloquer l'accès Schedule sur Free/Starter
- `SubscribeIaCallButton` : Bouton IA avec gestion de quota intégrée

## Cycle de facturation

- **Période d'essai** : 14 jours gratuits.
- **Renouvellement** : Automatique chaque mois.
- **Prorata** : Calculé automatiquement sur changement de plan.
- **Annulation** : Fin du mois ou immédiate (retour au plan gratuit).

## Scripts utiles

- `scripts/subscription-analytics.sql` : Requêtes d'analyse des métriques
- `scripts/verify-tracking-consistency.ts` : Vérification de cohérence du tracking
- `docs/subscription-metrics.md` : Guide des métriques pour Metabase
