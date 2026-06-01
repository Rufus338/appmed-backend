// src/subscription/IMPLEMENTATION_GUIDE.md
# Guide d'implémentation du système d'abonnement MediQora

## Vue d'ensemble

Ce guide couvre l'implémentation complète du système d'abonnement avec 6 plans tarifaires, quotas par plan, et extensions de quota IA.

## Architecture

### Entités

1. **SubscriptionPlan** - Définit les 6 plans disponibles
   - Gratuit, Essentiel, Starter, Pro, Pro Plus, Entreprise
   - Quotas pour: staff, patients, consultations, IA consultation, hospitalisations, IA hospitalisation
   - Features: pharmacie, schedule, messaging
   - Valeur null = illimité; valeur false = feature désactivée

2. **QuotaExtension** - Add-ons IA payants
   - Prix: 5$ = 100 requêtes
   - Validité: jusqu'à fin du mois courant
   - Cumul possible (ex: 3 × 5$ = 300 requêtes)
   - Désactivation automatique à l'expiration

3. **QuotaUsage** - Tracking de consommation mensuelle
   - Réinitialisation automatique le 1er de chaque mois
   - Enregistrement unique par user/mois/année
   - Compteurs pour chaque type de ressource

4. **PlanHistory** - Audit des changements de plan
   - Log de chaque modification avec raison
   - Conservation de l'historique complet

### Services

#### SubscriptionPlanService
- `initializePlans()` - Crée les 6 plans au startup
- `getAllPlans()` - Récupère tous les plans (tri par prix)
- `getPlanByName()` / `getPlanById()` - Récupération unitaire
- `getDefaultPlan()` - Retourne le plan Gratuit
- `isQuotaReached()` - Vérification si quota dépassé
- `getQuotaExceededMessage()` - Message d'erreur pour UI

#### QuotaExtensionService
- `purchaseIaQuotaExtension()` - Achat d'une extension
- `getActiveExtensions()` - Extensions en cours de validité
- `getTotalIaRequests()` - Calcul total (plan + extensions)
- `getTotalIaRequestsUsed()` - Usage total
- `useIaRequest()` - Consomme une requête IA
- `deactivateExpiredExtensions()` - Désactivation cron quotidien
- `getExtensionsApproachingLimit()` - Détecte les 90%+
- `getExtensionStatus()` - Status complet pour l'UI

#### QuotaUsageService
- `getOrCreateCurrentMonthUsage()` - Crée l'enregistrement si absent
- `isQuotaExceeded()` - Vérification du quota
- `incrementQuotaUsage()` - Incrémente un compteur
- `getCurrentMonthUsageStats()` - Statistiques du mois
- `getRemainingQuota()` - Calcul du quota restant
- `getQuotaStatus()` - Status complet avec couleurs UI
- `validateQuotaBeforeAction()` - Validation avant action
- `resetMonthlyQuotas()` - Reset cron mensuel (1er du mois)

#### QuotaResetScheduler
- Reset mensuel: **1er de chaque mois à 00h00 UTC+2** (22h UTC)
- Désactivation quotidienne des extensions expirées

### Endpoints API

#### GET /subscriptions/pricing-page
Retourne la page de pricing avec:
- Les 6 plans et leurs quotas
- Prix et spécifications
- Informations sur les add-ons IA

```json
{
  "plans": [
    {
      "id": 1,
      "name": "gratuit",
      "displayName": "Gratuit",
      "priceUsd": 0,
      "quotaStaff": 2,
      "quotaPatients": 20,
      "quotaConsultations": 30,
      "quotaIaConsultation": 5,
      "quotaHospitalizations": null,
      "quotaIaHospitalisation": null,
      "featurePharmacy": false,
      "featureSchedule": false,
      "featureMessaging": false,
      "isEnterprise": false
    }
    // ... autres plans
  ],
  "addonPrice": 5,
  "addonRequests": 100,
  "currency": "USD"
}
```

#### GET /subscriptions/quota-status (protégé)
Statut des quotas actuels de la structure:

