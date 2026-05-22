// src/clinical-context/services/clinical-context-metrics.service.ts
import { Injectable, Logger } from '@nestjs/common';
import * as prometheus from 'prom-client';

/**
 * METRICS & OBSERVABILITY LAYER
 * =============================
 * Provides production-grade observability for Clinical Continuity Engine.
 * Compatible with Prometheus, Grafana, and cloud monitoring.
 *
 * Metrics Collected:
 * 1. Context fetch latency
 * 2. Cache hit/miss ratio
 * 3. Stale ratio
 * 4. Offline fallback ratio
 * 5. Alert escalation metrics
 * 6. Audit trail growth
 * 7. Shadow write queue depth
 */
@Injectable()
export class ClinicalContextMetricsService {
  private readonly logger = new Logger(ClinicalContextMetricsService.name);

  // Fetch latency histogram (in milliseconds)
  private readonly contextFetchDuration = new prometheus.Histogram({
    name: 'clinical_context_fetch_duration_ms',
    help: 'Clinical context fetch duration in milliseconds',
    labelNames: ['source', 'status', 'tenant'],
    buckets: [10, 50, 100, 500, 1000, 2000, 5000],
  });

  // Cache metrics
  private readonly cacheHitCounter = new prometheus.Counter({
    name: 'clinical_context_cache_hits_total',
    help: 'Total cache hits for clinical context',
    labelNames: ['tenant', 'cache_type'],
  });

  private readonly cacheMissCounter = new prometheus.Counter({
    name: 'clinical_context_cache_misses_total',
    help: 'Total cache misses for clinical context',
    labelNames: ['tenant', 'cache_type'],
  });

  // Freshness metrics
  private readonly stalenessGauge = new prometheus.Gauge({
    name: 'clinical_context_stale_ratio',
    help: 'Ratio of stale context reads (0-1)',
    labelNames: ['tenant'],
  });

  private readonly criticalStaleCounter = new prometheus.Counter({
    name: 'clinical_context_critical_stale_total',
    help: 'Total critical stale context reads',
    labelNames: ['tenant'],
  });

  // Offline fallback metrics
  private readonly offlineFallbackCounter = new prometheus.Counter({
    name: 'clinical_context_offline_fallback_total',
    help: 'Total times clinical context fell back to offline data',
    labelNames: ['tenant', 'source'],
  });

  // Alert metrics
  private readonly criticalAlertCounter = new prometheus.Counter({
    name: 'clinical_context_critical_alerts_total',
    help: 'Total critical alerts generated',
    labelNames: ['tenant', 'alert_type'],
  });

  private readonly alertAcknowledgementDuration = new prometheus.Histogram({
    name: 'clinical_context_alert_acknowledgement_duration_seconds',
    help: 'Time to acknowledge critical alert',
    labelNames: ['tenant'],
    buckets: [5, 30, 60, 300, 900], // 5s, 30s, 1m, 5m, 15m
  });

  // Audit metrics
  private readonly auditTrailSize = new prometheus.Gauge({
    name: 'clinical_context_audit_trail_size_bytes',
    help: 'Size of audit trail database (bytes)',
    labelNames: ['tenant'],
  });

  private readonly auditLogLatency = new prometheus.Histogram({
    name: 'clinical_context_audit_log_latency_ms',
    help: 'Latency to write audit log entry (ms)',
    labelNames: ['tenant'],
    buckets: [1, 5, 10, 50, 100],
  });

  // Shadow write metrics
  private readonly shadowWriteQueueDepth = new prometheus.Gauge({
    name: 'clinical_context_shadow_write_queue_depth',
    help: 'Number of staged shadow write operations',
    labelNames: ['tenant', 'status'],
  });

  private readonly shadowWriteRetries = new prometheus.Counter({
    name: 'clinical_context_shadow_write_retries_total',
    help: 'Total shadow write retries',
    labelNames: ['tenant'],
  });

  // Diff detection metrics
  private readonly contextDeltasDetected = new prometheus.Counter({
    name: 'clinical_context_deltas_detected_total',
    help: 'Total context deltas detected by diff engine',
    labelNames: ['tenant', 'delta_type', 'severity'],
  });

  // Error metrics
  private readonly operationErrors = new prometheus.Counter({
    name: 'clinical_context_errors_total',
    help: 'Total errors in clinical context operations',
    labelNames: ['tenant', 'operation', 'error_type'],
  });

  constructor() {
    this.logger.log('[METRICS] Clinical context metrics initialized');
  }

