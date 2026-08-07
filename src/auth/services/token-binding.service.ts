import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import * as geoip from 'geoip-lite';

import {
  ClientInfo,
  TokenBindingValidation,
  TokenBindingAnomaly,
  UUID
} from '../interfaces/jwt-payload.interface';

import { Identity } from '../entities/identity.entity';
import { AuditService } from '../../audit/audit.service';

/**
 * 🔐 Service Token Binding avancé
 * 
 * FONCTIONNALITÉS:
 * - Validation stricte device fingerprint + User-Agent
 * - Validation heuristique IP (pas bloquante)
 * - Détection de voyage impossible
 * - Profilage comportemental
 * - Gestion des environnements hospitaliers (postes partagés)
 * - Audit détaillé des anomalies
 */

interface UserProfile {
  identityId: UUID;
  commonLocations: {
    ipSubnet: string;
    country: string;
    region: string;
    city: string;
    frequency: number;
    lastSeen: Date;
  }[];
  commonDevices: {
    deviceFingerprint: string;
    userAgentHash: string;
    platform: string;
    browser: string;
    frequency: number;
    lastSeen: Date;
  }[];
  workingHours: {
    timezone: string;
    typicalStartHour: number;
    typicalEndHour: number;
    workDays: number[]; // 0-6, 0 = dimanche
  };
  behaviorPatterns: {
    averageSessionDuration: number;
    typicalStructureSwitchFrequency: number;
    commonAccessPatterns: string[];
  };
  riskProfile: {
    baseRiskScore: number;
    recentAnomalies: number;
    lastRiskAssessment: Date;
  };
}

interface LocationInfo {
  country: string;
  region: string;
  city: string;
  timezone: string;
  coordinates: {
    lat: number;
    lon: number;
  };
}

@Injectable()
export class TokenBindingService {
  private readonly logger = new Logger(TokenBindingService.name);

  // Configuration
  private readonly strictMode: boolean;
  private readonly hospitalMode: boolean;
  private readonly maxTravelSpeed: number; // km/h
  private readonly suspiciousHourStart: number;
  private readonly suspiciousHourEnd: number;

  constructor(
    private readonly configService: ConfigService,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    private readonly auditService: AuditService,
  ) {
    this.strictMode = this.configService.get<boolean>('TOKEN_BINDING_STRICT_MODE', false);
    this.hospitalMode = this.configService.get<boolean>('TOKEN_BINDING_HOSPITAL_MODE', true);
    this.maxTravelSpeed = this.configService.get<number>('TOKEN_BINDING_MAX_TRAVEL_SPEED', 800); // 800 km/h (avion)
    this.suspiciousHourStart = this.configService.get<number>('TOKEN_BINDING_SUSPICIOUS_HOUR_START', 22);
    this.suspiciousHourEnd = this.configService.get<number>('TOKEN_BINDING_SUSPICIOUS_HOUR_END', 6);
  }

