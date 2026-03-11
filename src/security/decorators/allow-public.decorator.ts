import { SetMetadata } from '@nestjs/common';

/**
 * @AllowPublic() - Décorateur pour marquer un endpoint comme public
 *
 * Permet à SecureAuthGuard de bypasser l'authentification pour cet endpoint
 *
 * USAGE:
 * @Post('public-endpoint')
 * @AllowPublic()
 * async publicEndpoint(@Body() dto: any) { ... }
 */
export const IS_PUBLIC_KEY = 'isPublic';

export const AllowPublic = () => SetMetadata(IS_PUBLIC_KEY, true);
