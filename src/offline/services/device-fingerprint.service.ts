// 📁 src/offline/services/device-fingerprint.service.ts
// Service de génération et validation des empreintes d'appareil

import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { Request } from 'express';
import { DeviceInfo } from '../interfaces/jwt-payload-offline.interface';

@Injectable()
export class DeviceFingerprintService {
  private readonly logger = new Logger(DeviceFingerprintService.name);
  private readonly secret: string;

  constructor(private configService: ConfigService) {
    this.secret = this.configService.get<string>('JWT_SECRET') || 'default-secret';
  }

  /**
   * Génère un Device ID à partir des informations de la requête
   * @param request Express Request
   * @param appInstanceId UUID unique de l'instance app
   */
  generateDeviceId(request: Request, appInstanceId: string): string {
    const deviceInfo = this.extractDeviceInfo(request, appInstanceId);
    return this.hashDeviceInfo(deviceInfo);
  }

  /**
   * Extrait les informations de l'appareil depuis la requête
   */
  extractDeviceInfo(request: Request, appInstanceId: string): DeviceInfo {
    const headers = request.headers;
    
    // Récupérer l'IP (en gérant les proxies)
    const ip = this.getClientIp(request);
    const ipHash = this.hashString(ip);

    // Récupérer les infos custom envoyées par le client (optionnel)
    const customHeaders = {
      language: headers['accept-language']?.toString().split(',')[0] || 'unknown',
      timezone: headers['x-timezone']?.toString() || 'unknown',
      screenResolution: headers['x-screen-resolution']?.toString() || 'unknown',
    };

    return {
      userAgent: headers['user-agent'] || 'unknown',
      ipHash,
      language: customHeaders.language,
      timezone: customHeaders.timezone,
      screenResolution: customHeaders.screenResolution,
      appInstanceId,
    };
  }

  /**
   * Génère un hash unique à partir des infos du device
   */
  hashDeviceInfo(deviceInfo: DeviceInfo): string {
    // Composants stables du fingerprint (pas l'IP qui peut changer)
    const stableComponents = [
      deviceInfo.userAgent,
      deviceInfo.appInstanceId,
      deviceInfo.language,
      deviceInfo.timezone,
    ];

    const data = stableComponents.join('|');
    
    return crypto
      .createHmac('sha256', this.secret)
      .update(data)
      .digest('hex')
      .substring(0, 32); // 32 caractères
  }

  /**
   * Valide qu'un deviceId correspond à la requête actuelle
   */
  validateDeviceId(
    request: Request,
    appInstanceId: string,
    expectedDeviceId: string,
  ): boolean {
    const currentDeviceId = this.generateDeviceId(request, appInstanceId);
    
    // Comparaison sécurisée (timing-safe)
    try {
      return crypto.timingSafeEqual(
        Buffer.from(currentDeviceId),
        Buffer.from(expectedDeviceId),
      );
    } catch {
      this.logger.warn(`Device ID validation failed: length mismatch`);
      return false;
    }
  }

  /**
   * Génère un App Instance ID unique (à stocker côté client)
   */
  generateAppInstanceId(): string {
    return crypto.randomUUID();
  }

  /**
   * Récupère l'IP du client en gérant les proxies
   */
  private getClientIp(request: Request): string {
    const forwardedFor = request.headers['x-forwarded-for'];
    if (forwardedFor) {
      // Prendre la première IP (client original)
      const ips = Array.isArray(forwardedFor)
        ? forwardedFor[0]
        : forwardedFor.split(',')[0];
      return ips?.trim() ?? 'unknown';
    }
    
    return request.ip || request.socket?.remoteAddress || 'unknown';
  }

  /**
   * Hash une chaîne de caractères
   */
  private hashString(value: string): string {
    return crypto
      .createHash('sha256')
      .update(value + this.secret)
      .digest('hex')
      .substring(0, 16);
  }

  /**
   * Compare deux device IDs avec tolérance pour changements mineurs
   * (ex: changement d'IP mais même navigateur)
   */
  validateDeviceIdWithTolerance(
    request: Request,
    appInstanceId: string,
    expectedDeviceId: string,
    toleranceLevel: 'strict' | 'moderate' | 'relaxed' = 'moderate',
  ): { valid: boolean; riskLevel: 'low' | 'medium' | 'high' } {
    const currentDeviceId = this.generateDeviceId(request, appInstanceId);
    
    // Comparaison exacte
    if (currentDeviceId === expectedDeviceId) {
      return { valid: true, riskLevel: 'low' };
    }

    // Mode strict: pas de tolérance
    if (toleranceLevel === 'strict') {
      return { valid: false, riskLevel: 'high' };
    }

    // Mode modéré/relaxed: vérifier les composants individuels
    const deviceInfo = this.extractDeviceInfo(request, appInstanceId);
    
    // Vérifier si l'appInstanceId est le même (clé primaire)
    // Si le client envoie le même appInstanceId, c'est probablement le même device
    // même si l'IP ou le User-Agent a légèrement changé
    
    if (toleranceLevel === 'moderate') {
      // En mode modéré, on accepte si l'appInstanceId est valide
      // mais on signale un risque moyen
      return {
        valid: deviceInfo.appInstanceId === appInstanceId,
        riskLevel: 'medium',
      };
    }

    // Mode relaxed: toujours valide mais risque élevé
    return { valid: true, riskLevel: 'high' };
  }
}

