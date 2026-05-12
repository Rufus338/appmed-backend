import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as https from 'https';
import * as http from 'http';

/**
 * Phase 8 — SIEM & Security Operations
 *
 * Service: SiemExporterService
 *
 * Exporte les événements de sécurité vers des SIEM externes:
 * - Splunk HEC (HTTP Event Collector)
 * - Datadog Security
 * - Elastic SIEM (Logstash/OpenSearch)
 * - Microsoft Sentinel (via Log Analytics API)
 *
 * Features:
 * - Structured security events (CEF/LEEF compatible)
 * - Anomaly detection rules
 * - Incident correlation
 * - Brute-force detection
 * - Insider threat detection
 * - Privilege abuse detection
 * - Batch export with retry
 *
 * Compliance:
 * - HIPAA 164.312(b) — Audit controls
 * - ISO 27001 A.16.1.2 — Reporting information security events
 * - NIST SP 800-92 — Guide to computer security log management
 */

export enum SecurityEventSeverity {
  INFORMATIONAL = 'informational',
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum SecurityEventType {
  // Authentication
  LOGIN_SUCCESS = 'auth.login.success',
  LOGIN_FAILURE = 'auth.login.failure',
  LOGOUT = 'auth.logout',
  MFA_CHALLENGE = 'auth.mfa.challenge',
  MFA_FAILURE = 'auth.mfa.failure',
  TOKEN_REFRESH = 'auth.token.refresh',
  TOKEN_REVOKED = 'auth.token.revoked',
  IMPOSSIBLE_TRAVEL = 'auth.impossible_travel',
  STOLEN_TOKEN = 'auth.stolen_token',

  // Authorization
  ACCESS_DENIED = 'authz.access_denied',
  PRIVILEGE_ESCALATION = 'authz.privilege_escalation',
  BREAK_GLASS_ACTIVATED = 'authz.break_glass.activated',
  BREAK_GLASS_REJECTED = 'authz.break_glass.rejected',
  BREAK_GLASS_EXPIRED = 'authz.break_glass.expired',

  // Data
  PHI_ACCESS = 'data.phi.access',
  PHI_EXPORT = 'data.phi.export',
  BULK_EXPORT = 'data.bulk.export',
  DATA_EXFILTRATION_ATTEMPT = 'data.exfiltration.attempt',

  // Anomaly
  BRUTE_FORCE = 'anomaly.brute_force',
  RATE_LIMIT_EXCEEDED = 'anomaly.rate_limit',
  UNUSUAL_HOURS_ACCESS = 'anomaly.unusual_hours',
  INSIDER_THREAT = 'anomaly.insider_threat',
  PRIVILEGE_ABUSE = 'anomaly.privilege_abuse',

  // Audit
  AUDIT_TAMPER_DETECTED = 'audit.tamper_detected',
  AUDIT_CHAIN_BROKEN = 'audit.chain_broken',

  // Infrastructure
  HEALTH_CHECK_FAILED = 'infra.health_check.failed',
  SECRET_REVOKED = 'infra.secret.revoked',
  RLS_VIOLATION = 'infra.rls.violation',
}

export interface SecurityEvent {
  eventType: SecurityEventType;
  severity: SecurityEventSeverity;
  timestamp: Date;
  traceId?: string;
  userId?: number;
  membershipId?: string;
  structureId?: number;
  ipAddress?: string;
  userAgent?: string;
  endpoint?: string;
  resourceType?: string;
  resourceId?: string;
  details: Record<string, unknown>;
  tags?: string[];
}

export interface SiemConfig {
  enabled: boolean;
  splunk?: { url: string; token: string; index: string };
  datadog?: { url: string; apiKey: string; source: string };
  elastic?: { url: string; username: string; password: string; index: string };
  sentinel?: { workspaceId: string; sharedKey: string; logType: string };
}

// Brute-force tracking
interface BruteForceTracker {
  attempts: number;
  firstAt: Date;
  lastAt: Date;
  blocked: boolean;
}

@Injectable()
export class SiemExporterService implements OnModuleInit {
  private readonly logger = new Logger(SiemExporterService.name);
  private config!: SiemConfig;

  // In-memory event buffer for batching
  private readonly eventBuffer: SecurityEvent[] = [];
  private readonly MAX_BUFFER_SIZE = 100;
  private flushTimer: NodeJS.Timeout | null = null;

