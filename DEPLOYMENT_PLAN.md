# 🚀 Plan de Déploiement - Module Subscription

## Vue d'ensemble

Ce document décrit le plan de déploiement complet pour le module de souscription orienté conversion, incluant les nouvelles fonctionnalités de tracking, quotas IA, et contrôle d'accès Schedule.

## 📋 Pré-requis

### Base de données
- PostgreSQL 12+ avec support JSONB
- Extension `pg_cron` pour les tâches automatisées (optionnel)
- Permissions pour créer des tables et index

### Backend
- Node.js 18+
- NestJS 10+
- TypeORM configuré
- Variables d'environnement Stripe configurées

### Frontend  
- React 18+
- TypeScript 5+
- Material-UI 5+
- Vite ou Create React App

## 🎯 Étapes de déploiement

### Phase 1: Préparation de la base de données

#### 1.1 Exécuter les migrations
```bash
# Appliquer toutes les migrations dans l'ordre
npm run migration:run

# Vérifier que les tables sont créées
psql -d appmed -c "\dt subscription*"
```

**Tables créées :**
- `subscription_events`
- `subscription_ia_quota`
- Colonne `has_schedule_access` ajoutée à `subscription`

#### 1.2 Créer les index de performance
```sql
-- Index pour les requêtes analytics
CREATE INDEX CONCURRENTLY idx_subscription_events_created_event 
ON subscription_events (created_at, event_name);

CREATE INDEX CONCURRENTLY idx_subscription_events_payload_feature 
ON subscription_events USING GIN ((payload->>'feature'));

-- Index pour les quotas IA
CREATE INDEX CONCURRENTLY idx_ia_quota_user_period 
ON subscription_ia_quota (user_id, period_month);
```

#### 1.3 Seed des données de test (optionnel)
```bash
npm run seed:subscription-plans
```

### Phase 2: Déploiement backend

#### 2.1 Vérifications pré-déploiement
```bash
# Tests unitaires
npm run test -- subscription

# Tests d'intégration
npm run test:e2e -- subscription

# Vérification TypeScript
npm run build

# Vérification de cohérence du tracking
npm run ts-node scripts/verify-tracking-consistency.ts
```

#### 2.2 Déploiement des services
```bash
# Build production
npm run build

# Démarrage avec PM2 ou équivalent
pm2 restart appmed-backend

# Vérification des logs
pm2 logs appmed-backend --lines 50
```

#### 2.3 Tests post-déploiement backend
```bash
# Test des endpoints
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/subscriptions
curl http://localhost:3000/api/subscriptions/plans

# Test du tracking (vérifier les logs)
tail -f logs/application.log | grep "Event tracked"
```

### Phase 3: Déploiement frontend

#### 3.1 Build et déploiement
```bash
# Build production
npm run build

# Déploiement (selon votre infrastructure)
# Exemple avec Nginx
cp -r dist/* /var/www/appmed-frontend/
```

#### 3.2 Tests post-déploiement frontend
- [ ] Vérifier que `QuotaAlertBanner` s'affiche à 80% des quotas
- [ ] Tester le blocage d'accès Schedule sur plans Free/Starter
- [ ] Vérifier les appels IA avec quota sur plans Pro/Enterprise
- [ ] Contrôler les événements de tracking dans la console navigateur

### Phase 4: Configuration monitoring

#### 4.1 Metabase (si utilisé)
```bash
# Importer les requêtes depuis docs/subscription-metrics.md
# Créer le dashboard principal avec les widgets recommandés
```

#### 4.2 Alertes
```sql
-- Créer les vues pour les alertes
CREATE VIEW subscription_alerts AS
SELECT 
  'LOW_CONVERSION_RATE' AS alert_type,
  CASE WHEN conversion_rate < 5 THEN 'CRITICAL' ELSE 'OK' END AS status
FROM (
  SELECT 
    COUNT(CASE WHEN event_name = 'subscription.upgrade_clicked' THEN 1 END)::numeric /
    NULLIF(COUNT(CASE WHEN event_name = 'subscription.paywall_view' THEN 1 END), 0) * 100 AS conversion_rate
  FROM subscription_events
  WHERE created_at >= CURRENT_TIMESTAMP - INTERVAL '24 hours'
) stats;
```

