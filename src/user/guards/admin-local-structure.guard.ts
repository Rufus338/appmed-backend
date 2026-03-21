import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { StaffRole } from '../../staff/entities/membership-role.entity';

/**
 * Guard pour vérifier qu'un ADMIN_HOPITAL ne peut modifier que SA structure
 *
 * Règles de sécurité multi-tenant:
 * ✅ Le membership doit être authentifié (SecureAuthGuard)
 * ✅ Le membership doit avoir le rôle ADMIN_HOPITAL
 * ✅ Le userId du token doit correspondre au userId ciblé dans la route
 * ❌ Tous les autres rôles sont refusés
 * ❌ Un ADMIN_HOPITAL ne peut pas modifier une autre structure
 *
 * Utilisation:
 * @UseGuards(SecureAuthGuard, MembershipGuard, TenantIsolationGuard, AdminLocalStructureGuard)
 * @Patch(':id/structure')
 */
@Injectable()
export class AdminLocalStructureGuard implements CanActivate {
  private readonly logger = new Logger(AdminLocalStructureGuard.name);

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user; // Injecté par SecureAuthGuard

    // 1. Vérifier qu'un utilisateur est connecté
    if (!user) {
      this.logger.warn('Guard AdminLocalStructure: Aucun utilisateur connecté');
      throw new UnauthorizedException('Vous devez être connecté');
    }

    // 2. ✅ BYPASS pour le propriétaire de la plateforme (Global Admin)
    if (user?.role === 'admin') {
      this.logger.log('Guard AdminLocalStructure: ✅ GLOBAL ADMIN BYPASS');
      return true;
    }

    // 3. ✅ BYPASS partiel pour les propriétaires de structure (Hospital Owner)
    // Ils n'ont pas de "vrai" membership mais doivent pouvoir modifier LEUR structure
    if (user?.isOwner) {
      const targetUserId = parseInt(request.params.id, 10);
      if (user.userId === targetUserId) {
        this.logger.log(
          `Guard AdminLocalStructure: ✅ OWNER ACCESS - structure ${user.userId}`,
        );
        return true;
      }
    }

    // 4. Vérifier que le contexte membership est présent (pour le staff standard)
    if (!user.membership) {
      this.logger.warn(
        `Guard AdminLocalStructure: L'utilisateur ${user.userId} n'a pas de membership actif`,
      );
      throw new UnauthorizedException('Contexte membership manquant');
    }

    const membership: StaffMembership = user.membership;
    const activeRoles =
      typeof membership.getActiveRoles === 'function'
        ? membership.getActiveRoles()
        : membership.roles || [];
    const hasAdminRole = activeRoles.some(
      (role) => role.role === StaffRole.ADMIN_HOPITAL,
    );

    // 5. Vérifier que le membre a le rôle ADMIN_HOPITAL
    if (!hasAdminRole) {
      this.logger.warn(
        `Guard AdminLocalStructure: Membership ${membership.id} sans rôle ADMIN_HOPITAL`,
      );
      throw new ForbiddenException(
        'Seul un administrateur d’hôpital peut modifier les informations de structure',
      );
    }

    // 6. Extraire le userId de la route
    const targetUserId = parseInt(request.params.id, 10);
    if (isNaN(targetUserId)) {
      this.logger.warn(
        `Guard AdminLocalStructure: ID utilisateur invalide dans la route: ${request.params.id}`,
      );
      throw new ForbiddenException('ID utilisateur invalide');
    }

    // 7. Vérifier que le staff appartient bien à cette structure
    const tokenUserId = user.userId;
    if (!tokenUserId) {
      this.logger.warn(
        `Guard AdminLocalStructure: userId manquant dans le token (membership ${membership.id})`,
      );
      throw new UnauthorizedException('Contexte structure manquant');
    }
    if (tokenUserId !== targetUserId) {
      this.logger.warn(
        `Guard AdminLocalStructure: Membership ${membership.id} (structure ${tokenUserId}) tente de modifier structure ${targetUserId}`,
      );
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les informations de votre propre structure',
      );
    }

    // ✅ Toutes les vérifications passées
    this.logger.log(
      `Guard AdminLocalStructure: Accès autorisé pour ADMIN_HOPITAL (membership ${membership.id}) sur structure ${targetUserId}`,
    );
    return true;
  }
}