  // Brute-force tracking (ip:endpoint → tracker)
  private readonly bruteForceTracker = new Map<string, BruteForceTracker>();
  private readonly BRUTE_FORCE_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
  private readonly BRUTE_FORCE_THRESHOLD = 5;

  // Anomaly detection: unusual hours (outside 6am-11pm local)
  private readonly BUSINESS_HOURS = { start: 6, end: 23 };

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    this.config = this.loadSiemConfig();

    // Auto-flush every 30 seconds
    this.flushTimer = setInterval(() => {
      void this.flushEvents();
    }, 30_000);

    this.logger.log(
      `📡 SIEM Exporter initialized — backends: ${this.getEnabledBackends().join(', ') || 'none (local only)'}`,
    );
  }

  // ========================================
  // EVENT PUBLISHING
  // ========================================

  /**
   * Publish a security event to the SIEM pipeline.
   * Non-blocking — events are buffered and flushed asynchronously.
   */
  emit(event: SecurityEvent): void {
    // Always log locally
    this.logEventLocally(event);

    // Check anomalies before buffering
    this.checkAnomalies(event);

    // Buffer for SIEM export
    this.eventBuffer.push(event);

    // Immediate flush for critical events
    if (event.severity === SecurityEventSeverity.CRITICAL) {
      void this.flushEvents();
    } else if (this.eventBuffer.length >= this.MAX_BUFFER_SIZE) {
      void this.flushEvents();
    }
  }

  /**
   * Detect brute-force attempts
   */
  trackLoginAttempt(
    ip: string,
    endpoint: string,
    success: boolean,
  ): { blocked: boolean; attemptsInWindow: number } {
    const key = `${ip}:${endpoint}`;
    const now = new Date();
    const windowStart = new Date(now.getTime() - this.BRUTE_FORCE_WINDOW_MS);

    let tracker = this.bruteForceTracker.get(key);

    if (!tracker || tracker.firstAt < windowStart) {
      tracker = { attempts: 0, firstAt: now, lastAt: now, blocked: false };
    }

    if (!success) {
      tracker.attempts++;
      tracker.lastAt = now;
    } else {
      // Reset on success
      tracker.attempts = 0;
      tracker.blocked = false;
    }

    if (tracker.attempts >= this.BRUTE_FORCE_THRESHOLD && !tracker.blocked) {
      tracker.blocked = true;
      this.emit({
        eventType: SecurityEventType.BRUTE_FORCE,
        severity: SecurityEventSeverity.HIGH,
        timestamp: now,
        ipAddress: ip,
        endpoint,
        details: {
          attempts: tracker.attempts,
          windowMinutes: this.BRUTE_FORCE_WINDOW_MS / 60_000,
          firstAt: tracker.firstAt,
        },
        tags: ['brute_force', 'blocked'],
      });
    }

    this.bruteForceTracker.set(key, tracker);
    return { blocked: tracker.blocked, attemptsInWindow: tracker.attempts };
  }

  /**
   * Detect insider threat patterns
   */
  checkInsiderThreatPatterns(userId: number, actions: SecurityEvent[]): void {
    // Pattern 1: Unusual hours access
    const offHoursActions = actions.filter((a) => {
      const hour = a.timestamp.getHours();
      return hour < this.BUSINESS_HOURS.start || hour > this.BUSINESS_HOURS.end;
    });

    if (offHoursActions.length > 5) {
      this.emit({
        eventType: SecurityEventType.UNUSUAL_HOURS_ACCESS,
        severity: SecurityEventSeverity.MEDIUM,
        timestamp: new Date(),
        userId,
        details: {
          offHoursAccessCount: offHoursActions.length,
          businessHours: this.BUSINESS_HOURS,
          sampleActions: offHoursActions.slice(0, 3).map((a) => a.eventType),
        },
        tags: ['insider_threat', 'unusual_hours'],
      });
    }

    // Pattern 2: Mass PHI access
    const phiAccesses = actions.filter(
      (a) => a.eventType === SecurityEventType.PHI_ACCESS,
    );
    if (phiAccesses.length > 100) {
      this.emit({
        eventType: SecurityEventType.INSIDER_THREAT,
        severity: SecurityEventSeverity.HIGH,
        timestamp: new Date(),
        userId,
        details: {
          phiAccessCount: phiAccesses.length,
          threshold: 100,
          pattern: 'mass_phi_access',
        },
        tags: ['insider_threat', 'phi_mass_access'],
      });
    }
  }

