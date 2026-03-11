// 📁 src/offline/services/auth-offline.service.ts
// Service d'authentification enrichi pour le mode offline

import {
  Injectable,
  Logger,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';
import { Request } from 'express';

import { Staff, StaffRole } from '../../staff/staff.entity';
import {
  Subscription,
  SubscriptionStatus,
  PlanType,
} from '../../subscription/subscription.entity';
import {
  JwtPayloadOffline,
  RefreshTokenPayload,
  SubscriptionLimits,
} from '../interfaces/jwt-payload-offline.interface';
import { TrustLevel } from '../enums/trust-level.enum';
import { DeviceFingerprintService } from './device-fingerprint.service';
import { MedicalAuditService } from './medical-audit.service';
import { MedicalAuditAction } from '../entities/medical-audit-log.entity';
import { DatabaseRoutingService } from './database-routing.service';
import { TokenBlacklist } from '../entities/staff-cache.sqlite';

/**
 * Réponse de l'authentification
 */
export interface AuthOfflineResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: 'Bearer';
  staff: {
    id: number;
    email: string;
    role: StaffRole;
    displayName?: string;
  };
  subscription: {
    status: SubscriptionStatus;
    planType: PlanType;
    expiresAt?: Date;
  };
  deviceId: string;
  appInstanceId: string;
}

