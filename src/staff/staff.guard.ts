// 📁 src/staff/guards/staff.guard.ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { TokenExpiredError } from 'jsonwebtoken';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Staff, StaffRole } from './staff.entity';
import { UserRole } from '../user/user.entity';
import { StaffService } from './staff.service';

/**
 * @deprecated
 * 🔴 Legacy StaffGuard - basé sur les tokens staff/user historiques et l'entité Staff.
 * Conserve uniquement pour compatibilité temporaire. NE PLUS UTILISER sur les nouveaux endpoints.
 * Les nouveaux flux doivent utiliser SecureAuthGuard + MembershipRole (Identity/StaffMembership).
 */
@Injectable()
export class StaffGuard implements CanActivate {
  private readonly logger = new Logger(StaffGuard.name);

  constructor(
    @Optional() private jwtService: JwtService,
    private reflector: Reflector,
    private configService: ConfigService,
    @Optional() private staffService?: StaffService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token manquant');
    }

    const token = authHeader.split(' ')[1];
    try {
      // ✅ CRITIQUE #2: Vérification stricte JWT_SECRET
      const jwtSecret = this.configService.get<string>('JWT_SECRET');
      if (!jwtSecret) {
        this.logger.error('❌ JWT_SECRET non défini - ARRÊT IMMÉDIAT');
        throw new UnauthorizedException('Configuration de sécurité invalide');
      }

      if (!this.jwtService) {
        this.logger.error('JwtService non injecté dans StaffGuard');
        throw new UnauthorizedException('Configuration de sécurité invalide');
      }

      const jwtPayload = await this.jwtService.verifyAsync(token, {
        secret: jwtSecret,
      });

      let staffMember: Staff | null = null;

      // Distinction entre tokens STAFF et USER
      // ✅ FIX: Les tokens STAFF peuvent avoir userId OU structureId
      const userId = jwtPayload.userId || jwtPayload.structureId;
      const isStaffToken = userId && (jwtPayload.type === 'staff' || jwtPayload.staffRole);
      
      if (isStaffToken) {
        // C'est un token STAFF : { sub: staffId, role: staffRole, userId/structureId: structureId }
        // ✅ CORRIGÉ : Préserver req.user existant et merger les propriétés
        request.user = {
          ...(request.user || {}), // Préserver les propriétés existantes
          sub: jwtPayload.sub, // ID du staff (pour compatibilité)
          staffId: jwtPayload.sub, // ID du staff
          userId: userId, // ID de la structure (peut venir de userId ou structureId)
          role: jwtPayload.role || jwtPayload.staffRole, // Rôle du staff (MEDECIN, etc.)
          jti: jwtPayload.jti, // Préserver le jti pour la révocation
          type: jwtPayload.type || 'staff', // Type de token
        };

        // Récupérer le staff par son ID
        if (!this.staffService) {
          this.logger.error('StaffService non injecté dans StaffGuard');
          throw new UnauthorizedException('Configuration de sécurité invalide');
        }
        try {
          this.logger.debug(`Recherche staff par ID: ${jwtPayload.sub}, tenant: ${userId}`);
          staffMember = await this.staffService.findById(jwtPayload.sub);
          if (!staffMember) {
            this.logger.warn(`Staff non trouvé avec ID: ${jwtPayload.sub}`);
            throw new UnauthorizedException('Staff non trouvé.');
          }
          this.logger.debug(`Staff trouvé: ${staffMember.email} (ID: ${staffMember.id}), tenant: ${staffMember.user?.id}`);
        } catch (error) {
          if (error instanceof UnauthorizedException) {
            throw error;
          }
          this.logger.error(
            '❌ Erreur lors de la recherche du staff par ID:',
            error,
          );
          throw new UnauthorizedException(
            'Erreur lors de la vérification du staff.',
          );
        }

        // ✅ CRITIQUE #35: Vérifier l'isolation tenant
        const tokenTenantId = userId; // Utiliser la variable userId normalisée
        if (staffMember.user.id !== tokenTenantId) {
          this.logger.error(
            `Tentative d'accès cross-tenant: staff ${jwtPayload.sub} (tenant ${tokenTenantId}) tente d'accéder avec token de tenant ${staffMember.user.id}`
          );
          throw new UnauthorizedException(
            'Le staff ne appartient pas à la structure indiquée dans le token'
          );
        }
      } else {
        // C'est un token USER classique : { sub: userId, role: userRole }
        // ✅ CORRIGÉ : Préserver req.user existant et merger les propriétés
        request.user = {
          ...(request.user || {}), // Préserver les propriétés existantes
          sub: jwtPayload.sub, // ID de l'utilisateur (pour compatibilité)
          userId: jwtPayload.sub, // ID de l'utilisateur
          role: jwtPayload.role,
          jti: jwtPayload.jti, // Préserver le jti pour la révocation
          type: jwtPayload.type || 'user', // Type de token
        };

        // Pour tous les utilisateurs, vérifier s'ils ont un staff associé
        if (!this.staffService) {
          this.logger.error('StaffService non injecté dans StaffGuard');
          throw new UnauthorizedException('Configuration de sécurité invalide');
        }
        
        const tenantId = request.user.userId || request.user.sub;
        try {
          staffMember = await this.staffService.findByUserId(tenantId);
        } catch (error) {
          this.logger.error('Erreur lors de la recherche du staff par userId:', error);
          throw new UnauthorizedException('Erreur lors de la vérification du staff.');
        }

        // ✅ NOUVEAU : Les USER (propriétaires de structure) ont accès à TOUT
        // Un USER est le propriétaire de sa structure et a tous les droits
        // Si pas de staff associé, créer un staff virtuel avec tous les droits
        if ((request.user.role === UserRole.USER || request.user.role === UserRole.ADMIN || request.user.role === 'ADMIN_LOCAL') && !staffMember) {
          // Créer un staff virtuel avec tous les droits
          staffMember = {
            id: 0,
            role: 'ADMIN_LOCAL' as any, // ✅ Role équivalent pour avoir tous les droits
            userId: tenantId,
            user: { id: tenantId },
          } as any;
          // ✅ Logger l'accès USER pour audit
          this.logger.log(`USER owner access: role=${request.user.role}, tenantId=${tenantId}`);
        }

        // Si toujours pas de staff et ce n'est pas un USER/ADMIN, rejeter
        if (!staffMember && request.user.role !== UserRole.USER && request.user.role !== UserRole.ADMIN && request.user.role !== 'ADMIN_LOCAL') {
          throw new UnauthorizedException(
            'Utilisateur non trouvé en tant que membre du personnel.',
          );
        }
      }

      // À ce stade, staffMember ne peut plus être null
      if (!staffMember) {
        throw new UnauthorizedException('Staff non trouvé après vérification.');
      }

      // Définir request.staff avec les informations complètes
      request.staff = {
        ...staffMember,
        userId: staffMember.user?.id || request.user.userId || request.user.staffId,
        user: staffMember.user || { id: request.user.userId || request.user.staffId },
      };

      // Vérifier les rôles requis
      const requiredStaffRoles = this.reflector.get<StaffRole[]>(
        'rolesInternes',
        context.getHandler(),
      );

      if (requiredStaffRoles && requiredStaffRoles.length > 0) {
        const ownerRoles = [UserRole.ADMIN, UserRole.USER, 'ADMIN_LOCAL'];
        const requestRole = request.user?.role;
        const isOwnerToken = ownerRoles.includes(requestRole);
        if (isOwnerToken && staffMember.role === StaffRole.ADMIN_LOCAL) {
          return true;
        }
        if (!requiredStaffRoles.includes(staffMember.role)) {
          throw new UnauthorizedException(
            `Rôle ${staffMember.role} non autorisé. Rôles requis: ${requiredStaffRoles.join(', ')}`,
          );
        }
      }

      return true;
    } catch (e) {
      if (e instanceof UnauthorizedException) {
        throw e;
      }
      
      // ✅ Gestion spécifique des tokens expirés
      if (e instanceof TokenExpiredError || (e as any).name === 'TokenExpiredError') {
        this.logger.warn(`Token expiré: ${(e as any).expiredAt}`);
        throw new UnauthorizedException('Token expiré. Veuillez vous reconnecter ou utiliser le refresh token.');
      }
      
      this.logger.error('❌ Error in StaffGuard:', e);
      throw new UnauthorizedException('Token invalide');
    }
  }
}
