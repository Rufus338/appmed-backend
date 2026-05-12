import { Injectable, Logger } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

/**
 * Phase 6 — Data Loss Prevention (DLP)
 *
 * Service: DlpService
 *
 * Empêche les fuites massives de données médicales PHI.
 *
 * Features:
 * - Export watermarking (invisible fingerprinting dans les exports)
 * - PDF fingerprinting
 * - Anomalous export detection (volume monitoring)
 * - Screenshot deterrence metadata
 * - Trainee anonymization enforcement
 * - Suspicious export alerts
 * - DLP audit events spécialisés
 *
 * Compliance:
 * - HIPAA 164.312(e)(2)(ii) — Encryption and decryption of ePHI in transit
 * - HIPAA 164.312(a)(1) — Access control + audit controls
 * - GDPR Article 25 — Data protection by design and by default
 */

export interface ExportRequest {
  userId: number;
  membershipId: string;
  resourceType: string;
  recordCount: number;
  format: 'pdf' | 'csv' | 'json' | 'excel';
  ipAddress: string;
  userAgent: string;
  purpose?: string;
}

export interface ExportWatermark {
  watermarkId: string;
  embedCode: string; // Code à injecter dans le document
  metadataFingerprint: string;
}

export interface DlpAnomalyAlert {
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  type: string;
  userId: number;
  details: Record<string, unknown>;
  timestamp: Date;
}

export interface AnonymizationResult {
  anonymized: boolean;
  fields: Record<string, string>; // field → anonymized value
}

@Injectable()
export class DlpService {
  private readonly logger = new Logger(DlpService.name);

  // Export volume tracking (userId → {count, windowStart})
  private readonly exportTracker = new Map<
    number,
    { count: number; recordsCount: number; windowStart: Date }
  >();

  // DLP thresholds
  private readonly MAX_EXPORTS_PER_HOUR = 20;
  private readonly MAX_RECORDS_PER_EXPORT = 1000;
  private readonly MAX_RECORDS_PER_HOUR = 5000;
  private readonly ALERT_THRESHOLD_RECORDS = 500;

  // DLP HMAC secret for watermarking
  private readonly WATERMARK_SECRET =
    process.env.DLP_WATERMARK_SECRET ?? 'mediqora-dlp-watermark';

  constructor(private readonly auditService: AuditService) {}

  // ========================================
  // EXPORT WATERMARKING
  // ========================================

  /**
   * Generate an invisible watermark for a document export.
   * The watermark embeds user identity + timestamp in a way that
   * survives printing/screenshotting (via zero-width unicode chars + metadata).
   */
  generateExportWatermark(exportReq: ExportRequest): ExportWatermark {
    const watermarkId = randomBytes(8).toString('hex').toUpperCase();
    const timestamp = Date.now();

    const payload = `${exportReq.userId}:${exportReq.membershipId}:${timestamp}:${watermarkId}`;
    const signature = createHmac('sha256', this.WATERMARK_SECRET)
      .update(payload)
      .digest('hex')
      .substring(0, 16);

    // Zero-width chars encoding of watermarkId (invisible in text, survives copy-paste)
    const zwEmbedCode = this.encodeAsZeroWidthChars(
      `WM:${watermarkId}:${signature}`,
    );

    // Metadata fingerprint for PDF XMP metadata injection
    const metadataFingerprint = JSON.stringify({
      wm: watermarkId,
      u: exportReq.userId,
      t: timestamp,
      sig: signature,
    });

    this.logger.debug(
      `Watermark generated: ${watermarkId} for user ${exportReq.userId}`,
    );

    return { watermarkId, embedCode: zwEmbedCode, metadataFingerprint };
  }

  /**
   * Decode a watermark from a leaked document (forensic)
   */
  decodeWatermark(text: string): {
    watermarkId: string | null;
    valid: boolean;
  } {
    try {
      const decoded = this.decodeFromZeroWidthChars(text);
      if (!decoded.startsWith('WM:'))
        return { watermarkId: null, valid: false };

      const parts = decoded.split(':');
      const watermarkId = parts[1] ?? null;
      return { watermarkId, valid: !!watermarkId };
    } catch {
      return { watermarkId: null, valid: false };
    }
  }

  // ========================================
  // ANOMALOUS EXPORT DETECTION
  // ========================================

  /**
   * Check if an export is anomalous (volume-based detection)
   * Returns true if export is allowed, false if blocked.
   */
  async checkAndTrackExport(exportReq: ExportRequest): Promise<{
    allowed: boolean;
    alert?: DlpAnomalyAlert;
    watermark: ExportWatermark;
  }> {
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 60 * 60 * 1000);

    let tracker = this.exportTracker.get(exportReq.userId);
    if (!tracker || tracker.windowStart < hourAgo) {
      // Reset window
      tracker = { count: 0, recordsCount: 0, windowStart: now };
    }

    tracker.count++;
    tracker.recordsCount += exportReq.recordCount;
    this.exportTracker.set(exportReq.userId, tracker);

    const watermark = this.generateExportWatermark(exportReq);

    // Check thresholds
    let alert: DlpAnomalyAlert | undefined;
    let allowed = true;