```json
{
  "currentPlan": {
    "id": 1,
    "name": "Gratuit",
    "isEnterprise": false
  },
  "period": {
    "month": 5,
    "year": 2026,
    "usedStaff": 1,
    "usedPatients": 10,
    "usedConsultations": 15,
    "usedIaConsultation": 3,
    "usedHospitalizations": 0,
    "usedIaHospitalisation": 0
  },
  "quotas": [
    {
      "type": "staff",
      "displayName": "Staff",
      "limit": 2,
      "used": 1,
      "remaining": 1,
      "percentage": 50,
      "status": "ok"
    }
    // ... autres quotas
  ],
  "message": "Affichage: vert (0-79%) | orange (80-99%) | rouge (100%)"
}
```

#### GET /subscriptions/ia-extensions (protégé)
Statut des extensions IA:

```json
{
  "totalRequests": 200,
  "usedRequests": 45,
  "remainingRequests": 155,
  "extensions": [
    {
      "id": 1,
      "requestsTotal": 100,
      "requestsUsed": 30,
      "requestsRemaining": 70,
      "usagePercent": 30,
      "expiresAt": "2026-05-31T23:59:59.000Z",
      "isApproachingLimit": false
    }
  ],
  "addOnPrice": 5.0,
  "addOnRequestsCount": 100,
  "currency": "USD",
  "message": "Achetez des requêtes IA supplémentaires..."
}
```

#### POST /subscriptions/ia-extensions/purchase (protégé)
Acheter une ou plusieurs extensions:

**Request:**
```json
{
  "quantity": 2
}
```

**Response:**
```json
{
  "success": true,
  "message": "2 extension(s) de quota IA achetée(s) avec succès",
  "extensions": [
    {
      "id": 5,
      "requestsTotal": 100,
      "expiresAt": "2026-05-31T23:59:59.000Z",
      "pricePaid": 5.0
    },
    {
      "id": 6,
      "requestsTotal": 100,
      "expiresAt": "2026-05-31T23:59:59.000Z",
      "pricePaid": 5.0
    }
  ],
  "totalCost": {
    "amount": 10.0,
    "currency": "USD"
  },
  "validUntil": "2026-05-31T23:59:59.000Z"
}
```

## Spécifications des 6 Plans

### 1. Gratuit
- Prix: 0$
- Staff: 2
- Patients: 20/mois
- Consultations: 30/mois
- IA Consultation: 5/mois
- Hospitalisations: ❌
- IA Hospitalisation: ❌
- Pharmacie: ❌
- Schedule: ❌
- Messaging: ❌

### 2. Essentiel
- Prix: 10$/mois
- Staff: 5
- Patients: 60/mois
- Consultations: 80/mois
- IA Consultation: 20/mois
- Hospitalisations: ❌
- IA Hospitalisation: ❌
- Pharmacie: ❌
- Schedule: ❌
- Messaging: ✅

### 3. Starter
- Prix: 25$/mois
- Staff: 10
- Patients: 120/mois
- Consultations: 200/mois
- IA Consultation: 100/mois
- Hospitalisations: 100/mois
- IA Hospitalisation: 50/mois
- Pharmacie: ✅
- Schedule: ❌
- Messaging: ✅

### 4. Pro
- Prix: 45$/mois
- Staff: 50
- Patients: 300/mois
- Consultations: 500/mois
- IA Consultation: 250/mois
- Hospitalisations: 300/mois
- IA Hospitalisation: 100/mois
- Pharmacie: ✅
- Schedule: ✅
- Messaging: ✅

### 5. Pro Plus
- Prix: 80$/mois
- Staff: 150
- Patients: 600/mois
- Consultations: 1000/mois
- IA Consultation: 500/mois
- Hospitalisations: 600/mois
- IA Hospitalisation: 500/mois
- Pharmacie: ✅
- Schedule: ✅
- Messaging: ✅

### 6. Entreprise
- Prix: Sur devis
- Tous les quotas: Illimité (null)
- Toutes les features: ✅
- Pas de limitation de quotas

## Logique de Contrôle des Quotas

