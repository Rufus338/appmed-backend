// SUBSCRIPTION_SYSTEM_DEPLOYMENT.md
# Déploiement du système d'abonnement MediQora

## ✅ Checklist d'implémentation

### Phase 1: Base de données et entités ✅
- [x] Créer entité `SubscriptionPlan` (6 plans avec quotas)
- [x] Créer entité `QuotaExtension` (add-on IA)
- [x] Créer entité `QuotaUsage` (tracking mensuel)
- [x] Créer entité `PlanHistory` (audit)
- [x] Migration TypeORM `1715425200000-CreateSubscriptionPlanTables`

### Phase 2: Services ✅
- [x] `SubscriptionPlanService` - Gestion des plans
- [x] `QuotaExtensionService` - Gestion des extensions IA
- [x] `QuotaUsageService` - Tracking des quotas
- [x] `QuotaResetScheduler` - Reset automatique

### Phase 3: API Endpoints ✅
- [x] `GET /subscriptions/pricing-page` - Page pricing
- [x] `GET /subscriptions/quota-status` - Statut des quotas
- [x] `GET /subscriptions/ia-extensions` - Statut des extensions
- [x] `POST /subscriptions/ia-extensions/purchase` - Achat d'add-ons

### Phase 4: Initialisation ✅
- [x] `SubscriptionPlanInitializer` - Crée les 6 plans au startup
- [x] Module integration - Ajout au `SubscriptionModule`

### Phase 5: Documentation ✅
- [x] Guide d'implémentation détaillé
- [x] Tests d'intégration
- [x] DTOs pour API

## Étapes de déploiement

### 1. Installer les dépendances (si nécessaire)
```bash
npm install --save-dev @nestjs/schedule class-validator
```

### 2. Exécuter les migrations
```bash
npm run typeorm migration:run
```

Cela va:
- Créer `subscription_plan` (6 plans)
- Créer `subscription_quota_extension` (add-ons IA)
- Créer `subscription_quota_usage` (tracking)
- Créer `subscription_plan_history` (audit)

### 3. Démarrer l'application
```bash
npm run start
```

L'initialiser va automatiquement:
- Injecter les 6 plans en base de données
- Configurer les cron jobs de reset
- Déactiver les extensions expirées quotidiennement

### 4. Valider l'implémentation
```bash
# Tester la page pricing
curl http://localhost:3000/subscriptions/pricing-page

# Tester les quotas (nécessite JWT)
curl -H "Authorization: Bearer YOUR_JWT" \
  http://localhost:3000/subscriptions/quota-status

# Tester les extensions IA
curl -H "Authorization: Bearer YOUR_JWT" \
  http://localhost:3000/subscriptions/ia-extensions
```

## Structure des fichiers créés

```
src/subscription/
├── IMPLEMENTATION_GUIDE.md              # Guide complet
├── subscription-plan.entity.ts          # Entité plans
├── quota-extension.entity.ts            # Entité add-ons IA
├── quota-usage.entity.ts                # Entité tracking
├── plan-history.entity.ts               # Entité audit
├── subscription-plan.initializer.ts     # Initialisation au startup
├── dto/
│   └── subscription-plan.dto.ts         # DTOs pour API
├── services/
│   ├── subscription-plan.service.ts     # Service plans
│   ├── quota-extension.service.ts       # Service add-ons IA
│   ├── quota-usage.service.ts           # Service tracking
│   └── quota-reset.scheduler.ts         # Cron jobs
├── tests/
│   └── subscription-plan.integration.spec.ts  # Tests

src/migrations/
└── 1715425200000-CreateSubscriptionPlanTables.ts  # Migration
```

## Configuration Cron

### Reset mensuel des quotas
- **Timing**: 1er de chaque mois à 00h00 UTC+2 (Lubumbashi)
- **Expression**: `0 22 0 * *` (22h UTC)
- **Service**: `QuotaResetScheduler.handleMonthlyQuotaReset()`

### Désactivation quotidienne des extensions expirées
- **Timing**: Tous les jours à minuit UTC
- **Expression**: `EVERY_DAY_AT_MIDNIGHT` (fourni par @nestjs/schedule)
- **Service**: `QuotaResetScheduler.handleExpiredExtensionsDeactivation()`

## Spécifications des 6 Plans

| Plan | Prix | Staff | Patients | Consultations | IA Consult | Hospitalités | IA Hospitalité | Pharmacie | Schedule | Messaging |
|------|------|-------|----------|---------------|-----------|-----------|-----------|-----------|----------|-----------|
| Gratuit | 0$ | 2 | 20 | 30 | 5 | ❌ | ❌ | ❌ | ❌ | ❌ |
| Essentiel | 10$ | 5 | 60 | 80 | 20 | ❌ | ❌ | ❌ | ❌ | ✅ |
| Starter | 25$ | 10 | 120 | 200 | 100 | 100 | 50 | ✅ | ❌ | ✅ |
| Pro | 45$ | 50 | 300 | 500 | 250 | 300 | 100 | ✅ | ✅ | ✅ |
| Pro Plus | 80$ | 150 | 600 | 1000 | 500 | 600 | 500 | ✅ | ✅ | ✅ |
| Entreprise | Devis | ∞ | ∞ | ∞ | ∞ | ∞ | ∞ | ✅ | ✅ | ✅ |