  /**
   * Valide le token binding avec analyse comportementale
   */
  async validateTokenBinding(
    identityId: UUID,
    expectedDeviceFingerprint: string,
    expectedUserAgentHash: string,
    expectedIpHash: string,
    currentClientInfo: ClientInfo
  ): Promise<TokenBindingValidation> {
    const anomalies: TokenBindingAnomaly[] = [];
    let confidenceLevel = 100;

    try {
      // 1. Validation stricte device fingerprint
      const currentDeviceHash = this.hashDeviceFingerprint(currentClientInfo);
      const deviceMatch = expectedDeviceFingerprint === currentDeviceHash;
      
      if (!deviceMatch) {
        anomalies.push({
          type: 'DEVICE_MISMATCH',
          severity: 'HIGH',
          description: 'Device fingerprint does not match',
          expected: expectedDeviceFingerprint.substring(0, 8) + '...',
          received: currentDeviceHash.substring(0, 8) + '...',
          riskScore: this.hospitalMode ? 70 : 90, // Moins strict en mode hôpital
        });
        confidenceLevel -= this.hospitalMode ? 30 : 50;
      }

      // 2. Validation stricte User-Agent
      const currentUserAgentHash = this.hashUserAgent(currentClientInfo.userAgent);
      const userAgentMatch = expectedUserAgentHash === currentUserAgentHash;
      
      if (!userAgentMatch) {
        anomalies.push({
          type: 'USER_AGENT_CHANGE',
          severity: 'MEDIUM',
          description: 'User-Agent has changed',
          expected: expectedUserAgentHash.substring(0, 8) + '...',
          received: currentUserAgentHash.substring(0, 8) + '...',
          riskScore: 60,
        });
        confidenceLevel -= 25;
      }

      // 3. Validation heuristique IP (pas bloquante)
      const currentIpHash = this.hashIP(currentClientInfo.ipAddress);
      const ipMatch = expectedIpHash === currentIpHash;
      
      if (!ipMatch) {
        const ipAnomaly = await this.analyzeIPChange(identityId, currentClientInfo.ipAddress);
        anomalies.push(ipAnomaly);
        confidenceLevel -= ipAnomaly.riskScore / 10; // Impact réduit
      }

      // 4. Analyse comportementale avancée
      const behaviorAnomalies = await this.analyzeBehaviorPatterns(identityId, currentClientInfo);
      anomalies.push(...behaviorAnomalies);
      
      // Réduire la confiance basée sur les anomalies comportementales
      const behaviorRiskScore = behaviorAnomalies.reduce((sum, a) => sum + a.riskScore, 0);
      confidenceLevel -= Math.min(behaviorRiskScore / 5, 30);

      // 5. Détection de voyage impossible
      const travelAnomaly = await this.detectImpossibleTravel(identityId, currentClientInfo);
      if (travelAnomaly) {
        anomalies.push(travelAnomaly);
        confidenceLevel -= travelAnomaly.riskScore / 3;
      }

      // 6. Analyse temporelle (heures suspectes)
      const timeAnomaly = this.analyzeAccessTime(currentClientInfo);
      if (timeAnomaly) {
        anomalies.push(timeAnomaly);
        confidenceLevel -= timeAnomaly.riskScore / 10;
      }

      // Assurer que le niveau de confiance reste dans [0, 100]
      confidenceLevel = Math.max(0, Math.min(100, confidenceLevel));

      // ⚠️ RÈGLE DE TOLÉRANCE PROXY (production) :
      // Quand device + user-agent matchent (le vrai facteur de sécurité du
      // poste), un changement d'IP derrière reverse-proxy/load-balancer ne
      // doit JAMAIS faire rejeter la requête. On ramène la confiance à un
      // niveau acceptable si seul l'IP a divergé.
      if (deviceMatch && userAgentMatch && !ipMatch) {
        confidenceLevel = Math.max(confidenceLevel, 80);
        this.logger.debug(
          'Token binding: device+UA OK, IP changée (proxy) — confiance maintenue à 80',
        );
      }

      // Déterminer l'action recommandée
      const recommendedAction = this.determineRecommendedAction(confidenceLevel, anomalies);

      // Mettre à jour le profil utilisateur
      await this.updateUserProfile(identityId, currentClientInfo, anomalies);

      return {
        valid: confidenceLevel >= 70, // Seuil ajustable
        confidenceLevel,
        anomalies,
        recommendedAction,
        validationDetails: {
          deviceMatch,
          userAgentMatch,
          ipMatch,
          sessionValid: true, // TODO: implémenter validation session
          geolocationConsistent: !travelAnomaly,
        },
      };

    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.error(`Token binding validation error: ${reason}`);
      
      return {
        valid: false,
        confidenceLevel: 0,
        anomalies: [{
          type: 'SUSPICIOUS_PATTERN',
          severity: 'CRITICAL',
          description: 'Token binding validation failed with error',
          riskScore: 100,
        }],
        recommendedAction: 'DENY',
        validationDetails: {
          deviceMatch: false,
          userAgentMatch: false,
          ipMatch: false,
          sessionValid: false,
        },
      };
    }
  }

