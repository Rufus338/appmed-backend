// src/common/logger/logger.service.ts
import { Injectable, LoggerService, Scope } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as winston from 'winston';
import * as crypto from 'crypto';

@Injectable({ scope: Scope.TRANSIENT })
export class AppLogger implements LoggerService {
  private logger: winston.Logger;
  private context?: string;
  private readonly sensitiveFields = [
    'password',
    'token',
    'refreshToken',
    'apiKey',
    'secret',
    'key',
    'authorization',
    'cookie',
    'session',
    'ssn',
    'creditCard',
    'GROQ_API_KEY',
    'JWT_SECRET',
    'DATABASE_PASSWORD',
    'ENCRYPTION_KEY',
    'ENCRYPTION_SALT',
    'ENCRYPTION_PREVIOUS_KEYS_JSON',
  ];

  constructor(private configService: ConfigService) {
    this.logger = winston.createLogger({
      level: this.configService.get('LOG_LEVEL', 'info'),
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
        winston.format.printf(
          ({ timestamp, level, message, context, ...meta }) => {
            // Sanitize sensitive data
            const sanitizedMeta = this.sanitizeLogData(meta);
            const sanitizedMessage = this.sanitizeMessage(message);

            return JSON.stringify({
              timestamp,
              level,
              context,
              message: sanitizedMessage,
              ...sanitizedMeta,
            });
          },
        ),
      ),
      transports: [
        new winston.transports.Console({
          level: this.configService.get('CONSOLE_LOG_LEVEL', 'info'),
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple(),
          ),
        }),
        // Debug-level logs go to a separate file so console stays clean unless explicitly configured
        new winston.transports.File({
          filename: 'logs/debug.log',
          level: 'debug',
        }),
        new winston.transports.File({
          filename: 'logs/error.log',
          level: 'error',
        }),
        new winston.transports.File({
          filename: 'logs/combined.log',
        }),
      ],
    });

    // Add file rotation in production
    if (this.configService.get('NODE_ENV') === 'production') {
      // Note: For proper file rotation, consider using winston-daily-rotate-file
      this.logger.add(
        new winston.transports.File({
          filename: 'logs/app.log',
          maxsize: 20 * 1024 * 1024, // 20MB
          maxFiles: 14,
        }),
      );
    }
  }

  setContext(context: string) {
    this.context = context;
  }

  log(message: any, context?: string) {
    this.logger.info(message, { context: context || this.context });
  }

  error(message: any, trace?: string, context?: string) {
    // Hash the trace for correlation while keeping it safe
    const traceHash = trace ? this.hashSensitiveData(trace) : undefined;

    this.logger.error(message, {
      context: context || this.context,
      trace: traceHash,
      originalTraceHash: traceHash,
    });
  }

  warn(message: any, context?: string) {
    this.logger.warn(message, { context: context || this.context });
  }

  debug(message: any, context?: string) {
    this.logger.debug(message, { context: context || this.context });
  }

  verbose(message: any, context?: string) {
    this.logger.verbose(message, { context: context || this.context });
  }

  /**
   * Log a medical action with automatic sanitization
   */
  logMedicalAction(
    action: string,
    userId: number,
    data: any,
    context?: string,
  ) {
    const sanitizedData = this.sanitizeLogData(data);

    this.logger.info(`Action médicale: ${action}`, {
      context: context || this.context,
      userId,
      action,
      data: sanitizedData,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log security events with enhanced tracking
   */
  logSecurityEvent(
    event: string,
    userId: number,
    details: any,
    context?: string,
  ) {
    const sanitizedDetails = this.sanitizeLogData(details);

    this.logger.warn(`Événement de sécurité: ${event}`, {
      context: context || this.context,
      userId,
      event,
      details: sanitizedDetails,
      timestamp: new Date().toISOString(),
      severity: 'SECURITY',
    });
  }

  /**
   * Log API calls with request/response sanitization
   */
  logApiCall(
    method: string,
    url: string,
    userId: number,
    requestData: any,
    responseData: any,
    context?: string,
  ) {
    const sanitizedRequest = this.sanitizeLogData(requestData);
    const sanitizedResponse = this.sanitizeLogData(responseData);

    this.logger.info(`API Call: ${method} ${url}`, {
      context: context || this.context,
      method,
      url: this.sanitizeUrl(url),
      userId,
      request: sanitizedRequest,
      response: sanitizedResponse,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Log IA interactions with prompt hashing
   */
  logIAInteraction(
    userId: number,
    action: string,
    promptHash: string,
    responseLength: number,
    context?: string,
  ) {
    this.logger.info(`Interaction IA: ${action}`, {
      context: context || this.context,
      userId,
      action,
      promptHash, // Already hashed in IA service
      responseLength,
      timestamp: new Date().toISOString(),
      category: 'IA',
    });
  }

  /**
   * Sanitize log data by removing/masking sensitive information
   */
  private sanitizeLogData(data: any): any {
    if (data === null || data === undefined) {
      return data;
    }

    if (typeof data === 'string') {
      return this.sanitizeString(data);
    }

    if (typeof data === 'object') {
      if (Array.isArray(data)) {
        return data.map((item) => this.sanitizeLogData(item));
      }

      const sanitized: any = {};
      for (const [key, value] of Object.entries(data)) {
        if (this.isSensitiveField(key)) {
          sanitized[key] = this.maskSensitiveValue(value);
        } else {
          sanitized[key] = this.sanitizeLogData(value);
        }
      }
      return sanitized;
    }

    return data;
  }

  /**
   * Check if a field name indicates sensitive data
   */
  private isSensitiveField(fieldName: string): boolean {
    const lowerFieldName = fieldName.toLowerCase();
    return this.sensitiveFields.some((sensitiveField) =>
      lowerFieldName.includes(sensitiveField.toLowerCase()),
    );
  }

  /**
   * Mask sensitive values while preserving some information for debugging
   */
  private maskSensitiveValue(value: any): string {
    if (value === null || value === undefined) {
      return '[NULL]';
    }

    const stringValue = String(value);

    if (stringValue.length === 0) {
      return '[EMPTY]';
    }

    if (stringValue.length <= 4) {
      return '[MASKED]';
    }

    // Show first 2 and last 2 characters for debugging, mask the middle
    return `${stringValue.substring(0, 2)}***${stringValue.substring(stringValue.length - 2)}`;
  }

  /**
   * Sanitize strings that might contain sensitive patterns
   */
  private sanitizeString(str: string): string {
    let sanitized = str;

    // Mask JWT tokens
    sanitized = sanitized.replace(
      /Bearer\s+[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+/g,
      'Bearer [JWT_TOKEN_MASKED]',
    );

    // Mask API keys (common patterns)
    sanitized = sanitized.replace(/[A-Za-z0-9]{32,}/g, '[API_KEY_MASKED]');

    // Mask email addresses in sensitive contexts
    sanitized = sanitized.replace(
      /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
      '[EMAIL_MASKED]',
    );

    // Mask potential passwords in URLs
    sanitized = sanitized.replace(
      /:\/\/[^:]+:[^@]+@/g,
      '://[CREDENTIALS_MASKED]@',
    );

    return sanitized;
  }

  /**
   * Sanitize message content
   */
  private sanitizeMessage(message: any): string {
    if (typeof message !== 'string') {
      message = String(message);
    }

    return this.sanitizeString(message);
  }

  /**
   * Sanitize URLs by removing sensitive query parameters
   */
  private sanitizeUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      const sensitiveParams = ['token', 'key', 'password', 'secret', 'api_key'];

      sensitiveParams.forEach((param) => {
        if (urlObj.searchParams.has(param)) {
          urlObj.searchParams.set(param, '[MASKED]');
        }
      });

      return urlObj.toString();
    } catch {
      // If URL parsing fails, just sanitize as string
      return this.sanitizeString(url);
    }
  }

  /**
   * Create a hash of sensitive data for correlation without exposure
   */
  private hashSensitiveData(data: any): string {
    const stringData =
      typeof data === 'string' ? data : JSON.stringify(data) || String(data);
    return crypto
      .createHash('sha256')
      .update(stringData)
      .digest('hex')
      .substring(0, 8);
  }

  /**
   * Log performance metrics
   */
  logPerformance(
    operation: string,
    duration: number,
    metadata?: any,
    context?: string,
  ) {
    const sanitizedMetadata = this.sanitizeLogData(metadata);

    this.logger.info(`Performance: ${operation}`, {
      context: context || this.context,
      operation,
      duration,
      metadata: sanitizedMetadata,
      timestamp: new Date().toISOString(),
      category: 'PERFORMANCE',
    });
  }

  /**
   * Log database operations
   */
  logDatabaseOperation(
    operation: string,
    table: string,
    duration: number,
    affectedRows?: number,
    context?: string,
  ) {
    this.logger.debug(`DB Operation: ${operation} on ${table}`, {
      context: context || this.context,
      operation,
      table,
      duration,
      affectedRows,
      timestamp: new Date().toISOString(),
      category: 'DATABASE',
    });
  }

  /**
   * Log cache operations
   */
  logCacheOperation(
    operation: 'HIT' | 'MISS' | 'SET' | 'DELETE',
    key: string,
    duration?: number,
    context?: string,
  ) {
    // Mask the cache key to avoid exposing sensitive data
    const maskedKey = this.maskCacheKey(key);

    this.logger.debug(`Cache ${operation}: ${maskedKey}`, {
      context: context || this.context,
      operation,
      key: maskedKey,
      duration,
      timestamp: new Date().toISOString(),
      category: 'CACHE',
    });
  }

  /**
   * Mask cache keys to prevent sensitive data exposure
   */
  private maskCacheKey(key: string): string {
    if (key.length <= 10) {
      return key.substring(0, 4) + '***';
    }
    return key.substring(0, 6) + '***' + key.substring(key.length - 4);
  }

  /**
   * Create a child logger with additional context
   */
  child(additionalContext: Record<string, any>): AppLogger {
    const childLogger = new AppLogger(this.configService);
    if (this.context) {
      childLogger.context = this.context;
    }

    // Store additional context for use in logging methods
    const sanitizedContext = this.sanitizeLogData(additionalContext);

    // Override logging methods to include additional context
    const originalInfo = childLogger.logger.info.bind(childLogger.logger);
    childLogger.logger.info = (message: any, meta: any = {}) => {
      const mergedMeta = { ...meta, additionalContext: sanitizedContext };
      return originalInfo(message, mergedMeta);
    };

    return childLogger;
  }
}

// Utiliser globalement dans main.ts :
// const logger = app.get(AppLogger);
// app.useLogger(logger);

// B. Metrics (Prometheus)
