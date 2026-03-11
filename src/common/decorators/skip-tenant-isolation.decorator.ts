// ✅ COURT TERME #2: Décorateur pour exclure certains endpoints de la vérification tenant
import { SetMetadata } from '@nestjs/common';

export const SKIP_TENANT_ISOLATION_KEY = 'skipTenantIsolation';

/**
 * Décorateur pour exclure un endpoint de la vérification automatique d'isolation tenant
 * 
 * @example
 * @SkipTenantIsolation()
 * @Get('public-data')
 * async getPublicData() {
 *   // Cet endpoint ne sera pas vérifié par TenantIsolationInterceptor
 * }
 */
export const SkipTenantIsolation = () => SetMetadata(SKIP_TENANT_ISOLATION_KEY, true);

