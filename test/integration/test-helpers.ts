import { JwtService } from '@nestjs/jwt';

/**
 * Helper pour signer un token JWT avec les bonnes options par défaut
 */
export const signTokenWithDefaults = (
  jwtService: JwtService,
  payload: any,
  options: any = {},
) => {
  return jwtService.sign(payload, {
    expiresIn: '15m',
    ...options,
  });
};

/**
 * Configuration JWT par défaut pour les tests
 */
export const DEFAULT_JWT_OPTIONS = {
  expiresIn: '15m',
};
