import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';

import {
  ContextualJwtPayload,
  TempJwtPayload,
  RefreshJwtPayload,
  ClientInfo,
  TokenBindingValidation,
  TokenBindingAnomaly,
  JwtSecurityConfig,
  JwtSecurityEvent,
  SecurityContext,
  UUID
} from '../interfaces/jwt-payload.interface';

import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { MembershipRole, StaffRole } from '../../staff/entities/membership-role.entity';
import { Identity } from '../entities/identity.entity';
import { AuditService } from '../../audit/audit.service';

/**
 * 🔐 Service JWT sécurisé avec token binding et audit complet
 * 
 * FONCTIONNALITÉS:
 * - Token binding strict (device, user-agent, IP heuristique)
 * - JWT contextualisés par membership/structure
 * - Détection d'anomalies comportementales
 * - Révocation granulaire par session
 * - Audit complet des événements de sécurité
 * - Support break-glass et MFA
 */
@Injectable()
export class JwtSecureService {
  private readonly logger = new Logger(JwtSecureService.name);
  private readonly securityConfig: JwtSecurityConfig;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectRepository(StaffMembership)
    private readonly staffMembershipRepository: Repository<StaffMembership>,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    private readonly auditService: AuditService,
  ) {
    // Configuration de sécurité depuis l'environnement
    this.securityConfig = {
      accessTokenTtl: this.configService.get<number>('JWT_ACCESS_TOKEN_TTL', 3600), // 1h
      refreshTokenTtl: this.configService.get<number>('JWT_REFRESH_TOKEN_TTL', 604800), // 7j
      tempTokenTtl: this.configService.get<number>('JWT_TEMP_TOKEN_TTL', 600), // 10min
      strictTokenBinding: this.configService.get<boolean>('JWT_STRICT_TOKEN_BINDING', true),
      strictIpValidation: this.configService.get<boolean>('JWT_STRICT_IP_VALIDATION', false), // Désactivé pour hôpitaux
      geolocationTracking: this.configService.get<boolean>('JWT_GEOLOCATION_TRACKING', false),
      autoRevokeOnAnomaly: this.configService.get<boolean>('JWT_AUTO_REVOKE_ON_ANOMALY', false),
      minConfidenceThreshold: this.configService.get<number>('JWT_MIN_CONFIDENCE_THRESHOLD', 60),
      autoTokenRotation: this.configService.get<boolean>('JWT_AUTO_TOKEN_ROTATION', true),
      maxInactivityDuration: this.configService.get<number>('JWT_MAX_INACTIVITY_DURATION', 28800), // 8h
    };
  }

  /**
   * Génère un token d'accès contextualisé avec token binding
   */
  async generateContextualAccessToken(
    membership: StaffMembership,
    roles: MembershipRole[],
    clientInfo: ClientInfo,
    options: {
      mfaAuthenticated?: boolean;
      breakGlassActive?: boolean;
      breakGlassSessionId?: string;
      customTtl?: number;
    } = {}
  ): Promise<{ token: string; payload: ContextualJwtPayload }> {
    const sessionId = uuidv4();
    const now = Math.floor(Date.now() / 1000);
    const ttl = options.customTtl || this.securityConfig.accessTokenTtl;

    // Calculer le niveau de clearance basé sur les rôles
    const clearanceLevel = this.calculateClearanceLevel(roles.map(r => r.role));

    const payload: ContextualJwtPayload = {
      // Identité & contexte
      sub: membership.identity.id,
      membershipId: membership.id,
      structureId: membership.structureId,
      departmentId: membership.departmentId,
      roles: roles
        .filter((role) => role.isCurrentlyActive())
        .map((role) => role.role),

      // Token binding
      sessionId,
      deviceFingerprint: this.hashDeviceFingerprint(clientInfo),
      userAgentHash: this.hashUserAgent(clientInfo.userAgent),
      ipAddressHash: this.hashIP(clientInfo.ipAddress),

      // Sécurité avancée
      mfaAuthenticated: options.mfaAuthenticated || false,
      clearanceLevel,
      breakGlassActive: options.breakGlassActive || false,
      breakGlassSessionId: options.breakGlassSessionId,

      // JWT standard
      iat: now,
      exp: now + ttl,
      iss: 'AppMed',
      aud: membership.structureId,
      jti: uuidv4(),
    };

    const token = this.jwtService.sign(payload, {
      expiresIn: ttl,
    });

    // Audit de génération de token
    await this.logSecurityEvent({
      type: 'TOKEN_ISSUED',
      identityId: membership.identity.id,
      membershipId: membership.id,
      structureId: membership.structureId,
      sessionId,
      tokenId: payload.jti,
      clientInfo,
      details: {
        success: true,
        metadata: {
          roles: payload.roles,
          clearanceLevel,
          mfaAuthenticated: payload.mfaAuthenticated,
          breakGlassActive: payload.breakGlassActive,
          ttl,
        },
      },
      timestamp: new Date(),
      severity: 'INFO',
    });

    return { token, payload };
  }

  /**
   * Génère un token temporaire pour sélection de structure
   */
  async generateTempToken(
    identity: Identity,
    type: 'STRUCTURE_SELECTION' | 'MFA_CHALLENGE' | 'PASSWORD_RESET',
    clientInfo: ClientInfo,
    additionalData?: any
  ): Promise<{ token: string; payload: TempJwtPayload }> {
    const now = Math.floor(Date.now() / 1000);

    const payload: TempJwtPayload = {
      sub: identity.id,
      type,
      deviceFingerprint: this.hashDeviceFingerprint(clientInfo),
      userAgentHash: this.hashUserAgent(clientInfo.userAgent),
      iat: now,
      exp: now + this.securityConfig.tempTokenTtl,
      ...additionalData,
    };

    const token = this.jwtService.sign(payload, {
      expiresIn: this.securityConfig.tempTokenTtl,
    });

    await this.logSecurityEvent({
      type: 'TOKEN_ISSUED',
      identityId: identity.id,
      clientInfo,
      details: {
        success: true,
        metadata: { tokenType: 'TEMP', tempType: type },
      },
      timestamp: new Date(),
      severity: 'INFO',
    });

    return { token, payload };
  }

  /**
   * Génère un refresh token
   */
  async generateRefreshToken(
    membership: StaffMembership,
    sessionId: UUID,
    clientInfo: ClientInfo
  ): Promise<{ token: string; payload: RefreshJwtPayload }> {
    const now = Math.floor(Date.now() / 1000);

    const payload: RefreshJwtPayload = {
      sub: membership.identity.id,
      membershipId: membership.id,
      sessionId,
      type: 'REFRESH',
      deviceFingerprint: this.hashDeviceFingerprint(clientInfo),
      userAgentHash: this.hashUserAgent(clientInfo.userAgent),
      iat: now,
      exp: now + this.securityConfig.refreshTokenTtl,
    };

    const token = this.jwtService.sign(payload, {
      expiresIn: this.securityConfig.refreshTokenTtl,
    });

    return { token, payload };
  }

  /**
   * Valide un token et effectue le token binding
   */
  async validateToken(
    token: string,
    clientInfo: ClientInfo,
    expectedType?: 'ACCESS' | 'REFRESH' | 'TEMP'
  ): Promise<{
    valid: boolean;
    payload?: ContextualJwtPayload | RefreshJwtPayload | TempJwtPayload;
    bindingValidation: TokenBindingValidation;
  }> {
    try {
      // Vérification JWT standard
      const payload = this.jwtService.verify(token) as any;

      // Validation du type si spécifié
      if (expectedType) {
        const isValidType = this.validateTokenType(payload, expectedType);
        if (!isValidType) {
          await this.logSecurityEvent({
            type: 'BINDING_VIOLATION',
            identityId: payload.sub,
            clientInfo,
            details: {
              success: false,
              reason: `Invalid token type. Expected: ${expectedType}`,
            },
            timestamp: new Date(),
            severity: 'WARNING',
          });
          return {
            valid: false,
            bindingValidation: {
              valid: false,
              confidenceLevel: 0,
              anomalies: [{
                type: 'SUSPICIOUS_PATTERN',
                severity: 'HIGH',
                description: 'Token type mismatch',
                riskScore: 90,
              }],
              recommendedAction: 'DENY',
              validationDetails: {
                deviceMatch: false,
                userAgentMatch: false,
                ipMatch: false,
                sessionValid: false,
              },
            },
          };
        }
      }

      // Token binding validation
      const bindingValidation = await this.validateTokenBinding(payload, clientInfo);

      // Log de validation
      await this.logSecurityEvent({
        type: 'TOKEN_VALIDATED',
        identityId: payload.sub,
        membershipId: payload.membershipId,
        structureId: payload.structureId,
        sessionId: payload.sessionId,
        tokenId: payload.jti,
        clientInfo,
        details: {
          success: bindingValidation.valid,
          reason: bindingValidation.valid ? undefined : 'Token binding validation failed',
          anomalies: bindingValidation.anomalies,
          metadata: {
            confidenceLevel: bindingValidation.confidenceLevel,
            recommendedAction: bindingValidation.recommendedAction,
          },
        },
        timestamp: new Date(),
        severity: bindingValidation.valid ? 'INFO' : 'WARNING',
      });

      return {
        valid: bindingValidation.valid && bindingValidation.confidenceLevel >= this.securityConfig.minConfidenceThreshold,
        payload,
        bindingValidation,
      };

    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.warn(`Token validation failed: ${reason}`);
      
      await this.logSecurityEvent({
        type: 'TOKEN_VALIDATED',
        identityId: 'unknown',
        clientInfo,
        details: {
          success: false,
          reason: `Token validation error: ${reason}`,
        },
        timestamp: new Date(),
        severity: 'ERROR',
      });

      return {
        valid: false,
        bindingValidation: {
          valid: false,
          confidenceLevel: 0,
          anomalies: [{
            type: 'SUSPICIOUS_PATTERN',
            severity: 'CRITICAL',
            description: 'Token validation exception',
            riskScore: 100,
          }],
          recommendedAction: 'DENY',
          validationDetails: {
            deviceMatch: false,
            userAgentMatch: false,
            ipMatch: false,
            sessionValid: false,
          },
        },
      };
    }
  }

  /**
   * Révoque un token spécifique par JTI
   */
  async revokeToken(tokenId: string, reason: string): Promise<void> {
    // TODO: Implémenter un blacklist Redis ou DB pour les tokens révoqués
    // Pour l'instant, on log l'événement
    await this.logSecurityEvent({
      type: 'TOKEN_REVOKED',
      identityId: 'system',
      tokenId,
      clientInfo: {
        ipAddress: 'system',
        userAgent: 'system',
        deviceFingerprint: 'system',
      },
      details: {
        success: true,
        reason,
      },
      timestamp: new Date(),
      severity: 'INFO',
    });

    this.logger.log(`Token ${tokenId} revoked: ${reason}`);
  }

  /**
   * Révoque tous les tokens d'une session
   */
  async revokeSession(sessionId: UUID, reason: string): Promise<void> {
    // TODO: Implémenter révocation par sessionId
    await this.logSecurityEvent({
      type: 'TOKEN_REVOKED',
      identityId: 'system',
      sessionId,
      clientInfo: {
        ipAddress: 'system',
        userAgent: 'system',
        deviceFingerprint: 'system',
      },
      details: {
        success: true,
        reason: `Session revoked: ${reason}`,
        metadata: { revokedSessionId: sessionId },
      },
      timestamp: new Date(),
      severity: 'INFO',
    });

    this.logger.log(`Session ${sessionId} revoked: ${reason}`);
  }

  /**
   * Révoque tous les tokens d'une identity
   */
  async revokeAllTokensForIdentity(identityId: UUID, reason: string): Promise<void> {
    // TODO: Implémenter révocation par identityId
    await this.logSecurityEvent({
      type: 'TOKEN_REVOKED',
      identityId,
      clientInfo: {
        ipAddress: 'system',
        userAgent: 'system',
        deviceFingerprint: 'system',
      },
      details: {
        success: true,
        reason: `All tokens revoked for identity: ${reason}`,
      },
      timestamp: new Date(),
      severity: 'WARNING',
    });

    this.logger.warn(`All tokens revoked for identity ${identityId}: ${reason}`);
  }

  // === MÉTHODES PRIVÉES ===

  /**
   * Valide le token binding
   */
  private async validateTokenBinding(
    payload: any,
    clientInfo: ClientInfo
  ): Promise<TokenBindingValidation> {
    const anomalies: TokenBindingAnomaly[] = [];
    let confidenceLevel = 100;

    // Validation device fingerprint (strict)
    const expectedDeviceFingerprint = this.hashDeviceFingerprint(clientInfo);
    const deviceMatch = payload.deviceFingerprint === expectedDeviceFingerprint;
    if (!deviceMatch) {
      anomalies.push({
        type: 'DEVICE_MISMATCH',
        severity: 'HIGH',
        description: 'Device fingerprint mismatch',
        expected: payload.deviceFingerprint,
        received: expectedDeviceFingerprint,
        riskScore: 85,
      });
      confidenceLevel -= 40;
    }

    // Validation User-Agent (strict)
    const expectedUserAgentHash = this.hashUserAgent(clientInfo.userAgent);
    const userAgentMatch = payload.userAgentHash === expectedUserAgentHash;
    if (!userAgentMatch) {
      anomalies.push({
        type: 'USER_AGENT_CHANGE',
        severity: 'MEDIUM',
        description: 'User-Agent changed',
        expected: payload.userAgentHash,
        received: expectedUserAgentHash,
        riskScore: 60,
      });
      confidenceLevel -= 25;
    }

    // Validation IP (heuristique, pas bloquante)
    const expectedIpHash = this.hashIP(clientInfo.ipAddress);
    const ipMatch = payload.ipAddressHash === expectedIpHash;
    if (!ipMatch) {
      anomalies.push({
        type: 'IP_CHANGE',
        severity: 'LOW', // Pas bloquant en environnement hospitalier
        description: 'IP address changed (heuristic)',
        expected: payload.ipAddressHash,
        received: expectedIpHash,
        riskScore: 30,
      });
      confidenceLevel -= 10; // Impact minimal
    }

    // Validation session (si sessionId présent)
    const sessionValid = payload.sessionId ? await this.validateSession(payload.sessionId) : true;
    if (!sessionValid) {
      anomalies.push({
        type: 'SESSION_HIJACK',
        severity: 'CRITICAL',
        description: 'Session validation failed',
        riskScore: 95,
      });
      confidenceLevel -= 50;
    }

    // Détection de voyage impossible (si géolocalisation activée)
    if (this.securityConfig.geolocationTracking && clientInfo.geolocation) {
      const impossibleTravel = await this.detectImpossibleTravel(payload.sub, clientInfo);
      if (impossibleTravel) {
        anomalies.push({
          type: 'IMPOSSIBLE_TRAVEL',
          severity: 'HIGH',
          description: 'Impossible travel detected',
          riskScore: 80,
        });
        confidenceLevel -= 30;
      }
    }

    // Déterminer l'action recommandée
    let recommendedAction: 'ALLOW' | 'CHALLENGE_MFA' | 'DENY' | 'AUDIT_ALERT' = 'ALLOW';

    // ⚠️ RÈGLE DE TOLÉRANCE PROXY (production) :
    // Quand device + user-agent matchent (le vrai facteur de sécurité du
    // poste), un changement d'IP derrière reverse-proxy/load-balancer ne
    // doit JAMAIS faire rejeter la requête.
    if (deviceMatch && userAgentMatch && !ipMatch) {
      confidenceLevel = Math.max(confidenceLevel, 70);
    }

    if (confidenceLevel < 50) {
      recommendedAction = 'DENY';
    } else if (confidenceLevel < 70) {
      recommendedAction = 'CHALLENGE_MFA';
    } else if (anomalies.some(a => a.severity === 'HIGH' || a.severity === 'CRITICAL')) {
      recommendedAction = 'AUDIT_ALERT';
    }

    return {
      valid: confidenceLevel >= this.securityConfig.minConfidenceThreshold,
      confidenceLevel,
      anomalies,
      recommendedAction,
      validationDetails: {
        deviceMatch,
        userAgentMatch,
        ipMatch,
        sessionValid,
        geolocationConsistent: true, // TODO: implémenter
      },
    };
  }

  /**
   * Valide le type de token
   */
  private validateTokenType(payload: any, expectedType: 'ACCESS' | 'REFRESH' | 'TEMP'): boolean {
    switch (expectedType) {
      case 'ACCESS':
        return payload.membershipId && payload.structureId && payload.roles;
      case 'REFRESH':
        return payload.type === 'REFRESH';
      case 'TEMP':
        return payload.type && ['STRUCTURE_SELECTION', 'MFA_CHALLENGE', 'PASSWORD_RESET'].includes(payload.type);
      default:
        return false;
    }
  }

  /**
   * Valide une session
   */
  private async validateSession(sessionId: UUID): Promise<boolean> {
    // TODO: Implémenter validation session contre Redis/DB
    // Pour l'instant, on considère toutes les sessions valides
    return true;
  }

  /**
   * Détecte un voyage impossible
   */
  private async detectImpossibleTravel(identityId: UUID, clientInfo: ClientInfo): Promise<boolean> {
    // TODO: Implémenter détection de voyage impossible
    // Comparer la géolocalisation actuelle avec la dernière connue
    // Calculer la vitesse de déplacement théorique
    return false;
  }

  /**
   * Calcule le niveau de clearance basé sur les rôles
   */
  private calculateClearanceLevel(roles: StaffRole[]): 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'HIGHLY_CONFIDENTIAL' | 'TOP_SECRET' {
    if (roles.includes(StaffRole.ADMIN_HOPITAL) || roles.includes(StaffRole.MEDECIN_DIRECTEUR)) {
      return 'TOP_SECRET';
    }
    if (roles.includes(StaffRole.MEDECIN_CHEF_SERVICE) || roles.includes(StaffRole.MEDECIN_SUPERVISEUR)) {
      return 'HIGHLY_CONFIDENTIAL';
    }
    if (roles.includes(StaffRole.MEDECIN_SIMPLE) || roles.includes(StaffRole.INFIRMIER_CHEF) || roles.includes(StaffRole.PHARMACIEN)) {
      return 'CONFIDENTIAL';
    }
    if (roles.includes(StaffRole.INFIRMIER_SIMPLE) || roles.includes(StaffRole.LABORANTIN)) {
      return 'INTERNAL';
    }
    return 'PUBLIC';
  }

  /**
   * Hash sécurisé de l'empreinte device
   * ⚠️ L'IP est volontairement EXCLUE du hash : elle change derrière les
   * reverse proxies / load balancers (Cloud Run, Cloudflare, Nginx...).
   * L'IP reste analysée séparément de façon heuristique et non bloquante
   * via `validateTokenBinding` (voir `validateTokenBinding`).
   */
  private hashDeviceFingerprint(clientInfo: ClientInfo): string {
    const combined = `${clientInfo.deviceFingerprint}:${clientInfo.userAgent}`;
    return crypto.createHash('sha256').update(combined).digest('hex');
  }

  /**
   * Hash sécurisé du User-Agent
   */
  private hashUserAgent(userAgent: string): string {
    return crypto.createHash('sha256').update(userAgent).digest('hex');
  }

  /**
   * Hash sécurisé de l'IP
   */
  private hashIP(ipAddress: string): string {
    return crypto.createHash('sha256').update(ipAddress).digest('hex');
  }

  /**
   * Obtient le sous-réseau IP (pour fingerprinting moins strict)
   */
  private getIPSubnet(ipAddress: string): string {
    // Pour IPv4, prendre les 3 premiers octets
    const parts = ipAddress.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
    }
    // Pour IPv6, prendre les 4 premiers groupes
    const ipv6Parts = ipAddress.split(':');
    if (ipv6Parts.length >= 4) {
      return `${ipv6Parts.slice(0, 4).join(':')}::`;
    }
    return ipAddress;
  }

  /**
   * Log un événement de sécurité JWT
   */
  private async logSecurityEvent(event: JwtSecurityEvent): Promise<void> {
    try {
      // TODO: Intégrer avec le service d'audit existant
      // await this.auditService.logJwtSecurityEvent(event);
      
      // Pour l'instant, log simple
      this.logger.log(`JWT Security Event: ${event.type} for identity ${event.identityId}`, {
        ...event,
        clientInfo: {
          ...event.clientInfo,
          deviceFingerprint: event.clientInfo.deviceFingerprint.substring(0, 8) + '...',
        },
      });
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.error(`Failed to log JWT security event: ${reason}`);
    }
  }
}