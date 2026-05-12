import { Module, Global } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TenantContextService } from './tenant-context.service';
import { TenantContextInterceptor } from './tenant-context.interceptor';

/**
 * TenantModule — Phase 3: PostgreSQL RLS Context Management
 *
 * Module global qui fournit les services de propagation du contexte tenant
 * à PostgreSQL pour enforcement des RLS policies.
 *
 * Services fournis:
 * - TenantContextService: Service REQUEST-scoped pour extraction et propagation du contexte
 * - TenantContextInterceptor: Interceptor global pour auto-propagation (best-effort)
 *
 * Usage dans les services:
 * ```typescript
 * constructor(private tenantContext: TenantContextService) {}
 *
 * async criticalOperation() {
 *   return this.tenantContext.runInTenantTransaction(async (queryRunner) => {
 *     // Toutes les queries ici sont protégées par RLS avec contexte tenant set
 *     const patients = await queryRunner.manager.find(Patient);
 *     return patients;
 *   });
 * }
 * ```
 */
@Global()
@Module({
  providers: [
    TenantContextService,
    {
      provide: APP_INTERCEPTOR,
      useClass: TenantContextInterceptor,
    },
  ],
  exports: [TenantContextService],
})
export class TenantModule {}