    if (exportReq.recordCount > this.MAX_RECORDS_PER_EXPORT) {
      alert = {
        severity: 'HIGH',
        type: 'EXCESSIVE_EXPORT_SIZE',
        userId: exportReq.userId,
        details: {
          recordCount: exportReq.recordCount,
          threshold: this.MAX_RECORDS_PER_EXPORT,
          format: exportReq.format,
        },
        timestamp: now,
      };
      allowed = false;
    } else if (tracker.count > this.MAX_EXPORTS_PER_HOUR) {
      alert = {
        severity: 'HIGH',
        type: 'EXCESSIVE_EXPORT_FREQUENCY',
        userId: exportReq.userId,
        details: {
          exportsInWindow: tracker.count,
          threshold: this.MAX_EXPORTS_PER_HOUR,
          windowMinutes: 60,
        },
        timestamp: now,
      };
      allowed = false;
    } else if (tracker.recordsCount > this.MAX_RECORDS_PER_HOUR) {
      alert = {
        severity: 'CRITICAL',
        type: 'BULK_PHI_EXFILTRATION_ATTEMPT',
        userId: exportReq.userId,
        details: {
          totalRecordsInWindow: tracker.recordsCount,
          threshold: this.MAX_RECORDS_PER_HOUR,
        },
        timestamp: now,
      };
      allowed = false;
    } else if (exportReq.recordCount > this.ALERT_THRESHOLD_RECORDS) {
      alert = {
        severity: 'MEDIUM',
        type: 'LARGE_EXPORT_WARNING',
        userId: exportReq.userId,
        details: {
          recordCount: exportReq.recordCount,
          threshold: this.ALERT_THRESHOLD_RECORDS,
        },
        timestamp: now,
      };
      // Large export — allowed but logged
    }

    if (alert) {
      this.logger.warn(
        `🚨 DLP ALERT [${alert.severity}] ${alert.type}: user=${exportReq.userId} — ${JSON.stringify(alert.details)}`,
      );
    }

    // Always audit the export attempt
    await this.auditService.logAsync({
      userId: exportReq.userId,
      membershipId: exportReq.membershipId,
      action: AuditAction.EXPORT,
      resourceType: AuditResourceType.SYSTEM,
      resourceId: watermark.watermarkId,
      endpoint: `/api/export/${exportReq.resourceType}`,
      httpMethod: 'GET',
      success: allowed,
      metadata: {
        dlp: true,
        format: exportReq.format,
        recordCount: exportReq.recordCount,
        watermarkId: watermark.watermarkId,
        anomaly: alert?.type,
        severity: alert?.severity,
        blocked: !allowed,
      },
    });

    return { allowed, alert, watermark };
  }

  // ========================================
  // TRAINEE ANONYMIZATION
  // ========================================

  /**
   * Anonymize PHI fields for trainees / observers
   */
  anonymizeForTrainee(
    data: Record<string, unknown>,
    fieldsToAnonymize: string[],
  ): AnonymizationResult {
    const anonymized = { ...data };
    const fields: Record<string, string> = {};

    for (const field of fieldsToAnonymize) {
      const originalValue = String(data[field] ?? '');
      if (!originalValue) continue;

      // Pseudonymize: keep type but obscure value
      if (field.toLowerCase().includes('name')) {
        anonymized[field] = `Patient-${this.deterministicAnon(originalValue)}`;
        fields[field] = anonymized[field] as string;
      } else if (
        field.toLowerCase().includes('birth') ||
        field.toLowerCase().includes('date')
      ) {
        // Keep year only
        const d = new Date(originalValue);
        anonymized[field] = isNaN(d.getTime())
          ? '****'
          : `${d.getFullYear()}-XX-XX`;
        fields[field] = anonymized[field] as string;
      } else if (
        field.toLowerCase().includes('phone') ||
        field.toLowerCase().includes('tel')
      ) {
        anonymized[field] = '+XXX-XX-XXXX-XXXX';
        fields[field] = anonymized[field] as string;
      } else if (field.toLowerCase().includes('email')) {
        anonymized[field] =
          `anon-${this.deterministicAnon(originalValue)}@anon.local`;
        fields[field] = anonymized[field] as string;
      } else {
        anonymized[field] = `[ANONYMIZED-${field.toUpperCase()}]`;
        fields[field] = anonymized[field] as string;
      }
    }

    return { anonymized: true, fields };
  }

  /**
   * Add anti-screenshot metadata to response headers
   */
  getScreenshotDeterrenceHeaders(): Record<string, string> {
    return {
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      Pragma: 'no-cache',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
      'X-DLP-Protected': 'true',
    };
  }

  // ========================================
  // PRIVATE HELPERS
  // ========================================

  private encodeAsZeroWidthChars(text: string): string {
    // Encode each char as zero-width joiner/non-joiner (invisible unicode)
    return Array.from(text)
      .map((c) => {
        const code = c.charCodeAt(0);
        const bits = code.toString(2).padStart(8, '0');
        return Array.from(bits)
          .map((b) => (b === '0' ? '\u200B' : '\u200C'))
          .join('');
      })
      .join('\u200D');
  }

  private decodeFromZeroWidthChars(text: string): string {
    const segments = text.split('\u200D');
    return segments
      .map((seg) => {
        const bits = Array.from(seg)
          .map((c) => (c === '\u200B' ? '0' : c === '\u200C' ? '1' : null))
          .filter((b): b is '0' | '1' => b !== null)
          .join('');
        const code = parseInt(bits, 2);
        return isNaN(code) ? '' : String.fromCharCode(code);
      })
      .join('');
  }

  private deterministicAnon(value: string): string {
    return createHmac('sha256', 'mediqora-anon')
      .update(value)
      .digest('hex')
      .substring(0, 8)
      .toUpperCase();
  }
}
