# 📊 Métriques de Souscription - Guide Metabase

## Vue d'ensemble

Ce document décrit les métriques de souscription disponibles pour les dashboards Metabase, basées sur les événements trackés par le `TrackingService`.

## 📋 Tables principales

### `subscription_events`
Table centrale pour tous les événements de tracking.

| Colonne | Type | Description |
|---------|------|-------------|
| `id` | serial | Identifiant unique |
| `user_id` | int | ID de la structure (tenant) |
| `event_name` | varchar(100) | Nom de l'événement |
| `payload` | jsonb | Contexte (planType, feature, screen, etc.) |
| `created_at` | timestamptz | Timestamp de l'événement |

### `subscription_ia_quota`
Suivi des quotas IA mensuels.

| Colonne | Type | Description |
|---------|------|-------------|
| `user_id` | int | ID de la structure |
| `period_month` | varchar(7) | Période YYYY-MM |
| `used_calls` | int | Appels IA consommés |
| `quota_limit` | int | Limite du plan (-1 = illimité) |

## 🎯 Événements trackés

### Événements de souscription
- `subscription.paywall_view` - Affichage d'un paywall
- `subscription.limit_reached` - Limite de quota atteinte
- `subscription.upgrade_clicked` - Clic sur upgrade
- `subscription.trial_started` - Début d'un trial
- `subscription.converted` - Conversion réussie

### Événements de fonctionnalités
- `schedule.access_blocked` - Accès Schedule bloqué
- `ia.quota_reached` - Quota IA atteint

## 📈 Widgets Metabase recommandés

### 1. Funnel de conversion (7 jours)

```sql
WITH funnel AS (
  SELECT 
    user_id,
    MAX(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 ELSE 0 END) AS viewed_paywall,
    MAX(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 ELSE 0 END) AS clicked_upgrade,
    MAX(CASE WHEN event_name = 'subscription.converted' THEN 1 ELSE 0 END) AS converted
  FROM subscription_events
  WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
  GROUP BY user_id
)
SELECT 
  'Paywall Views' AS step,
  SUM(viewed_paywall) AS count,
  1 AS order_step
FROM funnel
UNION ALL
SELECT 
  'Upgrade Clicks' AS step,
  SUM(clicked_upgrade) AS count,
  2 AS order_step
FROM funnel
UNION ALL
SELECT 
  'Conversions' AS step,
  SUM(converted) AS count,
  3 AS order_step
FROM funnel
ORDER BY order_step;
```

**Type de graphique**: Funnel
**Actualisation**: Toutes les heures

### 2. Taux de conversion par feature

```sql
SELECT 
  payload->>'feature' AS feature,
  COUNT(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 END) AS paywall_views,
  COUNT(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 END) AS upgrade_clicks,
  ROUND(
    COUNT(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 END)::numeric / 
    NULLIF(COUNT(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 END), 0) * 100, 
    2
  ) AS conversion_rate
FROM subscription_events
WHERE event_name IN ('subscription.paywall_view', 'subscription.upgrade_clicked')
  AND created_at >= CURRENT_DATE - INTERVAL '7 days'
  AND payload->>'feature' IS NOT NULL
GROUP BY payload->>'feature'
ORDER BY conversion_rate DESC;
```

**Type de graphique**: Table
**Actualisation**: Toutes les 4 heures

### 3. Usage des quotas IA par plan

```sql
SELECT 
  s.plan_type,
  COUNT(q.id) AS structures_actives,
  SUM(q.used_calls) AS total_appels_ia,
  AVG(q.used_calls) AS moyenne_par_structure,
  SUM(CASE WHEN q.quota_limit > 0 AND q.used_calls >= q.quota_limit THEN 1 ELSE 0 END) AS quotas_depassés
FROM subscription_ia_quota q
JOIN subscription s ON s.user_id = q.user_id
WHERE q.period_month = to_char(CURRENT_DATE, 'YYYY-MM')
GROUP BY s.plan_type
ORDER BY total_appels_ia DESC;
```

**Type de graphique**: Bar chart
**Actualisation**: Quotidienne

### 4. Évolution des événements (30 jours)

```sql
SELECT 
  DATE(created_at) AS date,
  event_name,
  COUNT(*) AS count
FROM subscription_events
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
  AND event_name IN (
    'subscription.paywall_view',
    'subscription.upgrade_clicked',
    'subscription.converted',
    'schedule.access_blocked',
    'ia.quota_reached'
  )
GROUP BY DATE(created_at), event_name
ORDER BY date DESC;
```

**Type de graphique**: Line chart (multi-series)
**Actualisation**: Toutes les heures

### 5. Top écrans générant des paywalls

```sql
SELECT 
  payload->>'screen' AS screen,
  COUNT(*) AS paywall_views,
  COUNT(DISTINCT user_id) AS structures_uniques
FROM subscription_events
WHERE event_name = 'subscription.paywall_view'
  AND created_at >= CURRENT_DATE - INTERVAL '7 days'
  AND payload->>'screen' IS NOT NULL
GROUP BY payload->>'screen'
ORDER BY paywall_views DESC
LIMIT 10;
```