### Vérification avant action
Avant chaque action (consultation, admission, requête IA):
```typescript
const validation = await quotaUsageService.validateQuotaBeforeAction(
  userId,
  plan,
  'consultations'
);

if (!validation.allowed) {
  throw new Error(validation.message); // Afficher le message à l'utilisateur
}
```

### Message d'erreur standard
> "Quota [X] atteint pour ce mois. Passez au plan supérieur ou achetez des requêtes supplémentaires."

### Reset automatique
- **Timing**: 1er de chaque mois à 00h00 UTC+2 (Lubumbashi)
- **Implémentation**: Cron job `@Cron('0 22 0 * *')` (22h UTC)
- **Comportement**: Crée automatiquement un nouveau `QuotaUsage` pour le mois courant

### Extension de quota IA
- **Prix**: 5$ = 100 requêtes
- **Cumul**: Possible (ex: 3 × 5$ = 300 requêtes)
- **Disponibilité**: Tous les plans sauf Entreprise
- **Validité**: Jusqu'à fin du mois courant (reset le 1er du mois)
- **UI Alert**: Afficher bannière/modale quand IA quota atteint 90% puis 100%

## Intégration dans les modules

### Dans le module Consultation
```typescript
// Avant de créer une consultation
const validation = await quotaUsageService.validateQuotaBeforeAction(
  userId,
  plan,
  'consultations'
);

if (!validation.allowed) {
  throw new BadRequestException(validation.message);
}

// Après création réussie
await quotaUsageService.incrementQuotaUsage(
  userId,
  plan,
  'consultations'
);
```

### Dans le module IA
```typescript
// Vérifier les requêtes IA disponibles
const totalRequests = await quotaExtensionService.getTotalIaRequests(
  userId,
  plan.quotaIaConsultation
);

// Consommer une requête si extension active
const useSuccess = await quotaExtensionService.useIaRequest(userId);

// Ou incrémenter le quota standard
if (!useSuccess) {
  const validation = await quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'ia_consultation'
  );
  // ...
  await quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'ia_consultation'
  );
}
```

## Migration des structures existantes

### Règles
1. **Conserver le plan actuel**: Les structures existantes gardent leur plan
2. **Ne pas réinitialiser les quotas**: Les compteurs en cours ne sont pas modifiés
3. **Logger tous les changements**: Utiliser `PlanHistory` pour audit

### Exemple
```sql
-- Migration pour structures existantes
INSERT INTO subscription_plan_history (user_id, previous_plan_id, new_plan_id, reason, created_at)
SELECT id, NULL, (SELECT id FROM subscription_plan WHERE name = 'gratuit'), 'system', NOW()
FROM user
WHERE subscription_id IS NULL;
```

## Dashboard UI

### Affichage des quotas
Jauge de progression avec trois états:
- ✅ **Vert** (0-79%): Quota normal
- ⚠️ **Orange** (80-99%): Avertissement (approche de la limite)
- 🔴 **Rouge** (100%): Quota atteint (action bloquée)

### Affichage des features
- Features désactivées (false): **Masquer complètement** du menu
- Pas d'icône "verrouillée" pour les features désactivées
- Afficher les features illimitées avec symbole ∞

### Add-on IA
Afficher sous le tableau des quotas:
> "Besoin de plus? **+100 requêtes IA pour 5$**"

Avec bouton d'achat directement accessible.

## Tests

### Exemples de test
```typescript
// Test du reset mensuel
describe('QuotaResetScheduler', () => {
  it('should reset quotas on 1st of month at 00h00 UTC+2', async () => {
    // Simulate cron trigger
    await scheduler.handleMonthlyQuotaReset();
    // Verify quotas reset
  });
});

// Test des extensions expirées
describe('QuotaExtensionService', () => {
  it('should deactivate expired extensions', async () => {
    const result = await service.deactivateExpiredExtensions();
    expect(result).toBeGreaterThan(0);
  });
});
```

## Références

- **Document spec**: `src/plan_abonnement.md`
- **Entités**: `src/subscription/subscription-plan.entity.ts` etc.
- **Services**: `src/subscription/services/`
- **Migration**: `src/migrations/1715425200000-CreateSubscriptionPlanTables.ts`
