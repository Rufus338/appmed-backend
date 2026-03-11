// src/common/middleware/tenant.middleware.ts
// ✅ CRITIQUE #14: Middleware global pour l'isolation tenant
import { Injectable, NestMiddleware, Logger } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';

@Injectable()
export class TenantMiddleware implements NestMiddleware {
  private readonly logger = new Logger(TenantMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    // Extraire le tenantId depuis le token JWT
    const user = (req as any).user;
    const staff = (req as any).staff;
    
    if (staff?.user?.id) {
      // Staff authentifié - utiliser le userId du staff
      (req as any).tenantId = staff.user.id;
      this.logger.debug(`Tenant ID extracted from staff: ${staff.user.id}`);
    } else if (user?.userId) {
      // User avec userId explicite
      (req as any).tenantId = user.userId;
      this.logger.debug(`Tenant ID extracted from user.userId: ${user.userId}`);
    } else if (user?.sub && user?.role === 'admin') {
      // Pour les admins globaux, permettre l'accès mais avec un tenantId null
      // L'admin devra spécifier le tenant dans ses requêtes
      (req as any).tenantId = null;
      this.logger.warn(`Admin access without tenant: ${user.sub}`);
    } else {
      // Pour les endpoints publics, continuer sans tenantId
      (req as any).tenantId = null;
    }
    
    next();
  }
}

