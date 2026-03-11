import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  StaffMembership,
  MembershipStatus,
} from '../entities/staff-membership.entity';
import { IS_PUBLIC_KEY } from '../../security/decorators/allow-public.decorator';

/**
 * 🛡️ MembershipGuard - Vérification membership actif
 *
 * OBJECTIF:
 * - Vérifier que le membership est ACTIVE
 * - Vérifier que les dates sont valides
 * - Bloquer accès si membership PENDING/SUSPENDED/TERMINATED
 * - Audit des tentatives d'accès non autorisées
 *
 * UTILISATION:
 * @UseGuards(SecureAuthGuard, MembershipGuard)
 *
 * PRÉREQUIS:
 * - SecureAuthGuard doit avoir chargé identity + membership
 * - req.user.membership doit être disponible
 */
@Injectable()
export class MembershipGuard implements CanActivate {
  private readonly logger = new Logger(MembershipGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const handler = context.getHandler();
    const controllerClass = context.getClass();

    // ✅ CHECK si endpoint est marqué comme public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      handler,
      controllerClass,
    ]);

    if (isPublic) {
      this.logger.log(`[MembershipGuard] ✅ PUBLIC ENDPOINT BYPASS`);
      return true;
    }

    const user = request.user;

    // ✅ BYPASS pour propriétaires de structure (comptes user/structure)
    if (user?.isOwner) {
      this.logger.log('[MembershipGuard] ✅ OWNER BYPASS - accès propriétaire');
      return true;
    }

    if (!user || !user.membership) {
      this.logger.warn('MembershipGuard: No membership in request context');
      throw new UnauthorizedException('Contexte membership manquant');
    }

    const membership = user.membership as StaffMembership;

    try {
      // 1. Vérifier statut membership
      if (membership.status !== MembershipStatus.ACTIVE) {
        this.logger.warn(
          `MembershipGuard: Membership ${membership.id} not active (status: ${membership.status})`,
        );
        throw new UnauthorizedException(
          `Membership ${this.getStatusMessage(membership.status)}`,
        );
      }

      // 2. Vérifier dates de validité
      const now = new Date();

      if (membership.startDate && membership.startDate > now) {
        this.logger.warn(
          `MembershipGuard: Membership ${membership.id} not yet started`,
        );
        throw new UnauthorizedException('Membership pas encore actif');
      }

      if (membership.endDate && membership.endDate < now) {
        this.logger.warn(
          `MembershipGuard: Membership ${membership.id} expired`,
        );
        throw new UnauthorizedException('Membership expiré');
      }

      // 3. Vérifier méthode isCurrentlyActive() si disponible
      if (typeof membership.isCurrentlyActive === 'function') {
        if (!membership.isCurrentlyActive()) {
          this.logger.warn(
            `MembershipGuard: Membership ${membership.id} not currently active`,
          );
          throw new UnauthorizedException('Membership inactif');
        }
      }

      // 4. Recharger membership depuis DB pour vérifier état actuel
      const freshMembership = await this.membershipRepository.findOne({
        where: { id: membership.id },
        relations: ['roles'],
      });

      if (!freshMembership) {
        this.logger.warn(
          `MembershipGuard: Membership ${membership.id} not found in database`,
        );
        throw new UnauthorizedException('Membership non trouvé');
      }

      if (freshMembership.status !== MembershipStatus.ACTIVE) {
        this.logger.warn(
          `MembershipGuard: Membership ${membership.id} status changed to ${freshMembership.status}`,
        );
        throw new UnauthorizedException(
          `Membership ${this.getStatusMessage(freshMembership.status)}`,
        );
      }

      // 5. Mettre à jour le contexte avec membership frais
      request.user.membership = freshMembership;

      this.logger.debug(
        `MembershipGuard: Access granted for membership ${membership.id} in structure ${membership.structureId}`,
      );

      return true;
    } catch (error) {
      // Log tentative d'accès non autorisée
      this.logger.warn(
        `MembershipGuard: Access denied for membership ${membership.id}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
        {
          membershipId: membership.id,
          identityId: membership.identityId,
          structureId: membership.structureId,
          status: membership.status,
          url: request.url,
          method: request.method,
          ip: request.ip,
        },
      );

      throw error;
    }
  }

  /**
   * Messages utilisateur pour les différents statuts
   */
  private getStatusMessage(status: MembershipStatus): string {
    switch (status) {
      case MembershipStatus.PENDING:
        return "en attente d'activation";
      case MembershipStatus.SUSPENDED:
        return 'suspendu';
      case MembershipStatus.TERMINATED:
        return 'terminé';
      default:
        return 'inactif';
    }
  }
}
