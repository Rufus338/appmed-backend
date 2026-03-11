import { Injectable, Logger, LogLevel } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface LogContext {
  correlationId?: string;
  userId?: number;
  requestId?: string;
  sessionId?: string;
  ip?: string;
  userAgent?: string;
  endpoint?: string;
  method?: string;
  [key: string]: any;
}

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context: LogContext;
  metadata?: Record<string, any>;
  error?: {
    name: string;
    message: string;
    stack?: string;
    code?: string;
  };
}

export interface PerformanceLogEntry extends StructuredLogEntry {
  performance: {
    duration: number;
    operation: string;
    success: boolean;
  };
}

export interface SecurityLogEntry extends StructuredLogEntry {
  security: {
    event: string;
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    action: string;
    resource?: string;
    outcome: 'SUCCESS' | 'FAILURE' | 'BLOCKED';
  };
}

export interface BusinessLogEntry extends StructuredLogEntry {
  business: {
    entity: string;
    action: string;
    entityId?: number;
    changes?: Record<string, any>;
  };
}

@Injectable()
export class StructuredLoggerService {
  private readonly logger = new Logger(StructuredLoggerService.name);
  private readonly isDevelopment: boolean;

  constructor(private readonly configService: ConfigService) {
    this.isDevelopment = this.configService.get<string>('NODE_ENV') === 'development';
  }