  /**
   * Génère un device fingerprint sécurisé
   */
  generateDeviceFingerprint(clientInfo: ClientInfo): string {
    return this.hashDeviceFingerprint(clientInfo);
  }

  /**
   * Génère un hash User-Agent
   */
  generateUserAgentHash(userAgent: string): string {
    return this.hashUserAgent(userAgent);
  }

  /**
   * Génère un hash IP
   */
  generateIPHash(ipAddress: string): string {
    return this.hashIP(ipAddress);
  }

  // === MÉTHODES PRIVÉES ===

  /**
   * Analyse le changement d'IP
   */
  private async analyzeIPChange(identityId: UUID, currentIP: string): Promise<TokenBindingAnomaly> {
    try {
      const locationInfo = this.getLocationInfo(currentIP);
      const userProfile = await this.getUserProfile(identityId);

      // Vérifier si l'IP est dans une localisation connue
      const isKnownLocation = userProfile?.commonLocations?.some(loc => 
        loc.country === locationInfo.country && 
        loc.region === locationInfo.region
      );

      if (isKnownLocation) {
        return {
          type: 'IP_CHANGE',
          severity: 'LOW',
          description: 'IP changed but location is known',
          riskScore: 20,
        };
      }

      // Vérifier si c'est dans le même pays
      const sameCountry = userProfile?.commonLocations?.some(loc => 
        loc.country === locationInfo.country
      );

      if (sameCountry) {
        return {
          type: 'IP_CHANGE',
          severity: 'LOW',
          description: 'IP changed within same country',
          riskScore: 35,
        };
      }

      // Changement de pays
      return {
        type: 'IP_CHANGE',
        severity: 'MEDIUM',
        description: `IP changed to new country: ${locationInfo.country}`,
        riskScore: 50,
      };

    } catch (error) {
      return {
        type: 'IP_CHANGE',
        severity: 'LOW',
        description: 'IP changed (geolocation unavailable)',
        riskScore: 30,
      };
    }
  }

  /**
   * Analyse les patterns comportementaux
   */
  private async analyzeBehaviorPatterns(identityId: UUID, clientInfo: ClientInfo): Promise<TokenBindingAnomaly[]> {
    const anomalies: TokenBindingAnomaly[] = [];
    
    try {
      const userProfile = await this.getUserProfile(identityId);
      if (!userProfile) {
        return anomalies; // Pas de profil = pas d'anomalie détectable
      }

      // 1. Vérifier les heures de travail habituelles
      const currentHour = new Date().getHours();
      const isWorkingHours = currentHour >= userProfile.workingHours.typicalStartHour && 
                            currentHour <= userProfile.workingHours.typicalEndHour;
      
      if (!isWorkingHours && !this.isWeekend()) {
        anomalies.push({
          type: 'SUSPICIOUS_PATTERN',
          severity: 'LOW',
          description: 'Access outside typical working hours',
          riskScore: 25,
        });
      }

      // 2. Vérifier la fréquence d'accès
      const recentAccess = await this.getRecentAccessCount(identityId, 3600000); // 1 heure
      if (recentAccess > userProfile.behaviorPatterns.typicalStructureSwitchFrequency * 3) {
        anomalies.push({
          type: 'SUSPICIOUS_PATTERN',
          severity: 'MEDIUM',
          description: 'Unusually high access frequency',
          riskScore: 40,
        });
      }

      // 3. Vérifier les devices habituels
      const isKnownDevice = userProfile.commonDevices.some(device => 
        device.deviceFingerprint === this.hashDeviceFingerprint(clientInfo)
      );

      if (!isKnownDevice) {
        anomalies.push({
          type: 'DEVICE_MISMATCH',
          severity: this.hospitalMode ? 'LOW' : 'MEDIUM',
          description: 'New device not in user profile',
          riskScore: this.hospitalMode ? 30 : 50,
        });
      }

    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.warn(`Behavior pattern analysis failed: ${reason}`);
    }

    return anomalies;
  }