@Injectable()
export class AuthOfflineService {
  private readonly logger = new Logger(AuthOfflineService.name);
  private readonly jwtSecret: string;
  private readonly jwtRefreshSecret: string;
  private readonly accessTokenExpiry: number = 15 * 60; // 15 minutes en secondes
  private readonly refreshTokenExpiry: number = 7 * 24 * 60 * 60; // 7 jours en secondes

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private deviceFingerprintService: DeviceFingerprintService,
    private auditService: MedicalAuditService,
    private databaseRouting: DatabaseRoutingService,
  ) {
    this.jwtSecret =
      this.configService.get<string>('JWT_SECRET') || 'default-secret';
    this.jwtRefreshSecret =
      this.configService.get<string>('JWT_REFRESH_SECRET') ||
      'default-refresh-secret';

    const accessExpiry = this.configService.get<string>('JWT_EXPIRES_IN');
    if (accessExpiry) {
      this.accessTokenExpiry = this.parseExpiryToSeconds(accessExpiry);
    }
  }

  /**
   * Génère des tokens enrichis pour l'authentification offline
   */
  async generateTokens(
    staff: Staff,
    subscription: Subscription,
    request: Request,
    appInstanceId?: string,
  ): Promise<AuthOfflineResponse> {
    // Générer ou récupérer l'app instance ID
    const instanceId =
      appInstanceId ||
      (request.headers['x-app-instance-id'] as string) ||
      this.deviceFingerprintService.generateAppInstanceId();

    // Générer le device ID
    const deviceId = this.deviceFingerprintService.generateDeviceId(
      request,
      instanceId,
    );

    const now = Math.floor(Date.now() / 1000);
    const jti = uuidv4();

    // Construire le payload enrichi
    const accessPayload: JwtPayloadOffline = {
      // Identifiants
      sub: staff.id,
      email: staff.email,
      role: staff.role,
      type: 'staff',
      userId: staff.user.id,
      structureId: staff.user.id,

      // Device Binding
      deviceId,
      appInstanceId: instanceId,

      // Abonnement
      subscriptionStatus: subscription.status,
      subscriptionPlan: subscription.planType,
      subscriptionExpiresAt: subscription.currentPeriodEnd?.getTime() || 0,
      subscriptionLimits: this.extractSubscriptionLimits(subscription),

      // Permissions
      permissions: this.getPermissionsForRole(staff.role),

      // Sécurité
      jti,
      iat: now,
      exp: now + this.accessTokenExpiry,

      // Métadonnées
      displayName: staff.prenom ? `${staff.prenom} ${staff.nom}` : staff.nom,
      speciality: staff.speciality,
      numeroOrdre: staff.numeroOrdre,
    };

    // Générer le refresh token (minimal)
    const refreshPayload: RefreshTokenPayload = {
      sub: staff.id,
      userId: staff.user.id,
      type: 'refresh',
      jti: uuidv4(),
      deviceId,
      exp: now + this.refreshTokenExpiry,
    };

    // Signer les tokens
    const accessToken = await this.jwtService.signAsync(accessPayload, {
      secret: this.jwtSecret,
    });

    const refreshToken = await this.jwtService.signAsync(refreshPayload, {
      secret: this.jwtRefreshSecret,
    });

    // Audit log
    await this.auditService.log({
      actorId: staff.id,
      actorEmail: staff.email,
      actorRole: staff.role,
      action: MedicalAuditAction.AUTH_LOGIN,
      entityType: 'Auth',
      tenantId: staff.user.id,
      trustLevel: TrustLevel.FULL,
      isOnline: true,
      deviceIdHash: this.hashString(deviceId),
      ipHash: this.hashIp(request),
      userAgent: request.headers['user-agent'],
      metadata: {
        appInstanceId: instanceId,
        subscriptionPlan: subscription.planType,
      },
    });

    this.logger.log(
      `Tokens generated for staff ${staff.email} (${staff.role})`,
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: this.accessTokenExpiry,
      tokenType: 'Bearer',
      staff: {
        id: staff.id,
        email: staff.email,
        role: staff.role,
        displayName: accessPayload.displayName,
      },
      subscription: {
        status: subscription.status,
        planType: subscription.planType,
        expiresAt: subscription.currentPeriodEnd,
      },
      deviceId,
      appInstanceId: instanceId,
    };
  }

  /**
   * Rafraîchit les tokens
   */
  async refreshTokens(
    refreshToken: string,
    request: Request,
    staff: Staff,
    subscription: Subscription,
  ): Promise<AuthOfflineResponse> {
    try {
      // Vérifier le refresh token
      const payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        refreshToken,
        { secret: this.jwtRefreshSecret },
      );

      // Vérifier le device binding
      const appInstanceId = request.headers['x-app-instance-id'] as string;
      if (appInstanceId) {
        const currentDeviceId = this.deviceFingerprintService.generateDeviceId(
          request,
          appInstanceId,
        );

        // Vérification avec tolérance modérée
        const validation =
          this.deviceFingerprintService.validateDeviceIdWithTolerance(
            request,
            appInstanceId,
            payload.deviceId,
            'moderate',
          );

        if (!validation.valid) {
          this.logger.warn(
            `Refresh token device mismatch for staff ${payload.sub}`,
          );
          throw new UnauthorizedException(
            'Device mismatch - please login again',
          );
        }

        if (validation.riskLevel === 'high') {
          this.logger.warn(
            `High risk device change during refresh for staff ${payload.sub}`,
          );
        }
      }

      // Générer de nouveaux tokens
      return this.generateTokens(staff, subscription, request, appInstanceId);
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error('Error refreshing tokens:', error);
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  /**
   * Vérifie si un token est dans la blacklist
   */
  async isTokenRevoked(jti: string): Promise<boolean> {
    try {
      // Obtenir le repository SQLite local
      const blacklistRepo =
        this.databaseRouting.getLocalRepository<TokenBlacklist>(TokenBlacklist);

      if (!blacklistRepo) {
        // SQLite non disponible, vérifier dans le cloud si online
        if (this.databaseRouting.isOnline()) {
          // En production, on pourrait aussi vérifier dans PostgreSQL
          // Pour l'instant, on retourne false si SQLite n'est pas disponible
          return false;
        }
        return false;
      }

      // Vérifier dans la blacklist locale
      const blacklisted = await blacklistRepo.findOne({
        where: { jti },
      });

      if (!blacklisted) {
        return false;
      }

      // Vérifier si le token n'a pas expiré
      const now = new Date();
      if (blacklisted.expiresAt && blacklisted.expiresAt < now) {
        // Token expiré, on peut le supprimer de la blacklist
        await blacklistRepo.delete({ jti });
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error('Error checking token blacklist:', error);
      // En cas d'erreur, on considère que le token n'est pas révoqué
      // pour ne pas bloquer l'utilisateur
      return false;
    }
  }

  /**
   * Révoque un token (l'ajoute à la blacklist)
   */
  async revokeToken(
    jti: string,
    staffId?: number,
    reason?: string,
    expiresAt?: Date,
  ): Promise<void> {
    try {
      const blacklistRepo =
        this.databaseRouting.getLocalRepository<TokenBlacklist>(TokenBlacklist);

      if (!blacklistRepo) {
        this.logger.warn('⚠️ SQLite not available, cannot revoke token');
        return;
      }

      // Calculer la date d'expiration si non fournie (7 jours par défaut)
      const expirationDate =
        expiresAt || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      // Vérifier si le token n'est pas déjà dans la blacklist
      const existing = await blacklistRepo.findOne({ where: { jti } });
      if (existing) {
        this.logger.debug(`Token ${jti} already revoked`);
        return;
      }

      // Ajouter à la blacklist
      const blacklistEntry = blacklistRepo.create({
        jti,
        staffId,
        reason: reason || 'manual_revocation',
        expiresAt: expirationDate,
      });

      await blacklistRepo.save(blacklistEntry);
      this.logger.log(
        `✅ Token ${jti} revoked (reason: ${reason || 'manual'})`,
      );
    } catch (error) {
      this.logger.error('Error revoking token:', error);
      throw error;
    }
  }

  /**
   * Nettoie les tokens expirés de la blacklist
   */
  async cleanupExpiredTokens(): Promise<number> {
    try {
      const blacklistRepo =
        this.databaseRouting.getLocalRepository<TokenBlacklist>(TokenBlacklist);

      if (!blacklistRepo) {
        return 0;
      }

      const now = new Date();
      const result = await blacklistRepo
        .createQueryBuilder()
        .delete()
        .where('expires_at < :now', { now })
        .execute();

      const deletedCount = result.affected || 0;
      if (deletedCount > 0) {
        this.logger.log(
          `🧹 Cleaned up ${deletedCount} expired tokens from blacklist`,
        );
      }

      return deletedCount;
    } catch (error) {
      this.logger.error('Error cleaning up expired tokens:', error);
      return 0;
    }
  }

  /**
   * Extrait les limites d'abonnement
   */
  private extractSubscriptionLimits(
    subscription: Subscription,
  ): SubscriptionLimits {
    return {
      maxStaff: subscription.maxStaff,
      maxPatients: subscription.maxPatients,
      maxMonthlyConsultations: subscription.maxMonthlyConsultations,
      maxActiveHospitalizations: subscription.maxActiveHospitalizations,
      maxMonthlySurgeries: subscription.maxMonthlySurgeries,
      hasIAFeatures: subscription.hasIAFeatures,
      hasAdvancedReports: subscription.hasAdvancedReports,
      hasMultiDepartment: subscription.hasMultiDepartment,
      hasApiAccess: subscription.hasApiAccess,
    };
  }

  /**
   * Retourne les permissions pour un rôle donné
   */
  private getPermissionsForRole(role: StaffRole): string[] {
        const permissions = {
      [StaffRole.ADMIN_LOCAL]: [
        'patient.read',
        'patient.write',
        'patient.delete',
        'consultation.read',
        'consultation.write',
        'consultation.delete',
        'ordonnance.read',
        'ordonnance.write',
        'examen.read',
        'examen.write',
        'hospitalization.read',
        'hospitalization.write',
        'staff.read',
        'staff.write',
        'staff.delete',
        'department.read',
        'department.write',
        'facturation.read',
        'facturation.write',
        'pharmacie.read',
        'pharmacie.write',
        'settings.read',
        'settings.write',
      ],
      [StaffRole.MEDECIN]: [
        'patient.read',
        'patient.write',
        'consultation.read',
        'consultation.write',
        'ordonnance.read',
        'ordonnance.write',
        'examen.read',
        'examen.write',
        'hospitalization.read',
        'hospitalization.write',
      ],
      [StaffRole.MEDECIN_SIMPLE]: [
        'patient.read',
        'patient.write',
        'consultation.read',
        'consultation.write',
        'ordonnance.read',
        'ordonnance.write',
        'examen.read',
        'examen.write',
      ],
      [StaffRole.INFIRMIER]: [
        'patient.read',
        'patient.write',
        'consultation.read',
        'ordonnance.read',
        'examen.read',
        'hospitalization.read',
        'hospitalization.write',
        'nurse.read',
        'nurse.write',
      ],
      [StaffRole.SECRETAIRE]: [
        'patient.read',
        'patient.write',
        'consultation.read',
        'appointment.read',
        'appointment.write',
        'waiting-queue.read',
        'waiting-queue.write',
      ],
      [StaffRole.PHARMACIEN]: [
        'ordonnance.read',
        'pharmacie.read',
        'pharmacie.write',
        'patient.read',
      ],
      [StaffRole.LABO]: ['examen.read', 'examen.write', 'patient.read'],
      [StaffRole.ADMIN_GLOBAL]: [
        '*', // Toutes les permissions
      ],
    };

    return permissions[role] || [];
  }

  /**
   * Parse une durée d'expiration en secondes
   */
  private parseExpiryToSeconds(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) {
      return 900; // 15 minutes par défaut
    }

    const value = parseInt(match[1] ?? '15', 10);
    const unit = match[2] ?? 'm';

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 3600;
      case 'd':
        return value * 86400;
      default:
        return 900;
    }
  }

  /**
   * Hash une chaîne
   */
  private hashString(value: string): string {
    return crypto
      .createHash('sha256')
      .update(value + this.jwtSecret)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * Hash l'IP
   */
  private hashIp(request: Request): string {
    const ip = this.getClientIp(request);
    return this.hashString(ip);
  }

  /**
   * Récupère l'IP du client
   */
  private getClientIp(request: Request): string {
    const forwardedFor = request.headers['x-forwarded-for'];
    if (forwardedFor) {
      const ips = Array.isArray(forwardedFor)
        ? forwardedFor[0]
        : forwardedFor.split(',')[0];
      return ips?.trim() ?? 'unknown';
    }
    return request.ip || request.socket?.remoteAddress || 'unknown';
  }
}
