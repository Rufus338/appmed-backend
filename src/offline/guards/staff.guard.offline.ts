// 📁 src/offline/guards/staff.guard.offline.ts
// Guard adaptatif avec Trust Level pour authentification offline

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { TokenExpiredError } from 'jsonwebtoken';
import { Request } from 'express';

import { StaffRole } from '../../staff/staff.entity';
import { ConnectionManagerService } from '../services/connection-manager.service';
import { DeviceFingerprintService } from '../services/device-fingerprint.service';
import { AuthOfflineService } from '../services/auth-offline.service';
import {
  TrustLevel,
  calculateTrustLevel,
  isActionAllowed,
  TRUST_LEVEL_PERMISSIONS,
} from '../enums/trust-level.enum';
import {
  JwtPayloadOffline,
  AuthContextOffline,
} from '../interfaces/jwt-payload-offline.interface';

/**
 * Métadonnées pour les actions requises
 */
export const REQUIRED_ACTION_KEY = 'requiredAction';

@Injectable()
export class StaffGuardOffline implements CanActivate {
  private readonly logger = new Logger(StaffGuardOffline.name);

  constructor(
    private jwtService: JwtService,
    private reflector: Reflector,
    private configService: ConfigService,
    private connectionManager: ConnectionManagerService,
    private deviceFingerprintService: DeviceFingerprintService,
    private authOfflineService: AuthOfflineService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const authHeader = request.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token manquant');
    }

    const token = authHeader.split(' ')[1];

    if (!token) {
      throw new UnauthorizedException('Token invalide');
    }

