import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Request } from 'express';
import { ConfigService } from '@nestjs/config';

/**
 * ✅ HAUTE #5: Guard CSRF pour protéger les requêtes mutantes
 * 
 * Vérifie la présence et la validité du token CSRF pour les requêtes POST, PUT, PATCH, DELETE
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly logger = new Logger(CsrfGuard.name);
  private readonly enabled: boolean;

  constructor(private readonly configService: ConfigService) {
    // CSRF activé en production, optionnel en développement
    const nodeEnv = this.configService.get<string>('NODE_ENV', 'development');
    this.enabled = nodeEnv === 'production' || this.configService.get<boolean>('CSRF_ENABLED', false);
  }

  canActivate(context: ExecutionContext): boolean {
    if (!this.enabled) {
      return true; // CSRF désactivé en développement
    }

    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method;

    // Seulement pour les requêtes mutantes
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      return true;
    }

    // Vérifier le token CSRF
    const csrfToken = request.headers['x-csrf-token'] || request.body?._csrf;
    const sessionToken = (request as any).session?.csrfToken;

    if (!csrfToken || !sessionToken) {
      this.logger.warn(`CSRF token missing for ${method} ${request.url}`, {
        ip: request.ip,
        userAgent: request.get('User-Agent'),
      });
      throw new ForbiddenException('CSRF token manquant');
    }

    if (csrfToken !== sessionToken) {
      this.logger.warn(`CSRF token mismatch for ${method} ${request.url}`, {
        ip: request.ip,
        userAgent: request.get('User-Agent'),
      });
      throw new ForbiddenException('CSRF token invalide');
    }

    return true;
  }
}

