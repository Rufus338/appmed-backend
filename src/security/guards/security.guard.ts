import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { SecurityAuditService } from '../audit.service';
import { SecurityValidationService } from '../validation.service';
import { GranularPermissionsService, UserContext } from '../permissions.service';

export interface SecurityGuardOptions {
  resource?: string;
  action?: string;
  requireValidation?: boolean;
  logAccess?: boolean;
}

@Injectable()
export class SecurityGuard implements CanActivate {
  private readonly logger = new Logger(SecurityGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: SecurityAuditService,
    private readonly validationService: SecurityValidationService,
    private readonly permissionsService: GranularPermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const startTime = Date.now();

    try {
      // 1. Extraction des informations utilisateur
      const userContext = this.extractUserContext(request);
      if (!userContext) {
        await this.logSecurityEvent(request, 'Utilisateur non authentifié', false);
        throw new UnauthorizedException('Authentification requise');
      }

      // 2. Validation des paramètres d'URL
      const urlValidation = this.validationService.validateUrlParams(request.params);
      if (!urlValidation.isValid) {
        await this.logSecurityEvent(request, `Paramètres URL invalides: ${urlValidation.errors.join(', ')}`, false);
        throw new ForbiddenException('Paramètres invalides');
      }

      // 3. Validation du body si nécessaire
      const options = this.getGuardOptions(context);
      if (options.requireValidation && request.body) {
        const bodyValidation = this.validationService.validateMedicalData(request.body);
        if (!bodyValidation.isValid) {
          await this.logSecurityEvent(request, `Données invalides: ${bodyValidation.errors.join(', ')}`, false);
          throw new ForbiddenException('Données invalides');
        }
      }

      // 4. Vérification des permissions
      if (options.resource && options.action) {
        const resourceId = this.extractResourceId(request);
        
        await this.permissionsService.checkPermissionOrThrow(
          userContext,
          options.resource,
          options.action,
          resourceId,
          { method: request.method, path: request.path },
        );
      }

      // 5. Détection d'anomalies
      const anomalyCheck = await this.auditService.detectAnomalies(
        userContext.userId,
        userContext.staffId,
      );

      if (anomalyCheck.isAnomaly) {
        await this.logSecurityEvent(request, `Anomalie détectée: ${anomalyCheck.reason}`, false);
        throw new ForbiddenException('Activité suspecte détectée');
      }

      // 6. Log de l'accès réussi
      if (options.logAccess) {
        await this.logSecurityEvent(request, 'Accès autorisé', true);
      }

      const duration = Date.now() - startTime;
      if (duration > 1000) {
        this.logger.warn(`Requête lente détectée: ${duration}ms - ${request.method} ${request.path}`);
      }

      return true;
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : 'Erreur inconnue';
      
      await this.logSecurityEvent(
        request,
        `Échec de sécurité: ${errorMessage}`,
        false,
        error,
      );

      // Relancer l'exception pour que NestJS la gère
      throw error;
    }
  }

  /**
   * Extrait le contexte utilisateur de la requête
   */
  private extractUserContext(request: Request): UserContext | null {
    const user = (request as any).user;
    const staff = (request as any).staff;

    if (!user && !staff) {
      return null;
    }

    return {
      userId: user?.id || staff?.userId,
      staffId: staff?.id,
      role: staff?.role,
      departmentId: staff?.departmentId,
    };
  }

  /**
   * Extrait l'ID de ressource de la requête
   */
  private extractResourceId(request: Request): number | undefined {
    const id = request.params.id;
    return id ? parseInt(id, 10) : undefined;
  }

  /**
   * Obtient les options du guard depuis les métadonnées
   */
  private getGuardOptions(context: ExecutionContext): SecurityGuardOptions {
    return this.reflector.get<SecurityGuardOptions>('securityOptions', context.getHandler()) || {};
  }

  /**
   * Enregistre un événement de sécurité
   */
  private async logSecurityEvent(
    request: Request,
    message: string,
    success: boolean,
    error?: any,
  ): Promise<void> {
    const user = (request as any).user;
    const staff = (request as any).staff;

    await this.auditService.logSecurityEvent({
      userId: user?.id || staff?.userId,
      staffId: staff?.id,
      action: request.method,
      resource: request.path,
      ip: request.ip || 'unknown',
      userAgent: request.headers['user-agent'] || 'unknown',
      success,
      details: {
        method: request.method,
        path: request.path,
        message,
      },
      error: error?.message,
    });
  }
}

/**
 * Décorateur pour configurer le guard de sécurité
 */
export const SecurityOptions = (options: SecurityGuardOptions) => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata('securityOptions', options, descriptor.value);
    return descriptor;
  };
}; 