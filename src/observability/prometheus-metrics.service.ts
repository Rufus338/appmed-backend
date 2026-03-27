import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  collectDefaultMetrics,
  register,
  Counter,
  Histogram,
  Gauge,
  Summary,
} from 'prom-client';

export interface MetricLabels {
  [key: string]: string | number;
}

export interface CustomMetricOptions {
  name: string;
  help: string;
  labelNames?: string[];
  buckets?: number[];
  percentiles?: number[];
}

@Injectable()
export class PrometheusMetricsService {
  private readonly logger = new Logger(PrometheusMetricsService.name);

  // HTTP Request metrics
  private readonly httpRequestsTotal: Counter<string>;
  private readonly httpRequestDuration: Histogram<string>;

  // Database metrics
  private readonly dbConnectionsActive: Gauge<string>;
  private readonly dbQueryDuration: Histogram<string>;
  private readonly dbQueriesTotal: Counter<string>;

  // Business metrics
  private readonly patientsTotal: Gauge<string>;
  private readonly consultationsTotal: Counter<string>;
  private readonly examensTotal: Counter<string>;
  private readonly transfersTotal: Counter<string>;

  // Security metrics
  private readonly authAttemptsTotal: Counter<string>;
  private readonly rateLimitHits: Counter<string>;
  private readonly encryptionOperations: Counter<string>;

  // Cache metrics
  private readonly cacheHits: Counter<string>;
  private readonly cacheMisses: Counter<string>;
  private readonly cacheOperationDuration: Histogram<string>;

  // System metrics
  private readonly memoryUsage: Gauge<string>;
  private readonly errorRate: Counter<string>;
  private readonly activeUsers: Gauge<string>;

  // Developer Platform metrics
  private readonly developerApiRequestsTotal: Counter<string>;
  private readonly developerApiRequestDuration: Histogram<string>;
  private readonly developerWebhookDeliveriesTotal: Counter<string>;
  private readonly developerWebhookDeliveryDuration: Histogram<string>;
  private readonly developerOauthTokensIssuedTotal: Counter<string>;

  constructor(private readonly configService: ConfigService) {
    // Collect default Node.js metrics
    collectDefaultMetrics({ prefix: 'appmed_' });

    // Initialize HTTP metrics
    this.httpRequestsTotal = new Counter({
      name: 'appmed_http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code', 'user_role'],
    });

    this.httpRequestDuration = new Histogram({
      name: 'appmed_http_request_duration_seconds',
      help: 'HTTP request duration in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
    });

    // Database metrics
    this.dbConnectionsActive = new Gauge({
      name: 'mediqora_db_connections_active',
      help: 'Number of active database connections',
    });

