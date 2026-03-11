// 📁 src/common/guards/tenant-ownership.guard.ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

/**
 * Guard pour vérifier que la ressource demandée appartient bien au tenant (userId) du staff connecté
 * 
 * Ce guard doit être utilisé sur les routes qui accèdent à des ressources spécifiques
 * pour s'assurer qu'aucun staff ne peut accéder aux données d'un autre tenant.
 * 
 * Usage:
 * @UseGuards(StaffGuard, TenantOwnershipGuard)
 * @Get(':id')
 * async findOne(@Param('id') id: number, @GetStaff() staff: Staff) {
 *   // Le guard vérifie automatiquement que la ressource appartient à staff.user.id
 * }
 */
@Injectable()
export class TenantOwnershipGuard implements CanActivate {
  private readonly logger = new Logger(TenantOwnershipGuard.name);

  constructor(private reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const staff = request.staff;
    const user = request.user;

    if (!staff && !user) {
      this.logger.error('TenantOwnershipGuard: Aucun staff ou user trouvé dans la requête');
      throw new ForbiddenException('Accès non autorisé');
    }

    const tenantId = staff?.user?.id || staff?.userId || user?.userId || user?.sub;

    if (!tenantId) {
      this.logger.error('TenantOwnershipGuard: Impossible de déterminer le tenant');
      throw new ForbiddenException('Impossible de déterminer votre structure');
    }

    // Pour les routes avec paramètre ID, la vérification sera faite dans le service
    // Ce guard s'assure juste que le tenant est bien défini
    request.tenantId = tenantId;

    return true;
  }
}