## Intégration dans les modules existants

### Module Consultation
```typescript
// src/consultation/consultation.service.ts
async createConsultation(userId: number, dto: CreateConsultationDto) {
  const plan = await this.planService.getPlanById(1); // ou récupérer le plan de l'user
  
  // Valider quota
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'consultations'
  );
  if (!validation.allowed) {
    throw new BadRequestException(validation.message);
  }

  // Créer consultation
  const consultation = await this.consultationRepo.save(/* ... */);
  
  // Incrémenter usage
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'consultations'
  );

  return consultation;
}
```

### Module Hospitalization
```typescript
// src/hospitalization/hospitalization.service.ts
async createHospitalization(userId: number, dto: CreateHospitalizationDto) {
  const plan = await this.planService.getPlanById(1);
  
  // Valider quota
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'hospitalizations'
  );
  if (!validation.allowed) {
    throw new BadRequestException(validation.message);
  }

  // Créer hospitalisation
  const hosp = await this.hospitalizationRepo.save(/* ... */);
  
  // Incrémenter usage
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'hospitalizations'
  );

  return hosp;
}
```

### Module IA
```typescript
// src/ia/ia.service.ts
async requestConsultationAI(userId: number, prompt: string) {
  const plan = await this.planService.getPlanById(1);
  
  // Vérifier si extensions actives
  const extensions = await this.quotaExtensionService.getActiveExtensions(userId);
  
  if (extensions.length > 0) {
    // Essayer d'utiliser une extension
    const used = await this.quotaExtensionService.useIaRequest(userId);
    if (used) {
      // Requête consommée depuis extension
      return this.callAIModel(prompt);
    }
  }
  
  // Sinon, vérifier quota plan
  const validation = await this.quotaUsageService.validateQuotaBeforeAction(
    userId,
    plan,
    'ia_consultation'
  );
  if (!validation.allowed) {
    throw new BadRequestException(validation.message);
  }

  // Appeler AI
  const response = await this.callAIModel(prompt);
  
  // Incrémenter usage
  await this.quotaUsageService.incrementQuotaUsage(
    userId,
    plan,
    'ia_consultation'
  );

  return response;
}
```

## Tests

### Exécuter les tests d'intégration
```bash
npm run test -- subscription-plan.integration.spec.ts
```

### Tester manuellement via API
```bash
# 1. Récupérer le JWT de l'utilisateur
JWT="eyJhbGc..." # Votre JWT

# 2. Consulter la page pricing
curl http://localhost:3000/subscriptions/pricing-page | jq

# 3. Voir les quotas de la structure
curl -H "Authorization: Bearer $JWT" \
  http://localhost:3000/subscriptions/quota-status | jq

# 4. Voir les extensions IA
curl -H "Authorization: Bearer $JWT" \
  http://localhost:3000/subscriptions/ia-extensions | jq

# 5. Acheter une extension IA
curl -X POST -H "Authorization: Bearer $JWT" \
  -H "Content-Type: application/json" \
  -d '{"quantity": 2}' \
  http://localhost:3000/subscriptions/ia-extensions/purchase | jq
```

## Troubleshooting

### Les plans ne sont pas créés au startup
```bash
# Solution: Exécuter manuellement l'initialisation
npm run typeorm query "SELECT * FROM subscription_plan"

# Si vide, vérifier les logs
npm run start | grep "Plan créé"
```

### Les quotas ne se reset pas
```bash
# Vérifier que le cron job est activé
npm run start | grep "Cron job"

# Attendre le 1er du mois à 00h00 UTC+2
# Ou déclencher manuellement (appel API ou test)
```

### L'extension IA ne se désactive pas
```bash
# Vérifier le cron job quotidien
npm run start | grep "désactivées"

# Sinon, déclencher manuellement
npm run start -- --cron
```

## Notes importantes

### Migration des structures existantes
Les structures existantes:
- **Gardent leur plan actuel** (pas de changement automatique)
- **Ne voient pas leurs quotas réinitialisés** (données préservées)
- **Sont loggées** dans `PlanHistory` avec raison "system"

### Sécurité
- Les endpoints `/ia-extensions/purchase` sont protégés par `@RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)`
- Seuls les propriétaires/managers peuvent acheter des extensions
- Les transactions sont loggées dans `BusinessMetric` (tracking service)

### Performance
- Les requêtes aux quotas utilisent des indices de base de données
- Les extensions expirées sont cachées automatiquement (soft delete logique)
- Les requêtes IA utilisent les extensions en priorité (pas de pénalité)

## Support

Pour plus de détails, consulter:
- `src/subscription/IMPLEMENTATION_GUIDE.md` - Guide complet
- `src/subscription/tests/subscription-plan.integration.spec.ts` - Tests
- `src/plan_abonnement.md` - Spécifications originales