  /**
   * Détecte un voyage impossible
   */
  private async detectImpossibleTravel(identityId: UUID, clientInfo: ClientInfo): Promise<TokenBindingAnomaly | null> {
    try {
      const currentLocation = this.getLocationInfo(clientInfo.ipAddress);
      const lastKnownLocation = await this.getLastKnownLocation(identityId);

      if (!lastKnownLocation || !currentLocation.coordinates) {
        return null; // Pas assez de données
      }

      const distance = this.calculateDistance(
        lastKnownLocation.coordinates,
        currentLocation.coordinates
      );

      const timeDiff = Date.now() - lastKnownLocation.lastSeen.getTime();
      const hoursDiff = timeDiff / (1000 * 60 * 60);
      const requiredSpeed = distance / hoursDiff;

      if (requiredSpeed > this.maxTravelSpeed) {
        return {
          type: 'IMPOSSIBLE_TRAVEL',
          severity: 'HIGH',
          description: `Impossible travel: ${distance.toFixed(0)}km in ${hoursDiff.toFixed(1)}h (${requiredSpeed.toFixed(0)}km/h)`,
          riskScore: 80,
        };
      }

      return null;
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.warn(`Impossible travel detection failed: ${reason}`);
      return null;
    }
  }

  /**
   * Analyse l'heure d'accès
   */
  private analyzeAccessTime(clientInfo: ClientInfo): TokenBindingAnomaly | null {
    const now = new Date();
    const hour = now.getHours();

    // Heures suspectes (configurable)
    if (hour >= this.suspiciousHourStart || hour <= this.suspiciousHourEnd) {
      return {
        type: 'SUSPICIOUS_PATTERN',
        severity: 'LOW',
        description: `Access during suspicious hours: ${hour}:00`,
        riskScore: 20,
      };
    }

    return null;
  }

  /**
   * Détermine l'action recommandée
   */
  private determineRecommendedAction(
    confidenceLevel: number,
    anomalies: TokenBindingAnomaly[]
  ): 'ALLOW' | 'CHALLENGE_MFA' | 'DENY' | 'AUDIT_ALERT' {
    const criticalAnomalies = anomalies.filter(a => a.severity === 'CRITICAL');
    const highAnomalies = anomalies.filter(a => a.severity === 'HIGH');

    if (criticalAnomalies.length > 0 || confidenceLevel < 30) {
      return 'DENY';
    }

    if (highAnomalies.length > 0 || confidenceLevel < 60) {
      return 'CHALLENGE_MFA';
    }

    if (confidenceLevel < 80 || anomalies.some(a => a.severity === 'MEDIUM')) {
      return 'AUDIT_ALERT';
    }

    return 'ALLOW';
  }

  /**
   * Met à jour le profil utilisateur
   */
  private async updateUserProfile(identityId: UUID, clientInfo: ClientInfo, anomalies: TokenBindingAnomaly[]): Promise<void> {
    try {
      // TODO: Implémenter mise à jour du profil utilisateur
      // Stocker en Redis ou DB les patterns d'utilisation
      
      const locationInfo = this.getLocationInfo(clientInfo.ipAddress);
      const deviceInfo = {
        deviceFingerprint: this.hashDeviceFingerprint(clientInfo),
        userAgentHash: this.hashUserAgent(clientInfo.userAgent),
        platform: this.extractPlatform(clientInfo.userAgent),
        browser: this.extractBrowser(clientInfo.userAgent),
      };

      // Log pour audit
      this.logger.debug(`Updating user profile for ${identityId}`, {
        location: locationInfo,
        device: deviceInfo,
        anomaliesCount: anomalies.length,
      });

    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.warn(`Failed to update user profile: ${reason}`);
    }
  }

  /**
   * Récupère le profil utilisateur
   */
  private async getUserProfile(identityId: UUID): Promise<UserProfile | null> {
    try {
      // TODO: Implémenter récupération du profil depuis Redis/DB
      // Pour l'instant, retourner null (pas de profil)
      return null;
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.warn(`Failed to get user profile: ${reason}`);
      return null;
    }
  }