    this.dbQueryDuration = new Histogram({
      name: 'mediqora_db_query_duration_seconds',
      help: 'Database query duration in seconds',
      labelNames: ['operation', 'entity'],
      buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 3, 5],
    });

    this.dbQueriesTotal = new Counter({
      name: 'mediqora_db_queries_total',
      help: 'Total number of database queries',
      labelNames: ['operation', 'entity', 'success'],
    });

    // Business metrics
    this.patientsTotal = new Gauge({
      name: 'appmed_patients_total',
      help: 'Total number of patients in system',
      labelNames: ['structure_id', 'is_archived'],
    });

    this.consultationsTotal = new Counter({
      name: 'appmed_consultations_total',
      help: 'Total number of consultations created',
      labelNames: ['department', 'structure_id', 'is_validated'],
    });

    this.examensTotal = new Counter({
      name: 'appmed_examens_total',
      help: 'Total number of examens created',
      labelNames: ['type', 'structure_id', 'is_validated'],
    });

    this.transfersTotal = new Counter({
      name: 'appmed_transfers_total',
      help: 'Total number of patient transfers',
      labelNames: ['from_structure', 'to_structure', 'success'],
    });

    // Security metrics
    this.authAttemptsTotal = new Counter({
      name: 'appmed_auth_attempts_total',
      help: 'Total authentication attempts',
      labelNames: ['type', 'success', 'user_type'],
    });

    this.rateLimitHits = new Counter({
      name: 'appmed_rate_limit_hits_total',
      help: 'Total rate limit hits',
      labelNames: ['endpoint', 'user_role', 'ip_address'],
    });

    this.encryptionOperations = new Counter({
      name: 'appmed_encryption_operations_total',
      help: 'Total encryption/decryption operations',
      labelNames: ['operation', 'data_type'],
    });

    // Cache metrics
    this.cacheHits = new Counter({
      name: 'appmed_cache_hits_total',
      help: 'Total cache hits',
      labelNames: ['cache_type', 'key_pattern'],
    });

    this.cacheMisses = new Counter({
      name: 'appmed_cache_misses_total',
      help: 'Total cache misses',
      labelNames: ['cache_type', 'key_pattern'],
    });

    this.cacheOperationDuration = new Histogram({
      name: 'appmed_cache_operation_duration_seconds',
      help: 'Cache operation duration in seconds',
      labelNames: ['operation', 'cache_type'],
      buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.3, 0.5],
    });

    // System metrics
    this.memoryUsage = new Gauge({
      name: 'appmed_memory_usage_bytes',
      help: 'Memory usage in bytes',
      labelNames: ['type'],
    });

    this.errorRate = new Counter({
      name: 'appmed_errors_total',
      help: 'Total number of errors',
      labelNames: ['error_type', 'endpoint', 'severity'],
    });

    this.activeUsers = new Gauge({
      name: 'appmed_active_users',
      help: 'Number of active users',
      labelNames: ['user_type', 'structure_id'],
    });

    // Developer Platform metrics
    this.developerApiRequestsTotal = new Counter({
      name: 'appmed_developer_api_requests_total',
      help: 'Total number of MediQora Developer API requests',
      labelNames: [
        'endpoint',
        'method',
        'status_code',
        'environment',
        'auth_system',
        'actor_type',
      ],
    });

    this.developerApiRequestDuration = new Histogram({
      name: 'appmed_developer_api_request_duration_seconds',
      help: 'Duration of MediQora Developer API requests in seconds',
      labelNames: [
        'endpoint',
        'method',
        'status_code',
        'environment',
        'auth_system',
      ],
      buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 3, 5, 10],
    });

    this.developerWebhookDeliveriesTotal = new Counter({
      name: 'appmed_developer_webhook_deliveries_total',
      help: 'Total number of webhook deliveries for Developer Platform',
      labelNames: ['event_name', 'status', 'attempt', 'auth_system'],
    });

    this.developerWebhookDeliveryDuration = new Histogram({
      name: 'appmed_developer_webhook_delivery_duration_seconds',
      help: 'Webhook delivery duration in seconds',
      labelNames: ['event_name', 'status'],
      buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 3, 5, 10],
    });

    this.developerOauthTokensIssuedTotal = new Counter({
      name: 'appmed_developer_oauth_tokens_issued_total',
      help: 'Total number of OAuth tokens/codes issued by Developer Platform',
      labelNames: ['grant_type', 'environment', 'auth_system'],
    });

    this.logger.log('Metrics service initialized');
  }

  /**
   * Record HTTP request metrics
   */
  recordHttpRequest(
    method: string,
    route: string,
    statusCode: number,
    duration: number,
    userRole?: string,
  ): void {
    const labels = {
      method,
      route,
      status_code: statusCode.toString(),
      user_role: userRole || 'anonymous',
    };

    this.httpRequestsTotal.inc(labels);
    this.httpRequestDuration.observe(
      { method, route, status_code: statusCode.toString() },
      duration / 1000, // Convert to seconds
    );
  }

  /**
   * Record database query metrics
   */
  recordDatabaseQuery(
    operation: string,
    entity: string,
    duration: number,
    success: boolean,
  ): void {
    this.dbQueriesTotal.inc({
      operation,
      entity,
      success: success.toString(),
    });

    this.dbQueryDuration.observe(
      { operation, entity },
      duration / 1000, // Convert to seconds
    );
  }

  /**
   * Record business metrics
   */
  recordConsultation(
    department: string,
    structureId: number,
    isValidated: boolean,
  ): void {
    this.consultationsTotal.inc({
      department,
      structure_id: structureId.toString(),
      is_validated: isValidated.toString(),
    });
  }

  recordExamen(type: string, structureId: number, isValidated: boolean): void {
    this.examensTotal.inc({
      type,
      structure_id: structureId.toString(),
      is_validated: isValidated.toString(),
    });
  }

  recordTransfer(
    fromStructure: number,
    toStructure: number,
    success: boolean,
  ): void {
    this.transfersTotal.inc({
      from_structure: fromStructure.toString(),
      to_structure: toStructure.toString(),
      success: success.toString(),
    });
  }

  /**
   * Record security metrics
   */
  recordAuthAttempt(type: string, success: boolean, userType: string): void {
    this.authAttemptsTotal.inc({
      type,
      success: success.toString(),
      user_type: userType,
    });
  }

  recordRateLimitHit(
    endpoint: string,
    userRole: string,
    ipAddress: string,
  ): void {
    this.rateLimitHits.inc({
      endpoint,
      user_role: userRole,
      ip_address: this.hashIp(ipAddress), // Hash IP for privacy
    });
  }

  recordEncryptionOperation(operation: string, dataType: string): void {
    this.encryptionOperations.inc({
      operation,
      data_type: dataType,
    });
  }

  /**
   * Record cache metrics
   */
  recordCacheHit(cacheType: string, keyPattern: string): void {
    this.cacheHits.inc({
      cache_type: cacheType,
      key_pattern: keyPattern,
    });
  }

  recordCacheMiss(cacheType: string, keyPattern: string): void {
    this.cacheMisses.inc({
      cache_type: cacheType,
      key_pattern: keyPattern,
    });
  }

  recordCacheOperation(
    operation: string,
    cacheType: string,
    duration: number,
  ): void {
    this.cacheOperationDuration.observe(
      { operation, cache_type: cacheType },
      duration / 1000,
    );
  }

  /**
   * Record system metrics
   */
  recordError(errorType: string, endpoint: string, severity: string): void {
    this.errorRate.inc({
      error_type: errorType,
      endpoint,
      severity,
    });
  }

  updateActiveUsers(
    userType: string,
    structureId: number,
    count: number,
  ): void {
    this.activeUsers.set(
      { user_type: userType, structure_id: structureId.toString() },
      count,
    );
  }

  updatePatientCount(
    structureId: number,
    isArchived: boolean,
    count: number,
  ): void {
    this.patientsTotal.set(
      {
        structure_id: structureId.toString(),
        is_archived: isArchived.toString(),
      },
      count,
    );
  }

  updateDatabaseConnections(count: number): void {
    this.dbConnectionsActive.set(count);
  }

  updateMemoryUsage(type: string, bytes: number): void {
    this.memoryUsage.set({ type }, bytes);
  }

  /**
   * Developer Platform: API request metrics
   */
  recordDeveloperApiRequest(input: {
    endpoint: string;
    method: string;
    statusCode: number;
    latencyMs: number;
    environment: string;
    authSystem:
      | 'staff'
      | 'user'
      | 'oauth_client'
      | 'api_key'
      | 'anonymous'
      | 'unknown';
    actorType: string;
  }): void {
    const endpoint = this.normalizeLabel(input.endpoint);
    const method = this.normalizeLabel(input.method.toUpperCase());
    const statusCode = input.statusCode.toString();
    const environment = this.normalizeLabel(input.environment || 'sandbox');
    const authSystem = this.normalizeLabel(input.authSystem || 'unknown');
    const actorType = this.normalizeLabel(input.actorType || 'unknown');

    this.developerApiRequestsTotal.inc({
      endpoint,
      method,
      status_code: statusCode,
      environment,
      auth_system: authSystem,
      actor_type: actorType,
    });

    this.developerApiRequestDuration.observe(
      {
        endpoint,
        method,
        status_code: statusCode,
        environment,
        auth_system: authSystem,
      },
      input.latencyMs / 1000,
    );
  }

  /**
   * Developer Platform: webhook delivery metrics
   */
  recordDeveloperWebhookDelivery(input: {
    eventName: string;
    status: 'success' | 'failed' | 'dead' | 'pending';
    attempt: number;
    latencyMs?: number;
    authSystem?:
      | 'staff'
      | 'user'
      | 'oauth_client'
      | 'api_key'
      | 'anonymous'
      | 'unknown';
  }): void {
    const eventName = this.normalizeLabel(input.eventName);
    const status = this.normalizeLabel(input.status);
    const attempt = String(Math.max(1, input.attempt));
    const authSystem = this.normalizeLabel(input.authSystem || 'unknown');

    this.developerWebhookDeliveriesTotal.inc({
      event_name: eventName,
      status,
      attempt,
      auth_system: authSystem,
    });

    if (typeof input.latencyMs === 'number' && input.latencyMs >= 0) {
      this.developerWebhookDeliveryDuration.observe(
        {
          event_name: eventName,
          status,
        },
        input.latencyMs / 1000,
      );
    }
  }

  /**
   * Developer Platform: OAuth issuance metrics
   */
  recordDeveloperOauthIssued(input: {
    grantType:
      | 'authorization_code'
      | 'client_credentials'
      | 'authorization_code_exchange';
    environment: string;
    authSystem?:
      | 'staff'
      | 'user'
      | 'oauth_client'
      | 'api_key'
      | 'anonymous'
      | 'unknown';
  }): void {
    this.developerOauthTokensIssuedTotal.inc({
      grant_type: this.normalizeLabel(input.grantType),
      environment: this.normalizeLabel(input.environment || 'sandbox'),
      auth_system: this.normalizeLabel(input.authSystem || 'oauth_client'),
    });
  }

  /**
   * Get metrics for Prometheus endpoint
   */
  async getMetrics(): Promise<string> {
    // Update system metrics before serving
    await this.updateSystemMetrics();

    return register.metrics();
  }

  /**
   * Clear all metrics (useful for testing)
   */
  clearMetrics(): void {
    register.clear();
  }

  /**
   * Get metric registry
   */
  getRegistry() {
    return register;
  }

  /**
   * Update system metrics
   */
  private async updateSystemMetrics(): Promise<void> {
    try {
      const memUsage = process.memoryUsage();
      this.updateMemoryUsage('rss', memUsage.rss);
      this.updateMemoryUsage('heapTotal', memUsage.heapTotal);
      this.updateMemoryUsage('heapUsed', memUsage.heapUsed);
      this.updateMemoryUsage('external', memUsage.external);
    } catch (error) {
      this.logger.error('Failed to update system metrics', error);
    }
  }

  /**
   * Hash IP address for privacy
   */
  private hashIp(ip: string): string {
    // Simple hash for IP privacy
    const crypto = require('crypto');
    return crypto.createHash('sha256').update(ip).digest('hex').substring(0, 8);
  }

  private normalizeLabel(value: string): string {
    return String(value || 'unknown')
      .toLowerCase()
      .replace(/[^a-z0-9_:\/-]+/g, '_')
      .slice(0, 120);
  }
}
