import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { DataSource } from 'typeorm';

/**
 * TenantContextInterceptor — Phase 3: Auto-propagation du contexte tenant à PostgreSQL
 *
 * Interceptor global qui propage automatiquement le contexte tenant à PostgreSQL
 * pour toutes les requêtes HTTP authentifiées.
 *
 * Architecture:
 * - Récupère le userId via TenantContextService (REQUEST-scoped)
 * - Exécute `SET LOCAL app.current_tenant_id` au début de la requête
 * - Scope limité à la connection courante
 *
 * Limitations:
 * - SET LOCAL nécessite une transaction active
 * - TypeORM connection pooling peut rendre SET LOCAL inefficace
 *
 * Solution hybrid:
 * - Pour les endpoints critiques, utiliser TenantContextService.runInTenantTransaction()
 * - Pour les requêtes simples, ce interceptor set le contexte au mieux
 *
 * Note: Une vraie solution production nécessiterait:
 * - Connection pooling avec session variables persistantes
 * - Ou wrapping automatique de toutes les queries dans des transactions
 * - Ou utilisation de pgBouncer avec session pooling
 */
@Injectable()
export class TenantContextInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TenantContextInterceptor.name);

  constructor(private readonly dataSource: DataSource) {}

  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const request = context.switchToHttp().getRequest();

    // Extract tenant ID directly from request.user (avoids REQUEST-scoped DI mismatch).
    // Same precedence as TenantContextService.extractTenantId().
    const user = (request as any).user as any;
    let tenantId: number | null = null;
    if (user?.userId) {
      tenantId = parseInt(String(user.userId), 10);
    } else if (user?.structureId) {
      tenantId = parseInt(String(user.structureId), 10);
    } else if (user?.id) {
      tenantId = parseInt(String(user.id), 10);
    }
    if (tenantId !== null && isNaN(tenantId)) {
      tenantId = null;
    }

    // Si pas de contexte tenant (requête publique), skip
    if (!tenantId) {
      return next.handle();
    }

    // Toujours exposer le tenant sur la requête (consommé en aval).
    (request as any).tenantId = tenantId;

    // ⚠️ PERFORMANCE : `SET LOCAL` n'est utile QUE dans une transaction (hors
    // transaction PostgreSQL l'ignore). L'exécuter ici coûtait un round-trip par
    // requête authentifiée sans aucun effet. On le rend donc opt-in via
    // TENANT_CONTEXT_DB_SESSION=true pour les déploiements qui s'appuient sur des
    // RLS policies et wrappent leurs requêtes dans une transaction.
    // L'isolation multi-tenant reste garantie applicativement (scoping userId).
    if (process.env.TENANT_CONTEXT_DB_SESSION === 'true') {
      try {
        // SET LOCAL ne supporte PAS les paramètres $1 (code 42601) : tenantId est
        // validé comme entier sûr via parseInt + isNaN ci-dessus.
        await this.dataSource.query(
          `SET LOCAL app.current_tenant_id = ${tenantId}`,
        );

        this.logger.debug(
          `[${request.method}] ${request.url} — Tenant context set: ${tenantId}`,
        );
      } catch (error) {
        this.logger.warn(
          `Failed to set tenant context for ${request.method} ${request.url}: ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }
    }

    return next.handle().pipe(
      tap({
        next: () => {
          // Requête réussie avec contexte tenant
        },
        error: (error) => {
          // Log les erreurs RLS qui peuvent indiquer un problème d'isolation
          if (error?.message?.includes('policy')) {
            this.logger.error(
              `🚨 RLS policy error for tenant ${tenantId}: ${error.message}`,
            );
          }
        },
      }),
    );
  }
}