**Type de graphique**: Table
**Actualisation**: Toutes les 4 heures

### 6. Structures approchant les limites

```sql
SELECT 
  u.legal_name AS structure,
  s.plan_type,
  payload->>'feature' AS feature,
  (payload->>'percent')::int AS pourcentage_usage,
  MAX(se.created_at) AS derniere_alerte
FROM subscription_events se
JOIN subscription s ON s.user_id = se.user_id
JOIN "user" u ON u.id = se.user_id
WHERE se.event_name = 'subscription.limit_reached'
  AND se.created_at >= CURRENT_DATE - INTERVAL '24 hours'
  AND (payload->>'percent')::int >= 80
GROUP BY u.legal_name, s.plan_type, payload->>'feature', (payload->>'percent')::int
ORDER BY pourcentage_usage DESC, derniere_alerte DESC;
```

**Type de graphique**: Table avec alertes
**Actualisation**: Toutes les heures

## 🚨 Alertes recommandées

### Alerte 1: Chute du taux de conversion
```sql
WITH recent_stats AS (
  SELECT 
    COUNT(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 END) AS paywall_views,
    COUNT(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 END) AS upgrade_clicks
  FROM subscription_events
  WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
)
SELECT 
  CASE 
    WHEN paywall_views > 10 AND (upgrade_clicks::numeric / paywall_views) < 0.05 
    THEN 'ALERT: Taux de conversion < 5%'
    ELSE 'OK'
  END AS status,
  ROUND(upgrade_clicks::numeric / NULLIF(paywall_views, 0) * 100, 2) AS taux_conversion
FROM recent_stats;
```

### Alerte 2: Pic d'accès Schedule bloqués
```sql
SELECT 
  CASE 
    WHEN COUNT(*) > 50 
    THEN 'ALERT: Pic d''accès Schedule bloqués'
    ELSE 'OK'
  END AS status,
  COUNT(*) AS tentatives_bloquees
FROM subscription_events
WHERE event_name = 'schedule.access_blocked'
  AND created_at >= CURRENT_TIMESTAMP - INTERVAL '1 hour';
```

## 📊 Dashboard principal recommandé

### Layout suggéré:
1. **Ligne 1**: KPIs (Paywall views, Upgrade clicks, Conversions - 24h)
2. **Ligne 2**: Funnel de conversion (7 jours) + Taux par feature
3. **Ligne 3**: Usage IA par plan + Évolution temporelle
4. **Ligne 4**: Top écrans paywall + Structures à risque

### Filtres globaux:
- Période (7j, 30j, 90j)
- Plan type
- Feature

## 🔧 Configuration technique

### Index recommandés pour performance:
```sql
-- Index sur les événements pour les requêtes temporelles
CREATE INDEX CONCURRENTLY idx_subscription_events_created_event 
ON subscription_events (created_at, event_name);

-- Index sur le payload pour les filtres par feature
CREATE INDEX CONCURRENTLY idx_subscription_events_payload_feature 
ON subscription_events USING GIN ((payload->>'feature'));

-- Index sur le payload pour les filtres par screen
CREATE INDEX CONCURRENTLY idx_subscription_events_payload_screen 
ON subscription_events USING GIN ((payload->>'screen'));
```

### Vues matérialisées pour performance:
```sql
-- Vue pour les métriques quotidiennes
CREATE MATERIALIZED VIEW daily_subscription_metrics AS
SELECT 
  DATE(created_at) AS date,
  event_name,
  payload->>'planType' AS plan_type,
  payload->>'feature' AS feature,
  COUNT(*) AS event_count,
  COUNT(DISTINCT user_id) AS unique_users
FROM subscription_events
GROUP BY DATE(created_at), event_name, payload->>'planType', payload->>'feature';

-- Rafraîchir quotidiennement
CREATE OR REPLACE FUNCTION refresh_daily_metrics()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY daily_subscription_metrics;
END;
$$ LANGUAGE plpgsql;

-- Cron job pour rafraîchir à 1h du matin
SELECT cron.schedule('refresh-metrics', '0 1 * * *', 'SELECT refresh_daily_metrics();');
```

## 📝 Notes d'implémentation

1. **Permissions**: Assurer que Metabase a accès en lecture aux tables `subscription_events`, `subscription_ia_quota`, et `subscription`.

2. **Performance**: Pour les gros volumes, utiliser les vues matérialisées et limiter les requêtes à des périodes raisonnables.

3. **Confidentialité**: Les données utilisateur sont anonymisées (seuls les `user_id` internes sont exposés).

4. **Monitoring**: Surveiller les performances des requêtes et ajuster les index si nécessaire.

5. **Tests**: Valider les métriques avec des données de test avant la mise en production.