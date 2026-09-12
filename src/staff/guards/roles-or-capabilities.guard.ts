import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StaffRole } from '../entities/membership-role.entity';
import {
  ROLES_OR_CAPABILITIES_KEY,
  RolesOrCapabilitiesMeta,
} from '../decorators/allow-roles-or-capabilities.decorator';
import { CapabilityService } from '../services/capability.service';

/**
 * 🛡️ RolesOrCapabilitiesGuard — « rôle OU habilitation ».
 *
 * À utiliser APRÈS les guards staff (membership chargé).
 * Permet aux petites structures de cumuler des fonctions via des habilitations
 * bornées (ex. pharmacien qui encaisse) sans créer de nouveaux rôles.
 */
@Injectable()
export class RolesOrCapabilitiesGuard implements CanActivate {
  private readonly logger = new Logger(RolesOrCapabilitiesGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly capabilityService: CapabilityService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<RolesOrCapabilitiesMeta>(
      ROLES_OR_CAPABILITIES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!meta || (!meta.roles?.length && !meta.capabilities?.length)) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    if (request.user?.isOwner) return true;

    const membership = request.user?.membership;
    if (!membership) {
      throw new ForbiddenException(
        'Contexte utilisateur manquant - guard staff requis',
      );
    }

    const roles: StaffRole[] =
      typeof membership.getActiveRoles === 'function'
        ? membership.getActiveRoles().map((r: any) => r.role)
        : [];

    if (roles.includes(StaffRole.SUPER_ADMIN)) return true;

    if (meta.roles?.length && meta.roles.some((r) => roles.includes(r))) {
      return true;
    }

    if (meta.capabilities?.length) {
      const ok = await this.capabilityService.hasCapability(
        membership,
        meta.capabilities,
      );
      if (ok) return true;
    }

    this.logger.warn(
      `Accès refusé (rôle ou habilitation) pour membership ${membership.id}`,
    );
    throw new ForbiddenException('Accès refusé (rôle ou habilitation requise)');
  }
}