  /**
   * Record context fetch operation
   */
  recordContextFetch(
    tenantId: string,
    source: 'live' | 'cache' | 'offline',
    status: 'success' | 'error',
    durationMs: number,
  ): void {
    try {
      this.contextFetchDuration
        .labels(source, status, tenantId)
        .observe(durationMs);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[METRICS] Failed to record fetch: ${errorMessage}`);
    }
  }

  /**
   * Record cache hit
   */
  recordCacheHit(
    tenantId: string,
    cacheType: 'memory' | 'redis' | 'local',
  ): void {
    try {
      this.cacheHitCounter.labels(tenantId, cacheType).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record cache hit: ${errorMessage}`,
      );
    }
  }

  /**
   * Record cache miss
   */
  recordCacheMiss(
    tenantId: string,
    cacheType: 'memory' | 'redis' | 'local',
  ): void {
    try {
      this.cacheMissCounter.labels(tenantId, cacheType).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record cache miss: ${errorMessage}`,
      );
    }
  }

  /**
   * Update stale ratio gauge
   */
  updateStaleRatio(tenantId: string, ratio: number): void {
    try {
      this.stalenessGauge.labels(tenantId).set(ratio);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to update stale ratio: ${errorMessage}`,
      );
    }
  }

  /**
   * Record critical stale access
   */
  recordCriticalStale(tenantId: string): void {
    try {
      this.criticalStaleCounter.labels(tenantId).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record critical stale: ${errorMessage}`,
      );
    }
  }

  /**
   * Record offline fallback
   */
  recordOfflineFallback(
    tenantId: string,
    source: 'mobile' | 'web' | 'system',
  ): void {
    try {
      this.offlineFallbackCounter.labels(tenantId, source).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record offline fallback: ${errorMessage}`,
      );
    }
  }

  /**
   * Record critical alert
   */
  recordCriticalAlert(
    tenantId: string,
    alertType: 'allergy' | 'vital_sign' | 'drug_interaction' | 'post_surgical',
  ): void {
    try {
      this.criticalAlertCounter.labels(tenantId, alertType).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record critical alert: ${errorMessage}`,
      );
    }
  }

  /**
   * Record alert acknowledgement time
   */
  recordAlertAcknowledgement(
    tenantId: string,
    acknowledgedAfterSeconds: number,
  ): void {
    try {
      this.alertAcknowledgementDuration
        .labels(tenantId)
        .observe(acknowledgedAfterSeconds);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record alert acknowledgement: ${errorMessage}`,
      );
    }
  }

  /**
   * Update audit trail size
   */
  updateAuditTrailSize(tenantId: string, sizeBytes: number): void {
    try {
      this.auditTrailSize.labels(tenantId).set(sizeBytes);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to update audit trail size: ${errorMessage}`,
      );
    }
  }

  /**
   * Record audit log write latency
   */
  recordAuditLogLatency(tenantId: string, latencyMs: number): void {
    try {
      this.auditLogLatency.labels(tenantId).observe(latencyMs);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record audit log latency: ${errorMessage}`,
      );
    }
  }

  /**
   * Update shadow write queue depth
   */
  updateShadowWriteQueueDepth(
    tenantId: string,
    status: 'pending' | 'committed' | 'failed',
    depth: number,
  ): void {
    try {
      this.shadowWriteQueueDepth.labels(tenantId, status).set(depth);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to update shadow write queue depth: ${errorMessage}`,
      );
    }
  }

  /**
   * Record shadow write retry
   */
  recordShadowWriteRetry(tenantId: string): void {
    try {
      this.shadowWriteRetries.labels(tenantId).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[METRICS] Failed to record shadow write retry: ${errorMessage}`,
      );
    }
  }

  /**
   * Record delta detection
   */
  recordDeltaDetected(
    tenantId: string,
    deltaType: string,
    severity: 'info' | 'warning' | 'critical',
  ): void {
    try {
      this.contextDeltasDetected.labels(tenantId, deltaType, severity).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[METRICS] Failed to record delta: ${errorMessage}`);
    }
  }

  /**
   * Record operation error
   */
  recordError(tenantId: string, operation: string, errorType: string): void {
    try {
      this.operationErrors.labels(tenantId, operation, errorType).inc();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[METRICS] Failed to record error: ${errorMessage}`);
    }
  }

  /**
   * Get all metrics in Prometheus format
   */
  async getMetrics(): Promise<string> {
    try {
      return await prometheus.register.metrics();
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[METRICS] Failed to get metrics: ${errorMessage}`);
      return '';
    }
  }

  /**
   * Reset all metrics (for testing)
   */
  resetMetrics(): void {
    try {
      prometheus.register.resetMetrics();
      this.logger.debug('[METRICS] All metrics reset');
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[METRICS] Failed to reset metrics: ${errorMessage}`);
    }
  }
}