    try {
      // ✅ 1. Valider le token JWT (fonctionne toujours, même offline)
      const jwtSecret = this.configService.get<string>('JWT_SECRET');
      if (!jwtSecret) {
        this.logger.error('❌ JWT_SECRET non défini');
        throw new UnauthorizedException('Configuration de sécurité invalide');
      }

      const jwtPayload = await this.jwtService.verifyAsync<JwtPayloadOffline>(
        token,
        { secret: jwtSecret },
      );

      // ✅ 1.5. Vérifier si le token est révoqué (blacklist)
      if (jwtPayload.jti) {
        const isRevoked = await this.authOfflineService.isTokenRevoked(jwtPayload.jti);
        if (isRevoked) {
          this.logger.warn(`⚠️ Token ${jwtPayload.jti} is revoked (blacklisted)`);
          throw new UnauthorizedException('Token révoqué. Veuillez vous reconnecter.');
        }
      }

      // ✅ 2. Détecter l'état de connexion
      const isOnline = this.connectionManager.isConnected();
      const offlineDurationMs = this.connectionManager.getOfflineDuration();

      // ✅ 3. Calculer le Trust Level
      const trustLevel = calculateTrustLevel(offlineDurationMs, isOnline);
      this.logger.debug(
        `Trust Level: ${trustLevel} (online: ${isOnline}, offline: ${offlineDurationMs}ms)`
      );

      // ✅ 4. Vérifier le Device Binding
      const appInstanceId = request.headers['x-app-instance-id'] as string;
      if (jwtPayload.deviceId && appInstanceId) {
        const deviceValidation =
          this.deviceFingerprintService.validateDeviceIdWithTolerance(
            request,
            appInstanceId,
            jwtPayload.deviceId,
            isOnline ? 'strict' : 'moderate',
          );

        if (!deviceValidation.valid) {
          this.logger.warn(
            `⚠️ Device binding validation failed for staff ${jwtPayload.sub}`
          );
          throw new UnauthorizedException(
            'Ce token ne peut pas être utilisé sur cet appareil'
          );
        }

        if (deviceValidation.riskLevel === 'high') {
          this.logger.warn(
            `⚠️ High risk device change detected for staff ${jwtPayload.sub}`
          );
          // Log mais autoriser (pour ne pas bloquer l'utilisateur)
        }
      }

      // ✅ 5. Vérifier le niveau de confiance bloqué
      if (trustLevel === TrustLevel.BLOCKED) {
        throw new ForbiddenException(
          'Mode offline trop long (> 24h). Veuillez vous reconnecter pour continuer.'
        );
      }

      // ✅ 6. Vérifier l'action requise par le endpoint
      const requiredAction = this.reflector.get<keyof typeof TRUST_LEVEL_PERMISSIONS[TrustLevel]>(
        REQUIRED_ACTION_KEY,
        context.getHandler(),
      );

      if (requiredAction && !isActionAllowed(trustLevel, requiredAction)) {
        const permissions = TRUST_LEVEL_PERMISSIONS[trustLevel];
        throw new ForbiddenException(
          `Action "${requiredAction}" non autorisée en mode ${trustLevel}. ` +
          `Reconnectez-vous pour accéder à cette fonctionnalité.`
        );
      }

      // ✅ 7. Vérifier les rôles internes requis
      const requiredStaffRoles = this.reflector.get<StaffRole[]>(
        'rolesInternes',
        context.getHandler(),
      );

      if (requiredStaffRoles && requiredStaffRoles.length > 0) {
        if (!requiredStaffRoles.includes(jwtPayload.role)) {
          throw new UnauthorizedException(
            `Rôle ${jwtPayload.role} non autorisé. Rôles requis: ${requiredStaffRoles.join(', ')}`
          );
        }
      }

      // ✅ 8. Vérifier l'isolation tenant
      const tokenTenantId = jwtPayload.userId || jwtPayload.structureId;
      if (!tokenTenantId) {
        throw new UnauthorizedException('Token invalide: tenant ID manquant');
      }

      // ✅ 9. Construire le contexte d'authentification
      const authContext: AuthContextOffline = {
        payload: jwtPayload,
        trustLevel,
        isOnline,
        offlineDurationMs,
        deviceInfo: {
          userAgent: request.headers['user-agent'] || 'unknown',
          ipHash: '', // Calculé par le service
          appInstanceId: appInstanceId || 'unknown',
        },
        lastOnlineVerification: jwtPayload.iat * 1000,
        isEmergencyMode: false, // Sera mis à jour si mode urgence
      };

      // ✅ 10. Injecter dans la requête
      request.user = {
        sub: jwtPayload.sub,
        staffId: jwtPayload.sub,
        userId: tokenTenantId,
        role: jwtPayload.role,
        jti: jwtPayload.jti,
        type: jwtPayload.type,
        trustLevel,
        isOnline,
      };

      (request as any).staff = {
        id: jwtPayload.sub,
        email: jwtPayload.email,
        role: jwtPayload.role,
        userId: tokenTenantId,
        user: { id: tokenTenantId },
        displayName: jwtPayload.displayName,
        speciality: jwtPayload.speciality,
        numeroOrdre: jwtPayload.numeroOrdre,
      };

      (request as any).authContext = authContext;

      // ✅ 11. Log pour audit
      this.logger.debug(
        `Auth OK: staff=${jwtPayload.sub}, role=${jwtPayload.role}, trust=${trustLevel}`
      );

      return true;
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }

      if (error instanceof TokenExpiredError) {
        this.logger.warn('Token expiré');
        throw new UnauthorizedException(
          'Token expiré. Veuillez vous reconnecter ou utiliser le refresh token.'
        );
      }

      this.logger.error('Erreur dans StaffGuardOffline:', error);
      throw new UnauthorizedException('Token invalide');
    }
  }
}

/**
 * Décorateur pour spécifier l'action requise par un endpoint
 */
import { SetMetadata } from '@nestjs/common';

export const RequireAction = (
  action: keyof typeof TRUST_LEVEL_PERMISSIONS[TrustLevel]
) => SetMetadata(REQUIRED_ACTION_KEY, action);

/**
 * Décorateurs de raccourcis pour les actions courantes
 */
export const RequireRead = () => RequireAction('canRead');
export const RequireCreate = () => RequireAction('canCreate');
export const RequireUpdate = () => RequireAction('canUpdate');
export const RequireDelete = () => RequireAction('canDelete');
export const RequireValidate = () => RequireAction('canValidate');
export const RequirePrescribe = () => RequireAction('canPrescribe');

