// src/deployment/guards/license-readonly.guard.ts
// ✅ ON_PREMISE : verrou global. Si la licence n'est plus VALID/GRACE,
// toutes les écritures sont refusées, SAUF les routes nécessaires pour
// se reconnecter, activer une nouvelle licence et synchroniser.
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DeploymentService } from '../deployment.service';
import { EntitlementService } from '../entitlement/entitlement.service';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Routes toujours autorisées en écriture (récupération / administration technique).
const ALLOWED_PREFIXES = [
  '/api/auth',
  '/api/health',
  '/api/instance',
  '/api/license-authority',
];

const CACHE_TTL_MS = 5000;

@Injectable()
export class LicenseReadOnlyGuard implements CanActivate {
  private readonly logger = new Logger(LicenseReadOnlyGuard.name);
  private cacheValue = true;
  private cacheAt = 0;

  constructor(
    private readonly deploymentService: DeploymentService,
    private readonly entitlementService: EntitlementService,
    private readonly configService: ConfigService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.isDisabled()) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const method = String(request?.method || 'GET').toUpperCase();
    if (!WRITE_METHODS.has(method)) {
      return true;
    }

    const path =
      String(request?.path || request?.url || '').split('?')[0] ?? '';
    if (ALLOWED_PREFIXES.some((prefix) => path.startsWith(prefix))) {
      return true;
    }

    // En CLOUD, comportement SaaS inchangé.
    if (!(await this.deploymentService.isOnPremise())) {
      return true;
    }

    if (await this.isWriteAllowedCached()) {
      return true;
    }

    this.logger.warn(
      `Écriture refusée (lecture seule): ${method} ${path}`,
    );
    throw new ForbiddenException(
      'Licence MediQora expirée, invalide ou révoquée : l’application est en lecture seule. ' +
        'Activez une nouvelle licence dans « Paramètres → Déploiement & licence ».',
    );
  }

  private isDisabled(): boolean {
    const raw = (
      this.configService.get<string>('MEDIQORA_READONLY_GUARD_ENABLED') || 'true'
    )
      .trim()
      .toLowerCase();
    return raw === 'false' || raw === '0' || raw === 'off';
  }

  private async isWriteAllowedCached(): Promise<boolean> {
    const now = Date.now();
    if (now - this.cacheAt < CACHE_TTL_MS) {
      return this.cacheValue;
    }

    this.cacheValue = await this.entitlementService.isWriteAllowed(0);
    this.cacheAt = now;
    return this.cacheValue;
  }
}
