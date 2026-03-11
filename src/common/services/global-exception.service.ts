import { Injectable, Logger, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

export enum ErrorType {
  VALIDATION = 'VALIDATION_ERROR',
  BUSINESS = 'BUSINESS_ERROR',
  SYSTEM = 'SYSTEM_ERROR',
  SECURITY = 'SECURITY_ERROR',
  DATABASE = 'DATABASE_ERROR',
  EXTERNAL = 'EXTERNAL_SERVICE_ERROR',
  RATE_LIMIT = 'RATE_LIMIT_ERROR',
}

export interface AppError {
  type: ErrorType;
  code: string;
  message: string;
  details?: any;
  timestamp: Date;
  userId?: number;
  staffId?: number;
  correlationId?: string;
  stack?: string;
}

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    type: ErrorType;
    timestamp: string;
    correlationId?: string;
    details?: any;
  };
}

@Injectable()
export class GlobalExceptionService {
  private readonly logger = new Logger(GlobalExceptionService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  /**
   * Handle and format application errors
   */
  async handleError(
    error: any,
    context?: {
      userId?: number;
      staffId?: number;
      endpoint?: string;
      method?: string;
      ip?: string;
      userAgent?: string;
      correlationId?: string;
    },
  ): Promise<ErrorResponse> {
    const appError = this.mapErrorToAppError(error, context);

    // Log error with appropriate level
    await this.logError(appError, context);

    // Send to audit service for security/business errors
    if (this.shouldAuditError(appError.type)) {
      await this.auditError(appError, context);
    }

    // Send alerts for critical errors
    if (this.isCriticalError(appError.type)) {
      await this.sendCriticalAlert(appError, context);
    }

    return this.formatErrorResponse(appError);
  }

  /**
   * Map various error types to standardized AppError
   */
  private mapErrorToAppError(error: any, context?: any): AppError {
    const timestamp = new Date();
    const correlationId =
      context?.correlationId || this.generateCorrelationId();

    // Validation errors
    if (error.name === 'ValidationError' || error.status === 400) {
      return {
        type: ErrorType.VALIDATION,
        code: 'VALIDATION_FAILED',
        message: this.extractValidationMessage(error),
        details: error.details || error.errors,
        timestamp,
        correlationId,
        userId: context?.userId,
        staffId: context?.staffId,
      };
    }

    // Unauthorized/Forbidden errors
    if (error.status === 401 || error.status === 403) {
      return {
        type: ErrorType.SECURITY,
        code: error.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
        message: error.message || 'Access denied',
        timestamp,
        correlationId,
        userId: context?.userId,
        staffId: context?.staffId,
      };
    }

    // Rate limit errors
    if (error.name === 'ThrottlerException') {
      return {
        type: ErrorType.RATE_LIMIT,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Rate limit exceeded. Please try again later.',
        details: {
          retryAfter: error.cause?.retryAfter,
          limit: error.cause?.limit,
        },
        timestamp,
        correlationId,
        userId: context?.userId,
        staffId: context?.staffId,
      };
    }

    // Database errors
    if (this.isDatabaseError(error)) {
      return {
        type: ErrorType.DATABASE,
        code: 'DATABASE_ERROR',
        message: 'A database error occurred',
        details: this.sanitizeDatabaseError(error),
        timestamp,
        correlationId,
        userId: context?.userId,
        staffId: context?.staffId,
        stack:
          this.configService.get('NODE_ENV') === 'development'
            ? error.stack
            : undefined,
      };
    }

    // Business logic errors
    if (error.name === 'BusinessError' || this.isBusinessError(error)) {
      return {
        type: ErrorType.BUSINESS,
        code: error.code || 'BUSINESS_RULE_VIOLATION',
        message: error.message,
        details: error.details,
        timestamp,
        correlationId,
        userId: context?.userId,
        staffId: context?.staffId,
      };
    }

    // System/Unknown errors
    return {
      type: ErrorType.SYSTEM,
      code: 'INTERNAL_SERVER_ERROR',
      message:
        this.configService.get('NODE_ENV') === 'production'
          ? 'An internal error occurred'
          : error.message,
      timestamp,
      correlationId,
      userId: context?.userId,
      staffId: context?.staffId,
      stack:
        this.configService.get('NODE_ENV') === 'development'
          ? error.stack
          : undefined,
    };
  }

  /**
   * Log error with appropriate level
   */
  private async logError(appError: AppError, context?: any): Promise<void> {
    const logData = {
      ...appError,
      context,
      environment: this.configService.get('NODE_ENV'),
    };

    switch (appError.type) {
      case ErrorType.SECURITY:
        this.logger.error('Security Error', logData);
        break;
      case ErrorType.SYSTEM:
      case ErrorType.DATABASE:
        this.logger.error('System Error', logData);
        break;
      case ErrorType.BUSINESS:
        this.logger.warn('Business Error', logData);
        break;
      case ErrorType.VALIDATION:
        this.logger.debug('Validation Error', logData);
        break;
      default:
        this.logger.error('Unknown Error', logData);
    }
  }

  /**
   * Send error to audit service
   */
  private async auditError(appError: AppError, context?: any): Promise<void> {
    try {
      await this.auditService.logAsync({
        userId: appError.userId || 0,
        staffId: appError.staffId || 0,
        action: AuditAction.READ, // Could be more specific based on context
        resourceType: AuditResourceType.USER,
        endpoint: context?.endpoint || 'unknown',
        httpMethod: context?.method || 'unknown',
        ipAddress: context?.ip || '',
        userAgent: context?.userAgent || '',
        success: false,
        errorMessage: appError.message,
        correlationId: appError.correlationId || '',
        metadata: {
          errorType: appError.type,
          errorCode: appError.code,
          errorDetails: appError.details,
        },
      });
    } catch (error) {
      this.logger.error('Failed to audit error', error);
    }
  }

  /**
   * Send critical error alerts
   */
  private async sendCriticalAlert(
    appError: AppError,
    context?: any,
  ): Promise<void> {
    try {
      // This would integrate with your alerting system (Slack, email, etc.)
      this.logger.error('CRITICAL ERROR ALERT', {
        error: appError,
        context,
        severity: 'CRITICAL',
        requiresImmediateAttention: true,
      });

      // TODO: Implement actual alerting (Slack webhook, email, etc.)
    } catch (error) {
      this.logger.error('Failed to send critical alert', error);
    }
  }

  /**
   * Format error for API response
   */
  private formatErrorResponse(appError: AppError): ErrorResponse {
    return {
      success: false,
      error: {
        code: appError.code,
        message: appError.message,
        type: appError.type,
        timestamp: appError.timestamp.toISOString(),
        ...(appError.correlationId && { correlationId: appError.correlationId }),
        details: this.shouldExposeDetails(appError.type)
          ? appError.details
          : undefined,
      },
    };
  }

  /**
   * Helper methods
   */
  private isDatabaseError(error: any): boolean {
    return (
      error.name === 'QueryFailedError' ||
      error.name === 'TypeORMError' ||
      error.code?.startsWith('23')
    ); // PostgreSQL error codes
  }

  private isBusinessError(error: any): boolean {
    return (
      error.message?.includes('business') || error.code?.startsWith('BIZ_')
    );
  }

  private shouldAuditError(type: ErrorType): boolean {
    return [
      ErrorType.SECURITY,
      ErrorType.BUSINESS,
      ErrorType.RATE_LIMIT,
    ].includes(type);
  }

  private isCriticalError(type: ErrorType): boolean {
    return [ErrorType.SYSTEM, ErrorType.DATABASE, ErrorType.SECURITY].includes(
      type,
    );
  }

  private shouldExposeDetails(type: ErrorType): boolean {
    const isDevelopment = this.configService.get('NODE_ENV') === 'development';
    return isDevelopment || type === ErrorType.VALIDATION;
  }

  private extractValidationMessage(error: any): string {
    if (error.message) return error.message;
    if (Array.isArray(error.details)) {
      return error.details.map((d: any) => d.message || d).join(', ');
    }
    return 'Validation failed';
  }

  private sanitizeDatabaseError(error: any): any {
    // Remove sensitive information from database errors
    return {
      code: error.code,
      message: error.message?.replace(/password|token|secret/gi, '[REDACTED]'),
      constraint: error.constraint,
      table: error.table,
    };
  }

  private generateCorrelationId(): string {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