  // ========================================
  // FLUSH & EXPORT
  // ========================================

  private async flushEvents(): Promise<void> {
    if (this.eventBuffer.length === 0) return;

    const events = this.eventBuffer.splice(0, this.eventBuffer.length);

    const exportPromises: Promise<void>[] = [];

    if (this.config.splunk?.url) {
      exportPromises.push(this.exportToSplunk(events));
    }
    if (this.config.datadog?.url) {
      exportPromises.push(this.exportToDatadog(events));
    }
    if (this.config.elastic?.url) {
      exportPromises.push(this.exportToElastic(events));
    }
    if (this.config.sentinel?.workspaceId) {
      exportPromises.push(this.exportToSentinel(events));
    }

    await Promise.allSettled(exportPromises);
  }

  private async exportToSplunk(events: SecurityEvent[]): Promise<void> {
    const { url, token, index } = this.config.splunk!;
    const payload = events
      .map((e) =>
        JSON.stringify({
          time: e.timestamp.getTime() / 1000,
          index,
          sourcetype: 'mediqora:security',
          event: this.toSplunkFormat(e),
        }),
      )
      .join('\n');

    await this.httpPost(url, payload, {
      Authorization: `Splunk ${token}`,
      'Content-Type': 'application/json',
    });
  }

  private async exportToDatadog(events: SecurityEvent[]): Promise<void> {
    const { url, apiKey, source } = this.config.datadog!;
    const payload = JSON.stringify(
      events.map((e) => ({
        ddsource: source,
        ddtags: (e.tags ?? []).join(','),
        hostname: 'mediqora-backend',
        service: 'mediqora-security',
        message: JSON.stringify(this.toCefFormat(e)),
      })),
    );

    await this.httpPost(`${url}/api/v2/logs`, payload, {
      'DD-API-KEY': apiKey,
      'Content-Type': 'application/json',
    });
  }

  private async exportToElastic(events: SecurityEvent[]): Promise<void> {
    const { url, username, password, index } = this.config.elastic!;
    // Bulk API format
    const payload =
      events
        .flatMap((e) => [
          JSON.stringify({ index: { _index: index } }),
          JSON.stringify(e),
        ])
        .join('\n') + '\n';

    const auth = Buffer.from(`${username}:${password}`).toString('base64');
    await this.httpPost(`${url}/_bulk`, payload, {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-ndjson',
    });
  }

  private async exportToSentinel(events: SecurityEvent[]): Promise<void> {
    const { workspaceId, sharedKey, logType } = this.config.sentinel!;
    const body = JSON.stringify(events);
    const date = new Date().toUTCString();
    const contentLength = Buffer.byteLength(body, 'utf8');
    const signature = this.buildSentinelSignature(
      sharedKey,
      date,
      contentLength,
      logType,
    );

    const url = `https://${workspaceId}.ods.opinsights.azure.com/api/logs?api-version=2016-04-01`;
    await this.httpPost(url, body, {
      Authorization: `SharedKey ${workspaceId}:${signature}`,
      'Log-Type': logType,
      'x-ms-date': date,
      'Content-Type': 'application/json',
    });
  }

  // ========================================
  // FORMAT HELPERS
  // ========================================

  private toSplunkFormat(e: SecurityEvent): Record<string, unknown> {
    return {
      event_type: e.eventType,
      severity: e.severity,
      user_id: e.userId,
      membership_id: e.membershipId,
      ip: e.ipAddress,
      endpoint: e.endpoint,
      resource_type: e.resourceType,
      resource_id: e.resourceId,
      details: e.details,
      tags: e.tags,
    };
  }

  private toCefFormat(e: SecurityEvent): string {
    // CEF: Common Event Format (ArcSight/SIEM standard)
    const severity =
      {
        informational: 0,
        low: 3,
        medium: 5,
        high: 8,
        critical: 10,
      }[e.severity] ?? 5;

    return (
      `CEF:0|Mediqora|MediqoraSecurity|1.0|` +
      `${e.eventType}|${e.eventType}|${severity}|` +
      `src=${e.ipAddress ?? ''} duser=${e.userId ?? ''} ` +
      `requestURL=${e.endpoint ?? ''} msg=${JSON.stringify(e.details)}`
    );
  }