  /**
   * Log d'information standard
   */
  log(message: string, context?: LogContext, metadata?: Record<string, any>): void {
    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'log',
      message,
      context: context || {},
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log d'erreur
   */
  error(message: string, error?: Error, context?: LogContext, metadata?: Record<string, any>): void {
    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'error',
      message,
      context: context || {},
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    if (error) {
      const errorData: any = {
        name: error.name,
        message: error.message,
      };

      if (error.stack) {
        errorData.stack = error.stack;
      }
      if ((error as any).code) {
        errorData.code = (error as any).code;
      }

      logEntry.error = errorData;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log d'avertissement
   */
  warn(message: string, context?: LogContext, metadata?: Record<string, any>): void {
    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'warn',
      message,
      context: context || {},
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log de debug
   */
  debug(message: string, context?: LogContext, metadata?: Record<string, any>): void {
    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'debug',
      message,
      context: context || {},
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log de performance
   */
  logPerformance(
    operation: string,
    duration: number,
    success: boolean,
    context?: LogContext,
    metadata?: Record<string, any>
  ): void {
    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: success ? 'log' : 'warn',
      message: `Performance: ${operation} completed in ${duration}ms`,
      context: context || {},
      performance: {
        duration,
        operation,
        success,
      },
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log de sécurité
   */
  logSecurity(
    event: string,
    severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL',
    action: string,
    outcome: 'SUCCESS' | 'FAILURE' | 'BLOCKED',
    context?: LogContext,
    metadata?: Record<string, any>,
    resource?: string
  ): void {
    const securityData: any = {
      event,
      severity,
      action,
      outcome,
    };

    if (resource) {
      securityData.resource = resource;
    }

    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: this.getSecurityLogLevel(severity),
      message: `Security: ${event} - ${action} - ${outcome}`,
      context: context || {},
      security: securityData,
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log métier
   */
  logBusiness(
    entity: string,
    action: string,
    entityId?: number,
    changes?: Record<string, any>,
    context?: LogContext,
    metadata?: Record<string, any>
  ): void {
    const businessData: any = {
      entity,
      action,
    };

    if (entityId) {
      businessData.entityId = entityId;
    }
    if (changes) {
      businessData.changes = changes;
    }

    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'log',
      message: `Business: ${action} on ${entity}${entityId ? ` (ID: ${entityId})` : ''}`,
      context: context || {},
      business: businessData,
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log d'audit
   */
  logAudit(
    action: string,
    resource: string,
    resourceId?: number,
    userId?: number,
    changes?: Record<string, any>,
    context?: LogContext
  ): void {
    const logEntry: StructuredLogEntry = {
      timestamp: new Date().toISOString(),
      level: 'log',
      message: `Audit: ${action} on ${resource}${resourceId ? ` (ID: ${resourceId})` : ''}`,
      context: {
        ...context,
        audit: {
          action,
          resource,
          resourceId,
          userId,
          changes,
        },
      },
    };

    this.outputLog(logEntry);
  }

  /**
   * Log de requête HTTP
   */
  logHttpRequest(
    method: string,
    url: string,
    statusCode: number,
    duration: number,
    context?: LogContext,
    metadata?: Record<string, any>
  ): void {
    const httpContext: any = {
      http: {
        method,
        url,
        statusCode,
        duration,
      },
    };

    if (context) {
      Object.assign(httpContext, context);
    }

    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: statusCode >= 400 ? 'warn' : 'log',
      message: `HTTP ${method} ${url} - ${statusCode} (${duration}ms)`,
      context: httpContext,
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log de base de données
   */
  logDatabase(
    operation: string,
    table: string,
    duration: number,
    success: boolean,
    context?: LogContext,
    metadata?: Record<string, any>
  ): void {
    const dbContext: any = {
      database: {
        operation,
        table,
        duration,
        success,
      },
    };

    if (context) {
      Object.assign(dbContext, context);
    }

    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: success ? 'debug' : 'warn',
      message: `Database ${operation} on ${table} - ${success ? 'success' : 'failed'} (${duration}ms)`,
      context: dbContext,
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log de cache
   */
  logCache(
    operation: string,
    key: string,
    hit: boolean,
    duration: number,
    context?: LogContext,
    metadata?: Record<string, any>
  ): void {
    const cacheContext: any = {
      cache: {
        operation,
        key,
        hit,
        duration,
      },
    };

    if (context) {
      Object.assign(cacheContext, context);
    }

    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'debug',
      message: `Cache ${operation} ${key} - ${hit ? 'hit' : 'miss'} (${duration}ms)`,
      context: cacheContext,
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Log d'exception
   */
  logException(
    error: Error,
    context?: LogContext,
    metadata?: Record<string, any>
  ): void {
    const errorData: any = {
      name: error.name,
      message: error.message,
    };

    if (error.stack) {
      errorData.stack = error.stack;
    }
    if ((error as any).code) {
      errorData.code = (error as any).code;
    }

    const logEntry: any = {
      timestamp: new Date().toISOString(),
      level: 'error',
      message: `Exception: ${error.message}`,
      context: context || {},
      error: errorData,
    };

    if (metadata) {
      logEntry.metadata = metadata;
    }

    this.outputLog(logEntry);
  }

  /**
   * Détermine le niveau de log pour les événements de sécurité
   */
  private getSecurityLogLevel(severity: string): LogLevel {
    switch (severity) {
      case 'CRITICAL':
        return 'error';
      case 'HIGH':
        return 'warn';
      case 'MEDIUM':
        return 'log';
      case 'LOW':
        return 'debug';
      default:
        return 'log';
    }
  }

  /**
   * Sortie du log formaté
   */
  private outputLog(logEntry: StructuredLogEntry): void {
    if (this.isDevelopment) {
      // Format lisible en développement
      this.outputDevelopmentLog(logEntry);
    } else {
      // Format JSON structuré en production
      this.outputProductionLog(logEntry);
    }
  }

  /**
   * Sortie de log pour le développement
   */
  private outputDevelopmentLog(logEntry: StructuredLogEntry): void {
    const timestamp = logEntry.timestamp;
    const level = logEntry.level.toUpperCase().padEnd(5);
    const message = logEntry.message;
    
    let output = `[${timestamp}] ${level} ${message}`;
    
    if (logEntry.context && Object.keys(logEntry.context).length > 0) {
      output += ` | Context: ${JSON.stringify(logEntry.context, null, 2)}`;
    }
    
    if (logEntry.metadata && Object.keys(logEntry.metadata).length > 0) {
      output += ` | Metadata: ${JSON.stringify(logEntry.metadata, null, 2)}`;
    }
    
    if (logEntry.error) {
      output += ` | Error: ${logEntry.error.name}: ${logEntry.error.message}`;
      if (logEntry.error.stack) {
        output += `\nStack: ${logEntry.error.stack}`;
      }
    }
    
    // Utiliser le logger NestJS approprié
    switch (logEntry.level) {
      case 'error':
        this.logger.error(output);
        break;
      case 'warn':
        this.logger.warn(output);
        break;
      case 'debug':
        this.logger.debug(output);
        break;
      default:
        this.logger.log(output);
    }
  }

  /**
   * Sortie de log pour la production
   */
  private outputProductionLog(logEntry: StructuredLogEntry): void {
    // En production, on peut envoyer vers un service de logs centralisé
    // comme ELK Stack, CloudWatch, ou un autre service
    const jsonLog = JSON.stringify(logEntry);
    
    // Pour l'instant, on utilise le logger standard
    switch (logEntry.level) {
      case 'error':
        this.logger.error(jsonLog);
        break;
      case 'warn':
        this.logger.warn(jsonLog);
        break;
      case 'debug':
        this.logger.debug(jsonLog);
        break;
      default:
        this.logger.log(jsonLog);
    }
  }

  /**
   * Crée un contexte de log avec des informations de base
   */
  createContext(
    correlationId?: string,
    userId?: number,
    requestId?: string,
    additionalContext?: Record<string, any>
  ): LogContext {
    const context: any = {
      timestamp: new Date().toISOString(),
    };

    if (correlationId) {
      context.correlationId = correlationId;
    }
    if (userId) {
      context.userId = userId;
    }
    if (requestId) {
      context.requestId = requestId;
    }
    if (additionalContext) {
      Object.assign(context, additionalContext);
    }

    return context;
  }

  /**
   * Enrichit un contexte existant
   */
  enrichContext(
    context: LogContext,
    additionalData: Record<string, any>
  ): LogContext {
    return {
      ...context,
      ...additionalData,
      enrichedAt: new Date().toISOString(),
    };
  }
} 