-- scripts/subscription-analytics.sql
-- Requêtes SQL d'analyse pour les métriques de souscription
-- Dépendances: tables subscription_events, subscription_ia_quota, subscription
-- Comment utiliser: psql -f subscription-analytics.sql

-- ========== FUNNEL DE CONVERSION ==========

-- Vue: Funnel complet de conversion
CREATE OR REPLACE VIEW subscription_conversion_funnel AS
WITH funnel_steps AS (
  SELECT 
    user_id,
    MAX(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 ELSE 0 END) AS viewed_paywall,
    MAX(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 ELSE 0 END) AS clicked_upgrade,
    MAX(CASE WHEN event_name = 'subscription.converted' THEN 1 ELSE 0 END) AS converted,
    MIN(CASE WHEN event_name = 'subscription.paywall_view' THEN created_at END) AS first_paywall_view,
    MIN(CASE WHEN event_name = 'subscription.converted' THEN created_at END) AS conversion_date
  FROM subscription_events
  WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
  GROUP BY user_id
)
SELECT 
  COUNT(*) AS total_users,
  SUM(viewed_paywall) AS paywall_views,
  SUM(clicked_upgrade) AS upgrade_clicks,
  SUM(converted) AS conversions,
  ROUND(SUM(clicked_upgrade)::numeric / NULLIF(SUM(viewed_paywall), 0) * 100, 2) AS paywall_to_click_rate,
  ROUND(SUM(converted)::numeric / NULLIF(SUM(viewed_paywall), 0) * 100, 2) AS paywall_to_conversion_rate,
  ROUND(SUM(converted)::numeric / NULLIF(SUM(clicked_upgrade), 0) * 100, 2) AS click_to_conversion_rate
FROM funnel_steps;

-- Taux de conversion par feature
SELECT 
  payload->>'feature' AS feature,
  COUNT(*) AS total_events,
  COUNT(DISTINCT user_id) AS unique_users,
  SUM(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 ELSE 0 END) AS paywall_views,
  SUM(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 ELSE 0 END) AS upgrade_clicks,
  ROUND(
    SUM(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 ELSE 0 END)::numeric / 
    NULLIF(SUM(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 ELSE 0 END), 0) * 100, 
    2
  ) AS conversion_rate
FROM subscription_events
WHERE event_name IN ('subscription.paywall_view', 'subscription.upgrade_clicked')
  AND created_at >= CURRENT_DATE - INTERVAL '7 days'
  AND payload->>'feature' IS NOT NULL
GROUP BY payload->>'feature'
ORDER BY conversion_rate DESC;

-- ========== ANALYSE DES QUOTAS IA ==========

-- Usage IA par plan (mois courant)
SELECT 
  s.plan_type,
  COUNT(q.id) AS structures_with_usage,
  SUM(q.used_calls) AS total_calls,
  AVG(q.used_calls) AS avg_calls_per_structure,
  SUM(CASE WHEN q.quota_limit > 0 AND q.used_calls >= q.quota_limit THEN 1 ELSE 0 END) AS quota_exceeded_count,
  ROUND(
    SUM(CASE WHEN q.quota_limit > 0 AND q.used_calls >= q.quota_limit THEN 1 ELSE 0 END)::numeric / 
    NULLIF(COUNT(q.id), 0) * 100, 
    2
  ) AS quota_exceeded_rate
FROM subscription_ia_quota q
JOIN subscription s ON s.user_id = q.user_id
WHERE q.period_month = to_char(CURRENT_DATE, 'YYYY-MM')
GROUP BY s.plan_type
ORDER BY s.plan_type;

-- Structures approchant la limite IA (80%+)
SELECT 
  q.user_id,
  s.plan_type,
  q.used_calls,
  q.quota_limit,
  ROUND(q.used_calls::numeric / q.quota_limit * 100, 1) AS usage_percent,
  u.legal_name AS structure_name
FROM subscription_ia_quota q
JOIN subscription s ON s.user_id = q.user_id
JOIN "user" u ON u.id = q.user_id
WHERE q.period_month = to_char(CURRENT_DATE, 'YYYY-MM')
  AND q.quota_limit > 0
  AND q.used_calls::numeric / q.quota_limit >= 0.8
ORDER BY usage_percent DESC;

-- ========== ACCÈS AU MODULE SCHEDULE ==========

-- Tentatives d'accès bloquées au module Schedule
SELECT 
  payload->>'planType' AS plan_type,
  payload->>'screen' AS screen,
  COUNT(*) AS blocked_attempts,
  COUNT(DISTINCT user_id) AS unique_users
FROM subscription_events
WHERE event_name = 'schedule.access_blocked'
  AND created_at >= CURRENT_DATE - INTERVAL '7 days'
GROUP BY payload->>'planType', payload->>'screen'
ORDER BY blocked_attempts DESC;

-- ========== ANALYSE TEMPORELLE ==========