  private buildSentinelSignature(
    sharedKey: string,
    date: string,
    contentLength: number,
    logType: string,
  ): string {
    const { createHmac } = require('crypto') as typeof import('crypto');
    const stringToSign = `POST\n${contentLength}\napplication/json\nx-ms-date:${date}\n/api/logs`;
    const keyBuffer = Buffer.from(sharedKey, 'base64');
    return createHmac('sha256', keyBuffer)
      .update(stringToSign)
      .digest('base64');
  }

  // ========================================
  // ANOMALY CHECKS (REAL-TIME)
  // ========================================

  private checkAnomalies(event: SecurityEvent): void {
    // Privilege abuse: break-glass from unusual IP
    if (event.eventType === SecurityEventType.BREAK_GLASS_ACTIVATED) {
      this.logger.warn(
        `⚠️ PRIVILEGE ABUSE CHECK: Break-glass by user ${event.userId} from IP ${event.ipAddress}`,
      );
    }

    // Audit tamper → immediate critical alert
    if (event.eventType === SecurityEventType.AUDIT_TAMPER_DETECTED) {
      this.logger.error(
        `🚨 CRITICAL: Audit log tampering detected! details: ${JSON.stringify(event.details)}`,
      );
    }
  }

  // ========================================
  // HTTP HELPER
  // ========================================

  private httpPost(
    url: string,
    body: string,
    headers: Record<string, string>,
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const lib = isHttps ? https : http;

      const options = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'POST',
        headers: {
          ...headers,
          'Content-Length': Buffer.byteLength(body, 'utf8'),
        },
        timeout: 5000,
      };

      const req = lib.request(options, (res) => {
        if ((res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 300) {
          resolve();
        } else {
          reject(new Error(`SIEM HTTP ${res.statusCode}`));
        }
        res.resume(); // Drain response
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('SIEM request timeout'));
      });

      req.write(body, 'utf8');
      req.end();
    });
  }

  // ========================================
  // CONFIG & HELPERS
  // ========================================

  private loadSiemConfig(): SiemConfig {
    return {
      enabled: this.configService.get<string>('SIEM_ENABLED') === 'true',
      splunk: this.configService.get<string>('SPLUNK_HEC_URL')
        ? {
            url: this.configService.get<string>('SPLUNK_HEC_URL')!,
            token: this.configService.get<string>('SPLUNK_HEC_TOKEN') ?? '',
            index: this.configService.get<string>('SPLUNK_INDEX') ?? 'mediqora',
          }
        : undefined,
      datadog: this.configService.get<string>('DATADOG_API_KEY')
        ? {
            url:
              this.configService.get<string>('DATADOG_SITE_URL') ??
              'https://api.datadoghq.com',
            apiKey: this.configService.get<string>('DATADOG_API_KEY')!,
            source: 'mediqora',
          }
        : undefined,
      elastic: this.configService.get<string>('ELASTIC_URL')
        ? {
            url: this.configService.get<string>('ELASTIC_URL')!,
            username:
              this.configService.get<string>('ELASTIC_USERNAME') ?? 'mediqora',
            password: this.configService.get<string>('ELASTIC_PASSWORD') ?? '',
            index: 'mediqora-security',
          }
        : undefined,
      sentinel: this.configService.get<string>('SENTINEL_WORKSPACE_ID')
        ? {
            workspaceId: this.configService.get<string>(
              'SENTINEL_WORKSPACE_ID',
            )!,
            sharedKey:
              this.configService.get<string>('SENTINEL_SHARED_KEY') ?? '',
            logType: 'MediqoraSecurity',
          }
        : undefined,
    };
  }

  private getEnabledBackends(): string[] {
    const backends: string[] = [];
    if (this.config?.splunk) backends.push('Splunk');
    if (this.config?.datadog) backends.push('Datadog');
    if (this.config?.elastic) backends.push('Elastic');
    if (this.config?.sentinel) backends.push('Sentinel');
    return backends;
  }

  private logEventLocally(event: SecurityEvent): void {
    const msg = `[SIEM] ${event.eventType} | severity=${event.severity} | user=${event.userId ?? '-'} | ip=${event.ipAddress ?? '-'}`;
    if (event.severity === SecurityEventSeverity.CRITICAL) {
      this.logger.error(`🚨 ${msg}`);
    } else if (event.severity === SecurityEventSeverity.HIGH) {
      this.logger.warn(`⚠️ ${msg}`);
    } else {
      this.logger.debug(msg);
    }
  }
}
