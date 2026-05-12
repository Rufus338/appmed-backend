/**
 * 📁 src/common/common.module.ts
 *
 * ✅ PHASE 8 — Module commun exporting infrastructure transversale
 *
 * Services exportés :
 * - FeatureFlagService : feature flags env-driven
 * - CircuitBreakerRegistry : circuit breakers pour dépendances externes
 * - SlowQuerySubscriber : détection des requêtes SQL lentes
 * - TenantModule : Phase 3 RLS context propagation (PostgreSQL multi-tenant isolation)
 */

import { Global, Module } from '@nestjs/common';
import { FeatureFlagService } from './services/feature-flag.service';
import { CircuitBreakerRegistry } from './services/circuit-breaker.service';
import { SlowQuerySubscriber } from './typeorm/slow-query.subscriber';
import { TenantModule } from './tenant/tenant.module';

@Global()
@Module({
  imports: [TenantModule],
  providers: [FeatureFlagService, CircuitBreakerRegistry, SlowQuerySubscriber],
  exports: [FeatureFlagService, CircuitBreakerRegistry, TenantModule],
})
export class CommonModule {}
