// ✅ FAIBLE #14: Service de détection d'intrusion amélioré
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
// Note: Pour activer @Cron, importer ScheduleModule dans le module parent

interface IntrusionEvent {
  type: 'BRUTE_FORCE' | 'UNAUTHORIZED_ACCESS' | 'RATE_LIMIT_EXCEEDED' | 'SUSPICIOUS_PATTERN' | 'CSRF_ATTEMPT';
  ip: string;
  userId?: number;
  endpoint: string;
  timestamp: Date;
  details?: any;
}

interface SuspiciousIp {
  ip: string;
  attempts: number;
  firstSeen: Date;
  lastSeen: Date;
  banned: boolean;
  banUntil?: Date;
}

@Injectable()
export class IntrusionDetectionEnhancedService {
  private readonly logger = new Logger(IntrusionDetectionEnhancedService.name);
  private readonly suspiciousIps = new Map<string, SuspiciousIp>();
  private readonly intrusionEvents: IntrusionEvent[] = [];
  private readonly MAX_EVENTS = 1000; // Limiter la taille du cache

  // Seuils de détection
  private readonly BRUTE_FORCE_THRESHOLD = 5; // 5 tentatives échouées
  private readonly RATE_LIMIT_THRESHOLD = 100; // 100 requêtes/minute
  private readonly BAN_DURATION_MS = 3600000; // 1 heure

  constructor(private readonly configService: ConfigService) {}

  /**
   * Enregistrer un événement d'intrusion
   */
  recordEvent(event: IntrusionEvent): void {
    this.intrusionEvents.push(event);
    
    // Limiter la taille du cache
    if (this.intrusionEvents.length > this.MAX_EVENTS) {
      this.intrusionEvents.shift();
    }

    // Analyser l'événement
    this.analyzeEvent(event);
  }

  /**
   * Analyser un événement pour détecter des patterns suspects
   */
  private analyzeEvent(event: IntrusionEvent): void {
    const ip = event.ip;

    // Mettre à jour le tracking de l'IP
    let suspiciousIp = this.suspiciousIps.get(ip);
    if (!suspiciousIp) {
      suspiciousIp = {
        ip,
        attempts: 0,
        firstSeen: new Date(),
        lastSeen: new Date(),
        banned: false,
      };
      this.suspiciousIps.set(ip, suspiciousIp);
    }

    suspiciousIp.lastSeen = new Date();
    suspiciousIp.attempts++;

    // Vérifier si l'IP est déjà bannie
    if (suspiciousIp.banned && suspiciousIp.banUntil && new Date() < suspiciousIp.banUntil) {
      this.logger.warn(`Banned IP attempted access: ${ip}`);
      return;
    }

    // Détecter les patterns suspects
    if (event.type === 'BRUTE_FORCE' && suspiciousIp.attempts >= this.BRUTE_FORCE_THRESHOLD) {
      this.banIp(ip, 'Brute force attack detected');
    } else if (event.type === 'RATE_LIMIT_EXCEEDED' && suspiciousIp.attempts >= this.RATE_LIMIT_THRESHOLD) {
      this.banIp(ip, 'Rate limit exceeded repeatedly');
    } else if (event.type === 'CSRF_ATTEMPT') {
      this.logger.warn(`CSRF attempt detected from IP: ${ip}`);
      if (suspiciousIp.attempts >= 3) {
        this.banIp(ip, 'Multiple CSRF attempts');
      }
    }

    // Alerter sur les événements critiques
    if (event.type === 'UNAUTHORIZED_ACCESS' || event.type === 'BRUTE_FORCE') {
      this.alert(event);
    }
  }

  /**
   * Bannir une IP
   */
  private banIp(ip: string, reason: string): void {
    const suspiciousIp = this.suspiciousIps.get(ip);
    if (!suspiciousIp) return;

    suspiciousIp.banned = true;
    suspiciousIp.banUntil = new Date(Date.now() + this.BAN_DURATION_MS);

    this.logger.error(`🚨 IP BANNED: ${ip} - Reason: ${reason}`);
    this.logger.error(`Ban until: ${suspiciousIp.banUntil.toISOString()}`);

    // En production, envoyer une alerte (email, Slack, etc.)
    this.sendAlert({
      type: 'IP_BANNED',
      ip,
      reason,
      banUntil: suspiciousIp.banUntil,
    });
  }

  /**
   * Vérifier si une IP est bannie
   */
  isIpBanned(ip: string): boolean {
    const suspiciousIp = this.suspiciousIps.get(ip);
    if (!suspiciousIp || !suspiciousIp.banned) {
      return false;
    }

    // Vérifier si le ban a expiré
    if (suspiciousIp.banUntil && new Date() >= suspiciousIp.banUntil) {
      suspiciousIp.banned = false;
      suspiciousIp.banUntil = undefined;
      this.logger.log(`IP ban expired: ${ip}`);
      return false;
    }

    return true;
  }

  /**
   * Alerter sur un événement critique
   */
  private alert(event: IntrusionEvent): void {
    this.logger.warn(`🚨 INTRUSION ALERT: ${event.type} from IP: ${event.ip} on ${event.endpoint}`);
    
    // En production, envoyer une alerte (email, Slack, PagerDuty, etc.)
    this.sendAlert({
      type: 'INTRUSION_DETECTED',
      event,
    });
  }

  /**
   * Envoyer une alerte (à implémenter selon l'infrastructure)
   */
  private sendAlert(alert: any): void {
    // TODO: Implémenter l'envoi d'alertes
    // - Email aux admins
    // - Slack webhook
    // - PagerDuty
    // - Logs centralisés (ELK, Splunk, etc.)
    this.logger.error('ALERT:', JSON.stringify(alert));
  }

  /**
   * Obtenir les statistiques de détection
   */
  getStats(): {
    totalEvents: number;
    bannedIps: number;
    suspiciousIps: number;
    recentEvents: IntrusionEvent[];
  } {
    const bannedIps = Array.from(this.suspiciousIps.values()).filter(ip => ip.banned).length;
    const suspiciousIps = this.suspiciousIps.size;

    return {
      totalEvents: this.intrusionEvents.length,
      bannedIps,
      suspiciousIps,
      recentEvents: this.intrusionEvents.slice(-10), // 10 derniers événements
    };
  }

  /**
   * Nettoyer les IPs expirées (appelé périodiquement)
   * Note: Nécessite ScheduleModule pour activer le @Cron
   */
  cleanupExpiredBans(): void {
    const now = new Date();
    let cleaned = 0;

    for (const [ip, suspiciousIp] of this.suspiciousIps.entries()) {
      if (suspiciousIp.banned && suspiciousIp.banUntil && now >= suspiciousIp.banUntil) {
        suspiciousIp.banned = false;
        suspiciousIp.banUntil = undefined;
        cleaned++;
      }
    }

    if (cleaned > 0) {
      this.logger.log(`Cleaned ${cleaned} expired IP bans`);
    }
  }
}