-- Évolution des événements par jour (7 derniers jours)
SELECT 
  DATE(created_at) AS event_date,
  event_name,
  COUNT(*) AS event_count,
  COUNT(DISTINCT user_id) AS unique_users
FROM subscription_events
WHERE created_at >= CURRENT_DATE - INTERVAL '7 days'
  AND event_name IN (
    'subscription.paywall_view',
    'subscription.upgrade_clicked',
    'subscription.converted',
    'schedule.access_blocked',
    'ia.quota_reached'
  )
GROUP BY DATE(created_at), event_name
ORDER BY event_date DESC, event_count DESC;

-- ========== COHORTS D'ADOPTION ==========

-- Cohorte: utilisateurs ayant vu un paywall cette semaine
WITH paywall_users AS (
  SELECT DISTINCT user_id
  FROM subscription_events
  WHERE event_name = 'subscription.paywall_view'
    AND created_at >= CURRENT_DATE - INTERVAL '7 days'
)
SELECT 
  s.plan_type,
  COUNT(*) AS users_count,
  ROUND(COUNT(*)::numeric / (SELECT COUNT(*) FROM paywall_users) * 100, 2) AS percentage
FROM paywall_users pu
JOIN subscription s ON s.user_id = pu.user_id
GROUP BY s.plan_type
ORDER BY users_count DESC;

-- ========== MÉTRIQUES DE RÉTENTION ==========

-- Utilisateurs actifs par plan (basé sur les events des 7 derniers jours)
SELECT 
  s.plan_type,
  COUNT(DISTINCT se.user_id) AS active_users,
  COUNT(DISTINCT s.user_id) AS total_subscribers,
  ROUND(
    COUNT(DISTINCT se.user_id)::numeric / 
    NULLIF(COUNT(DISTINCT s.user_id), 0) * 100, 
    2
  ) AS activity_rate
FROM subscription s
LEFT JOIN subscription_events se ON se.user_id = s.user_id 
  AND se.created_at >= CURRENT_DATE - INTERVAL '7 days'
WHERE s.status = 'active'
GROUP BY s.plan_type
ORDER BY activity_rate DESC;

-- ========== DASHBOARD WIDGETS ==========

-- Widget: Métriques clés (dernières 24h)
SELECT 
  'Paywall Views' AS metric,
  COUNT(*) AS value,
  'last_24h' AS period
FROM subscription_events
WHERE event_name = 'subscription.paywall_view'
  AND created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'

UNION ALL

SELECT 
  'Upgrade Clicks' AS metric,
  COUNT(*) AS value,
  'last_24h' AS period
FROM subscription_events
WHERE event_name = 'subscription.upgrade_clicked'
  AND created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'

UNION ALL

SELECT 
  'Schedule Access Blocked' AS metric,
  COUNT(*) AS value,
  'last_24h' AS period
FROM subscription_events
WHERE event_name = 'schedule.access_blocked'
  AND created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'

UNION ALL

SELECT 
  'IA Quota Reached' AS metric,
  COUNT(*) AS value,
  'last_24h' AS period
FROM subscription_events
WHERE event_name = 'ia.quota_reached'
  AND created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours';

-- ========== ALERTES AUTOMATIQUES ==========

-- Alerte: Taux de conversion en chute (< 5% sur les 24 dernières heures)
WITH recent_conversion AS (
  SELECT 
    SUM(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 ELSE 0 END) AS paywall_views,
    SUM(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 ELSE 0 END) AS upgrade_clicks
  FROM subscription_events
  WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
)
SELECT 
  'LOW_CONVERSION_RATE' AS alert_type,
  ROUND(upgrade_clicks::numeric / NULLIF(paywall_views, 0) * 100, 2) AS current_rate,
  'Taux de conversion paywall < 5%' AS message
FROM recent_conversion
WHERE paywall_views > 10 -- Seuil minimum pour éviter les faux positifs
  AND upgrade_clicks::numeric / NULLIF(paywall_views, 0) < 0.05;

-- Alerte: Pic d'accès bloqués Schedule (> 50 tentatives en 1h)
SELECT 
  'HIGH_SCHEDULE_BLOCKS' AS alert_type,
  COUNT(*) AS blocked_attempts,
  'Pic de tentatives d\'accès Schedule bloquées' AS message
FROM subscription_events
WHERE event_name = 'schedule.access_blocked'
  AND created_at >= CURRENT_TIMESTAMP - INTERVAL '1 hour'
HAVING COUNT(*) > 50;

-- ========== EXPORT POUR ANALYSE EXTERNE ==========

-- Export CSV: Événements des 30 derniers jours pour analyse
COPY (
  SELECT 
    user_id,
    event_name,
    payload->>'planType' AS plan_type,
    payload->>'feature' AS feature,
    payload->>'screen' AS screen,
    payload->>'percent' AS usage_percent,
    created_at
  FROM subscription_events
  WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
  ORDER BY created_at DESC
) TO '/tmp/subscription_events_export.csv' WITH CSV HEADER;