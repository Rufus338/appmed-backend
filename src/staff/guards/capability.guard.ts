import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Capability } from '../entities/membership-capability.entity';
import { REQUIRED_CAPABILITIES } from '../decorators/require-capability.decorator';
import { CapabilityService } from '../services/capability.service';
import { IS_PUBLIC_KEY } from '../../security/decorators/allow-public.decorator';

/**
 * 🛡️ CapabilityGuard — contrôle ABAC par capacités granulaires.
 *
 * Doit s'exécuter APRÈS le guard d'authentification staff (membership chargé).
 * Bypass : endpoint public, compte propriétaire, SUPER_ADMIN.
 */
@Injectable()
export class CapabilityGuard implements CanActivate {
  private readonly logger = new Logger(CapabilityGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly capabilityService: CapabilityService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Capability[]>(
      REQUIRED_CAPABILITIES,
      [context.getHandler(), context.getClass()],
    );

    if (!required || required.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest();

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    if (request.user?.isOwner) return true;

    const membership = request.user?.membership;
    if (!membership) {
      throw new ForbiddenException(
        'Contexte utilisateur manquant - guard staff requis',
      );
    }

    const allowed = await this.capabilityService.hasCapability(
      membership,
      required,
    );

    if (!allowed) {
      this.logger.warn(
        `Capacité refusée au membership ${membership.id}: requis ${required.join(' ou ')}`,
      );
      throw new ForbiddenException(
        `Capacité requise: ${required.join(' ou ')}`,
      );
    }

    return true;
  }
}
