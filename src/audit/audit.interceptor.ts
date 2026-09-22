import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { AuditService } from './audit.service';
import { AuditAction, AuditResourceType } from './audit.entity';
import { Reflector } from '@nestjs/core';
import { randomBytes } from 'crypto';
import 'reflect-metadata';
import 'reflect-metadata';

export const AUDIT_METADATA_KEY = 'audit';

export interface AuditMetadata {
  action: AuditAction;
  resourceType: AuditResourceType;
  skipAudit?: boolean;
  includeRequestBody?: boolean;
  includeResponseBody?: boolean;
  description?: string;
}

/**
 * Decorator to configure audit logging for specific endpoints
 */
export const AuditLog = (metadata: AuditMetadata) => {
  return (
    target: any,
    propertyKey?: string,
    descriptor?: PropertyDescriptor,
  ) => {
    if (propertyKey) {
      Reflect.defineMetadata(AUDIT_METADATA_KEY, metadata, target, propertyKey);
    } else {
      Reflect.defineMetadata(AUDIT_METADATA_KEY, metadata, target);
    }
  };
};

/**
 * Decorator to skip audit logging for specific endpoints
 */
export const SkipAudit = () => {
  return (
    target: any,
    propertyKey?: string,
    descriptor?: PropertyDescriptor,
  ) => {
    if (propertyKey) {
      Reflect.defineMetadata(
        AUDIT_METADATA_KEY,
        { skipAudit: true },
        target,
        propertyKey,
      );
    } else {
      Reflect.defineMetadata(AUDIT_METADATA_KEY, { skipAudit: true }, target);
    }
  };
};

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly auditService: AuditService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const response = context.switchToHttp().getResponse();
    const startTime = Date.now();

    // Extract request information
    const {
      method: httpMethod,
      url: endpoint,
      ip: ipAddress,
      headers,
      body: requestBody,
      params,
      query,
      user,
    } = request;

    // Normaliser l'endpoint pour gérer le préfixe /api/
    const normalizedEndpoint = endpoint?.replace(/^\/api/, '') || endpoint;

    // Skip audit pour les endpoints d'audit eux-mêmes pour éviter les boucles infinies
    if (
      normalizedEndpoint?.includes('/audit/') ||
      normalizedEndpoint?.includes('/observability/')
    ) {
      return next.handle();
    }

    // Skip audit pour les endpoints de santé et monitoring
    if (
      normalizedEndpoint?.includes('/health') ||
      normalizedEndpoint?.includes('/metrics') ||
      normalizedEndpoint?.includes('/prometheus')
    ) {
      return next.handle();
    }

    const userAgent = headers['user-agent'] || '';
    const traceId = headers['x-trace-id'] || this.generateTraceId();
    const correlationId =
      headers['x-correlation-id'] || this.generateCorrelationId();

    // Check if audit is disabled for this endpoint
    const auditMetadata = this.reflector.get<AuditMetadata>(
      AUDIT_METADATA_KEY,
      context.getHandler(),
    );

    if (auditMetadata?.skipAudit) {
      return next.handle();
    }

    // Extract user information
    const userId = user?.userId || user?.id;
    // ✅ Extraire membershipId depuis request.membership ou user.membershipId
    const membershipId = request.membership?.id || user?.membershipId || null;

    // Determine action and resource type (utiliser l'endpoint normalisé)
    const { action, resourceType, resourceId } = this.extractAuditInfo(
      httpMethod,
      normalizedEndpoint,
      params,
      auditMetadata,
    );

    // ✅ PHASE 3: Audit sensitive PHI reads (individual records only, not list endpoints)
    // Compliance requirement: log access to individual patient data, medical records, consultations, prescriptions
    const isSensitivePHIRead =
      action === AuditAction.READ &&
      params?.id &&
      (resourceType === AuditResourceType.PATIENT ||
        resourceType === AuditResourceType.DOSSIER_MEDICAL ||
        resourceType === AuditResourceType.CONSULTATION ||
        resourceType === AuditResourceType.ORDONNANCE);

    // ⚠️ IMPORTANT: Ne logger que CREATE, UPDATE, DELETE - pas READ (sauf PHI sensible)
    const shouldAudit =
      action === AuditAction.CREATE ||
      action === AuditAction.UPDATE ||
      action === AuditAction.DELETE ||
      action === AuditAction.VALIDATE ||
      action === AuditAction.EXPORT ||
      isSensitivePHIRead;

    if (!shouldAudit) {
      // Ne pas logger les actions READ
      return next.handle();
    }

    // ✅ PHASE 4: Add security headers for all EXPORT actions (prevent PHI caching)
    if (action === AuditAction.EXPORT && !response.headersSent) {
      response.setHeader(
        'Cache-Control',
        'no-store, no-cache, must-revalidate',
      );
      response.setHeader('X-Content-Type-Options', 'nosniff');
    }

    return next.handle().pipe(
      tap(async (responseData) => {
        const responseTime = Date.now() - startTime;

        // ⚠️ IMPORTANT: L'audit ne doit JAMAIS bloquer le processus principal
        // Si l'audit échoue, on log juste l'erreur et on continue
        try {
          const auditData: any = {
            userId,
            membershipId,
            action,
            resourceType,
            endpoint: normalizedEndpoint,
            httpMethod,
            ipAddress,
            userAgent,
            requestBody: this.sanitizeRequestBody(request.body),
            responseStatus: response.statusCode,
            success: true,
            metadata: {
              method: request.method,
              url: request.url,
              originalEndpoint: endpoint,
              timestamp: new Date().toISOString(),
            },
          };

          if (resourceId) {
            auditData.resourceId = resourceId;
          }

          const savedLog = await this.auditService.logAsync(auditData);
          this.logger.log(
            `✅ Audit log enregistré: ${action} sur ${resourceType} (endpoint: ${normalizedEndpoint}, id: ${savedLog?.id})`,
          );
        } catch (error: any) {
          // ⚠️ IMPORTANT: Ne jamais bloquer le processus principal
          // On log juste l'erreur d'audit et on continue
          this.logger.error(
            `[AuditInterceptor] Failed to log audit success event for ${action} on ${resourceType}. Error: ${error?.message || String(error)}`,
            error?.stack,
          );
          // Ne pas re-throw l'erreur - on continue le processus normalement
        }
      }),
      catchError(async (error) => {
        const responseTime = Date.now() - startTime;

        try {
          // ✅ Extraire membershipId depuis request.membership ou user.membershipId
          const errorMembershipId =
            request.membership?.id || user?.membershipId || null;

          const auditData: any = {
            userId,
            membershipId: errorMembershipId,
            action,
            resourceType,
            endpoint: normalizedEndpoint,
            httpMethod,
            ipAddress,
            userAgent,
            success: false,
            errorMessage: error.message,
            responseTime,
            traceId,
            correlationId,
            metadata: {
              params,
              query,
              requestBody: auditMetadata?.includeRequestBody
                ? requestBody
                : undefined,
              errorStack: error.stack,
              statusCode: error.status || 500,
              description: auditMetadata?.description,
              originalEndpoint: endpoint,
            },
          };

          if (resourceId) {
            auditData.resourceId = resourceId;
          }

          const savedLog = await this.auditService.logAsync(auditData);
          this.logger.log(
            `❌ Audit log erreur enregistré: ${action} sur ${resourceType} (endpoint: ${normalizedEndpoint}, id: ${savedLog?.id})`,
          );
        } catch (auditError: any) {
          // ⚠️ IMPORTANT: Ne jamais bloquer le processus principal
          // On log juste l'erreur d'audit et on continue
          this.logger.error(
            `[AuditInterceptor] Failed to log audit error event for ${action} on ${resourceType}. Error: ${auditError?.message || String(auditError)}`,
            auditError?.stack,
          );
          // Ne pas re-throw l'erreur d'audit - on continue avec l'erreur originale
        }

        throw error;
      }),
    );
  }

  /**
   * Extract audit information from request
   */
  private extractAuditInfo(
    httpMethod: string,
    endpoint: string,
    params: any,
    metadata?: AuditMetadata,
  ): {
    action: AuditAction;
    resourceType: AuditResourceType;
    resourceId?: number;
  } {
    // Use metadata if provided
    if (metadata?.action && metadata?.resourceType) {
      const result: any = {
        action: metadata.action,
        resourceType: metadata.resourceType,
      };

      if (params?.id) {
        result.resourceId = parseInt(params.id);
      }

      return result;
    }

    // Auto-detect based on HTTP method and endpoint
    const action = this.mapHttpMethodToAction(httpMethod, endpoint);
    const resourceType = this.mapEndpointToResourceType(endpoint);
    const result: any = {
      action,
      resourceType,
    };

    if (params?.id) {
      result.resourceId = parseInt(params.id);
    }

    return result;
  }

  /**
   * Map HTTP method to audit action
   */
  private mapHttpMethodToAction(
    httpMethod: string,
    endpoint?: string,
  ): AuditAction {
    const path = endpoint?.toLowerCase() || '';

    switch (httpMethod.toUpperCase()) {
      case 'POST':
        // Actions spéciales
        if (path.includes('/dispenser')) {
          return AuditAction.VALIDATE;
        }
        if (path.includes('/valider')) {
          return AuditAction.VALIDATE;
        }
        if (path.includes('/pdf') || path.includes('/export')) {
          return AuditAction.EXPORT;
        }
        return AuditAction.CREATE;
      case 'GET':
        if (path.includes('/pdf') || path.includes('/export')) {
          return AuditAction.EXPORT;
        }
        return AuditAction.READ;
      case 'PUT':
      case 'PATCH':
        if (path.includes('/valider')) {
          return AuditAction.VALIDATE;
        }
        return AuditAction.UPDATE;
      case 'DELETE':
        return AuditAction.DELETE;
      default:
        return AuditAction.READ;
    }
  }

  /**
   * Map endpoint to resource type
   */
  private mapEndpointToResourceType(endpoint: string): AuditResourceType {
    const path = endpoint.toLowerCase();

    // Pharmacie
    if (path.includes('/pharmacie/medicaments')) {
      return AuditResourceType.MEDICAMENT;
    }
    if (path.includes('/pharmacie/stocks')) {
      return AuditResourceType.STOCK;
    }
    if (path.includes('/pharmacie/entrees')) {
      return AuditResourceType.ENTREE_STOCK;
    }
    if (path.includes('/pharmacie/sorties')) {
      return AuditResourceType.SORTIE_STOCK;
    }
    if (path.includes('/pharmacie/dispensations')) {
      return AuditResourceType.DISPENSATION;
    }
    if (path.includes('/pharmacie/inventaires')) {
      return AuditResourceType.INVENTAIRE;
    }
    if (path.includes('/pharmacie')) {
      return AuditResourceType.MEDICAMENT; // Default pour pharmacie
    }

    // Facturation
    if (path.includes('/facturation/factures')) {
      return AuditResourceType.FACTURE;
    }
    if (path.includes('/facturation/paiements')) {
      return AuditResourceType.PAIEMENT;
    }
    if (path.includes('/facturation/remises')) {
      return AuditResourceType.REMISE;
    }
    if (path.includes('/facturation/tarifs')) {
      return AuditResourceType.TARIF;
    }
    if (path.includes('/facturation/assurances')) {
      return AuditResourceType.ASSURANCE;
    }
    if (path.includes('/facturation')) {
      return AuditResourceType.FACTURE; // Default pour facturation
    }

    // Autres ressources
    if (
      path.includes('/staff-messages/conversations') &&
      path.includes('/messages')
    ) {
      return AuditResourceType.STAFF_MESSAGE;
    }
    if (path.includes('/staff-messages/unread-count')) {
      return AuditResourceType.STAFF_MESSAGE;
    }
    if (path.includes('/staff-messages')) {
      return AuditResourceType.STAFF_CONVERSATION;
    }
    if (path.includes('/patients')) {
      return AuditResourceType.PATIENT;
    }
    if (path.includes('/consultations')) {
      return AuditResourceType.CONSULTATION;
    }
    if (path.includes('/examens')) {
      return AuditResourceType.EXAMEN;
    }
    if (path.includes('/ordonnances')) {
      return AuditResourceType.ORDONNANCE;
    }
    if (path.includes('/dossiers')) {
      return AuditResourceType.DOSSIER_MEDICAL;
    }
    if (path.includes('/actes-chirurgicaux')) {
      return AuditResourceType.ACTE_CHIRURGICAL;
    }
    if (path.includes('/staff')) {
      return AuditResourceType.STAFF;
    }
    if (path.includes('/users') || path.includes('/auth')) {
      return AuditResourceType.USER;
    }
    if (path.includes('/hospitalizations')) {
      return AuditResourceType.HOSPITALIZATION;
    }

    // Default fallback
    return AuditResourceType.USER;
  }

  /**
   * Generate unique trace ID
   */
  private generateTraceId(): string {
    return `trace-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Generate unique correlation ID
   */
  private generateCorrelationId(): string {
    // ✅ Longueur bornée (colonne varchar(36)) + aléa cryptographique.
    return `corr-${Date.now()}-${randomBytes(6).toString('hex')}`;
  }

  /**
   * Sanitize request body to exclude sensitive information (récursif).
   */
  private sanitizeRequestBody(body: any): any {
    if (body === undefined || body === null) {
      return undefined;
    }
    return this.maskSensitive(body);
  }

  private static readonly SENSITIVE_KEY_PATTERN =
    /(password|passwd|token|refreshtoken|accesstoken|authorization|secret|apikey|api_key|otp|mfa|code|cvv|cardnumber|iban)/i;

  private maskSensitive(value: any, depth = 0): any {
    if (depth > 6 || value === null || value === undefined) {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.maskSensitive(item, depth + 1));
    }
    if (typeof value !== 'object') {
      return value;
    }

    const result: Record<string, any> = {};
    for (const [key, nested] of Object.entries(value)) {
      result[key] = AuditInterceptor.SENSITIVE_KEY_PATTERN.test(key)
        ? '***'
        : this.maskSensitive(nested, depth + 1);
    }
    return result;
  }
}