  /**
   * Récupère la dernière localisation connue
   */
  private async getLastKnownLocation(identityId: UUID): Promise<{ coordinates: { lat: number; lon: number }; lastSeen: Date } | null> {
    try {
      // TODO: Implémenter récupération depuis audit logs
      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Récupère le nombre d'accès récents
   */
  private async getRecentAccessCount(identityId: UUID, timeWindowMs: number): Promise<number> {
    try {
      // TODO: Implémenter comptage depuis audit logs
      return 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Hash device fingerprint
   * ⚠️ L'IP est volontairement EXCLUE du hash : elle change derrière les
   * reverse proxies / load balancers (Cloud Run, Cloudflare, Nginx...).
   * L'IP reste analysée séparément de façon heuristique et non bloquante
   * via `analyzeIPChange` (voir `validateTokenBinding`).
   */
  private hashDeviceFingerprint(clientInfo: ClientInfo): string {
    const combined = `${clientInfo.deviceFingerprint}:${clientInfo.userAgent}`;
    return crypto.createHash('sha256').update(combined).digest('hex');
  }

  /**
   * Hash User-Agent
   */
  private hashUserAgent(userAgent: string): string {
    return crypto.createHash('sha256').update(userAgent).digest('hex');
  }

  /**
   * Hash IP
   */
  private hashIP(ipAddress: string): string {
    return crypto.createHash('sha256').update(ipAddress).digest('hex');
  }

  /**
   * Obtient le sous-réseau IP
   */
  private getIPSubnet(ipAddress: string): string {
    const parts = ipAddress.split('.');
    if (parts.length === 4) {
      return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
    }
    return ipAddress;
  }

  /**
   * Obtient les informations de localisation
   */
  private getLocationInfo(ipAddress: string): LocationInfo {
    try {
      const geo = geoip.lookup(ipAddress);
      if (geo) {
        return {
          country: geo.country,
          region: geo.region,
          city: geo.city,
          timezone: geo.timezone,
          coordinates: {
            lat: geo.ll[0],
            lon: geo.ll[1],
          },
        };
      }
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : JSON.stringify(error);
      this.logger.warn(`Geolocation lookup failed: ${reason}`);
    }

    return {
      country: 'Unknown',
      region: 'Unknown',
      city: 'Unknown',
      timezone: 'UTC',
      coordinates: { lat: 0, lon: 0 },
    };
  }

  /**
   * Calcule la distance entre deux points
   */
  private calculateDistance(
    point1: { lat: number; lon: number },
    point2: { lat: number; lon: number }
  ): number {
    const R = 6371; // Rayon de la Terre en km
    const dLat = this.deg2rad(point2.lat - point1.lat);
    const dLon = this.deg2rad(point2.lon - point1.lon);
    const a = 
      Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(this.deg2rad(point1.lat)) * Math.cos(this.deg2rad(point2.lat)) * 
      Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return R * c;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI/180);
  }

  /**
   * Vérifie si c'est le weekend
   */
  private isWeekend(): boolean {
    const day = new Date().getDay();
    return day === 0 || day === 6; // Dimanche ou Samedi
  }

  /**
   * Extrait la plateforme du User-Agent
   */
  private extractPlatform(userAgent: string): string {
    if (userAgent.includes('Windows')) return 'Windows';
    if (userAgent.includes('Mac')) return 'macOS';
    if (userAgent.includes('Linux')) return 'Linux';
    if (userAgent.includes('Android')) return 'Android';
    if (userAgent.includes('iOS')) return 'iOS';
    return 'Unknown';
  }

  /**
   * Extrait le navigateur du User-Agent
   */
  private extractBrowser(userAgent: string): string {
    if (userAgent.includes('Chrome')) return 'Chrome';
    if (userAgent.includes('Firefox')) return 'Firefox';
    if (userAgent.includes('Safari')) return 'Safari';
    if (userAgent.includes('Edge')) return 'Edge';
    return 'Unknown';
  }
}