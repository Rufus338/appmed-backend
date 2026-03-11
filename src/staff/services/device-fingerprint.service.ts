import { Injectable, Logger } from '@nestjs/common';
import { Request } from 'express';
import * as crypto from 'crypto';

/**
 * Device fingerprint pour binding token
 */
export interface DeviceFingerprint {
  hash: string;
  userAgent: string;
  ipAddress: string;
  createdAt: Date;
}

/**
 * 🔐 DeviceFingerprintService - Token binding par appareil
 *
 * SÉCURITÉ (Protection token theft):
 * - Lier token à device fingerprint
 * - Déterminer changement de device dangereux
 * - Forcer re-authentication si device change
 * - Prévenir token replay attacks
 *
 * FINGERPRINT COMPONENTS:
 * - User-Agent (type de navigateur/client)
 * - IP Address (réseau)
 * - Optionnel: Device ID, Browser ID (localStorage)
 *
 * USAGE:
 * 1. À l'acceptation invitation:
 *    fp = await this.generateFingerprint(req)
 *    stocker fp.hash avec token
 *
 * 2. À chaque requête authentifiée:
 *    fpActuel = await this.generateFingerprint(req)
 *    vérifier fpActuel.hash === fpStocké.hash
 *    si différent → re-auth requise
 *
 * ⚠️ LIMITATION:
 * - Mobile: IP peut changer (WiFi → 4G)
 * - VPN: IP change régulièrement
 * - Solution: Permettre 2-3 changements avant re-auth
 */
@Injectable()
export class DeviceFingerprintService {
  private readonly logger = new Logger(DeviceFingerprintService.name);

  /**
   * Générer fingerprint device depuis request
   */
  generateFingerprint(req: Request): DeviceFingerprint {
    const userAgent = req.get('user-agent') || 'unknown';
    const ipAddress = this.extractIpAddress(req);

    // Créer hash stable du device (User-Agent + IP)
    const hash = this.createHash(`${userAgent}:${ipAddress}`);

    return {
      hash,
      userAgent,
      ipAddress,
      createdAt: new Date(),
    };
  }

  /**
   * Vérifier si fingerprint match (token binding)
   *
   * @param currentFp - Fingerprint actuel (from request)
   * @param storedFp - Fingerprint stocké (from token)
   * @param tolerance - Nombre de changements IP tolérés
   * @returns {isValid, userAgentChanged, ipChanged}
   */
  verifyFingerprint(
    currentFp: DeviceFingerprint,
    storedFp: DeviceFingerprint,
    tolerance: number = 1
  ): { isValid: boolean; userAgentChanged: boolean; ipChanged: boolean } {
    const userAgentChanged = currentFp.userAgent !== storedFp.userAgent;
    const ipChanged = currentFp.ipAddress !== storedFp.ipAddress;

    // User-Agent DOIT être identique (très dangereux si change)
    if (userAgentChanged) {
      this.logger.warn(
        `⚠️ User-Agent changé: ${storedFp.userAgent} → ${currentFp.userAgent}`
      );
      return { isValid: false, userAgentChanged: true, ipChanged: false };
    }

    // IP peut changer (mobile/VPN) → tolérer quelques changements
    // Pour la démo, on accepte le changement d'IP
    // En prod: tracker nombre de changements + forcer re-auth après N fois
    if (ipChanged) {
      this.logger.debug(
        `ℹ️ IP changée: ${storedFp.ipAddress} → ${currentFp.ipAddress} (toléré)`
      );
    }

    // Hash global: doit matcher OR être toléré
    const hashValid = currentFp.hash === storedFp.hash || ipChanged;

    return {
      isValid: hashValid,
      userAgentChanged: false,
      ipChanged,
    };
  }

  /**
   * Créer hash du device (SHA-256)
   */
  private createHash(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex');
  }

  /**
   * Extraire IP address depuis Request
   *
   * Gère:
   * - Direct connection
   * - Behind proxy (X-Forwarded-For, X-Real-IP)
   * - CloudFlare CF-Connecting-IP
   */
  private extractIpAddress(req: Request): string {
    // 1. CloudFlare
    const cfIp = req.get('cf-connecting-ip');
    if (cfIp) return cfIp;

    // 2. Custom proxy headers
    const xForwardedFor = req.get('x-forwarded-for');
    if (xForwardedFor) {
      // Prendre premiere IP (client)
      const firstIp = xForwardedFor.split(',')[0]?.trim();
      if (firstIp) return firstIp;
    }

    const xRealIp = req.get('x-real-ip');
    if (xRealIp) return xRealIp;

    // 3. Direct connection
    return (
      req.ip ||
      req.socket?.remoteAddress ||
      req.connection?.remoteAddress ||
      'unknown'
    );
  }

  /**
   * Parser User-Agent pour détails
   */
  parseUserAgent(userAgent: string): {
    browser: string;
    os: string;
    device: string;
  } {
    // Très simplifié pour démo
    // En prod: utiliser library 'ua-parser-js'

    let browser = 'UNKNOWN';
    let os = 'UNKNOWN';
    let device = 'UNKNOWN';

    if (userAgent.includes('Chrome')) browser = 'CHROME';
    else if (userAgent.includes('Firefox')) browser = 'FIREFOX';
    else if (userAgent.includes('Safari')) browser = 'SAFARI';
    else if (userAgent.includes('Edge')) browser = 'EDGE';

    if (userAgent.includes('Windows')) os = 'WINDOWS';
    else if (userAgent.includes('Mac')) os = 'MAC';
    else if (userAgent.includes('Linux')) os = 'LINUX';
    else if (userAgent.includes('Android')) os = 'ANDROID';
    else if (userAgent.includes('iPhone')) os = 'IOS';

    if (
      userAgent.includes('Mobile') ||
      userAgent.includes('Android') ||
      userAgent.includes('iPhone')
    ) {
      device = 'MOBILE';
    } else {
      device = 'DESKTOP';
    }

    return { browser, os, device };
  }

  /**
   * Créer description device lisible
   */
  describeFingerprint(fp: DeviceFingerprint): string {
    const { browser, os, device } = this.parseUserAgent(fp.userAgent);
    return `${device} (${os} + ${browser}) from IP ${this.maskIp(fp.ipAddress)}`;
  }

  /**
   * Masquer IP pour logs (privacy)
   */
  private maskIp(ip: string): string {
    if (ip.includes(':')) {
      // IPv6
      return ip.split(':').slice(0, 2).join(':') + ':***';
    } else {
      // IPv4
      const parts = ip.split('.');
      parts[3] = '***';
      return parts.join('.');
    }
  }
}