## ✅ Checklist post-déploiement

### Backend
- [ ] Toutes les migrations appliquées sans erreur
- [ ] Services `SubscriptionThresholdService`, `SubscriptionIaQuotaService`, `TrackingService` démarrés
- [ ] Guard `ScheduleGuard` actif sur les routes protégées
- [ ] Événements de tracking enregistrés dans `subscription_events`
- [ ] Quotas IA fonctionnels avec incrémentation
- [ ] Endpoints API répondent correctement

### Frontend
- [ ] Hooks `useSubscriptionThreshold`, `useIaRequest`, `useTracking` fonctionnels
- [ ] Composant `QuotaAlertBanner` s'affiche aux bons seuils
- [ ] `ScheduleGate` bloque l'accès selon le plan
- [ ] `SubscribeIaCallButton` gère les quotas correctement
- [ ] Événements trackés côté client

### Base de données
- [ ] Tables créées avec les bonnes contraintes
- [ ] Index de performance appliqués
- [ ] Seed des plans de souscription (si applicable)
- [ ] Requêtes analytics fonctionnelles

### Monitoring
- [ ] Dashboard Metabase configuré (si applicable)
- [ ] Alertes configurées
- [ ] Logs structurés visibles
- [ ] Métriques de performance acceptables

## 🚨 Plan de rollback

### En cas de problème critique

#### 1. Rollback backend immédiat
```bash
# Revenir à la version précédente
pm2 stop appmed-backend
git checkout HEAD~1
npm run build
pm2 start appmed-backend
```

#### 2. Rollback base de données
```bash
# Revenir aux migrations précédentes
npm run migration:revert
npm run migration:revert
npm run migration:revert
npm run migration:revert
```

#### 3. Rollback frontend
```bash
# Restaurer la version précédente
git checkout HEAD~1
npm run build
cp -r dist/* /var/www/appmed-frontend/
```

### Rollback partiel (désactiver fonctionnalités)

#### Désactiver le tracking
```typescript
// Dans TrackingService, ajouter un flag
if (process.env.DISABLE_TRACKING === 'true') {
  return; // Skip tracking
}
```

#### Désactiver les quotas IA
```typescript
// Dans SubscriptionIaQuotaService
if (process.env.DISABLE_IA_QUOTAS === 'true') {
  return; // Skip quota check
}
```

#### Désactiver le ScheduleGuard
```typescript
// Dans ScheduleGuard
if (process.env.DISABLE_SCHEDULE_GUARD === 'true') {
  return true; // Allow all access
}
```

## 📊 Métriques de succès

### Métriques techniques
- Temps de réponse API < 200ms
- Taux d'erreur < 1%
- Disponibilité > 99.9%
- Utilisation mémoire stable

### Métriques business (à mesurer après 7 jours)
- Taux de conversion paywall > 5%
- Événements de tracking > 100/jour
- Utilisation quotas IA selon les plans
- Tentatives d'accès Schedule bloquées sur Free/Starter

## 🔧 Maintenance post-déploiement

### Quotidien
- Vérifier les logs d'erreur
- Surveiller les métriques de performance
- Contrôler les alertes de conversion

### Hebdomadaire  
- Analyser les métriques de conversion
- Vérifier la cohérence du tracking
- Optimiser les requêtes lentes

### Mensuel
- Nettoyer les anciens événements (> 90 jours)
- Analyser les tendances d'usage
- Ajuster les seuils d'alerte si nécessaire

## 📞 Contacts et support

### Équipe technique
- **Lead Dev**: Responsable du déploiement backend
- **Frontend**: Responsable de l'intégration React
- **DevOps**: Responsable de l'infrastructure

### Escalation
1. **Niveau 1**: Problèmes mineurs → Équipe dev
2. **Niveau 2**: Problèmes critiques → Lead technique + DevOps
3. **Niveau 3**: Panne majeure → CTO + Équipe complète

## 📝 Documentation de référence

- `src/subscription/README.md` - Documentation technique du module
- `docs/subscription-metrics.md` - Guide des métriques Metabase
- `scripts/subscription-analytics.sql` - Requêtes d'analyse
- `scripts/verify-tracking-consistency.ts` - Vérification de cohérence