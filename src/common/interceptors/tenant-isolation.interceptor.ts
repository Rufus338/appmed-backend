// ✅ COURT TERME #2: Intercepteur global pour vérifier automatiquement l'isolation tenant
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { Reflector } from '@nestjs/core';
import { forwardRef, Inject } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { SKIP_TENANT_ISOLATION_KEY } from '../decorators/skip-tenant-isolation.decorator';

/**
 * Intercepteur qui vérifie automatiquement que les réponses ne contiennent pas
 * de données d'autres tenants.
 * 
 * Fonctionnalités:
 * - Détecte les fuites de données cross-tenant dans les réponses
 * - Log les tentatives d'accès cross-tenant
 * - Bloque les réponses contenant des données d'autres tenants
 */
@Injectable()
export class TenantIsolationInterceptor implements NestInterceptor {
  private readonly logger = new Logger(TenantIsolationInterceptor.name);

  constructor(
    private reflector: Reflector,
    @Inject(forwardRef(() => AuditService))
    private auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    // Vérifier si l'endpoint doit être exclu
    const skipTenantIsolation = this.reflector.getAllAndOverride<boolean>(
      SKIP_TENANT_ISOLATION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (skipTenantIsolation) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const userId = this.extractUserId(request);

    // Si pas de userId, on ne peut pas vérifier (endpoint public probablement)
    if (!userId) {
      return next.handle();
    }

    return next.handle().pipe(
      tap((response) => {
        // Vérifier la réponse pour détecter des fuites de données
        this.validateResponse(response, userId, request);
      }),
      catchError((error) => {
        // Logger les erreurs liées à l'isolation tenant
        if (error instanceof ForbiddenException && error.message.includes('tenant')) {
          this.logTenantViolation(userId, request, error.message);
        }
        throw error;
      }),
    );
  }

  /**
   * Extrait le userId depuis la requête (user ou staff)
   */
  private extractUserId(request: any): number | null {
    if (request.user?.userId) {
      return request.user.userId;
    }
    if (request.user?.sub && request.user?.type === 'user') {
      return request.user.sub;
    }
    if (request.staff?.user?.id) {
      return request.staff.user.id;
    }
    if (request.user?.structureId) {
      return request.user.structureId;
    }
    return null;
  }

  /**
   * Valide que la réponse ne contient pas de données d'autres tenants
   */
  private validateResponse(response: any, userId: number, request: any): void {
    if (!response) {
      return;
    }

    // Vérifier les différents formats de réponse
    const data = this.extractData(response);

    if (Array.isArray(data)) {
      // Vérifier chaque élément de la liste
      data.forEach((item, index) => {
        this.validateItem(item, userId, request, `[${index}]`);
      });
    } else if (data && typeof data === 'object') {
      // Vérifier un objet unique
      this.validateItem(data, userId, request);
    }
  }

  /**
   * Extrait les données de la réponse (gère différents formats)
   */
  private extractData(response: any): any {
    if (response?.data) {
      return response.data;
    }
    if (Array.isArray(response)) {
      return response;
    }
    if (response && typeof response === 'object' && !response.message) {
      return response;
    }
    return null;
  }

  /**
   * Valide un élément individuel pour s'assurer qu'il appartient au tenant
   */
  private validateItem(item: any, userId: number, request: any, path: string = ''): void {
    if (!item || typeof item !== 'object') {
      return;
    }

    // Vérifier si l'élément a une propriété user avec un id différent
    if (item.user?.id && item.user.id !== userId) {
      const violation = `Tentative d'accès cross-tenant détectée: ${path} user.id=${item.user.id} (attendu: ${userId})`;
      this.logTenantViolation(userId, request, violation);
      throw new ForbiddenException(
        `Accès refusé: Les données demandées appartiennent à une autre structure`,
      );
    }

    // Vérifier les relations imbriquées
    const relationsToCheck = ['patient', 'consultation', 'staff', 'medecin'];
    for (const relation of relationsToCheck) {
      if (item[relation]?.user?.id && item[relation].user.id !== userId) {
        const violation = `Tentative d'accès cross-tenant détectée dans relation ${relation}: ${path} user.id=${item[relation].user.id} (attendu: ${userId})`;
        this.logTenantViolation(userId, request, violation);
        throw new ForbiddenException(
          `Accès refusé: Les données demandées appartiennent à une autre structure`,
        );
      }
    }
  }

  /**
   * Log une violation d'isolation tenant
   */
  private logTenantViolation(userId: number, request: any, violation: string): void {
    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    const userAgent = request.headers?.['user-agent'] || 'unknown';
    const method = request.method;
    const url = request.url;

    this.logger.error(
      `🚨 VIOLATION ISOLATION TENANT - UserId: ${userId}, IP: ${ip}, ${violation}`,
    );

    // Logger dans l'audit avec la méthode spécialisée
    const staffId = request.user?.staffId || request.staff?.id;
    this.auditService.logTenantIsolationViolation(
      userId,
      staffId,
      {
        message: violation,
        expectedTenantId: userId,
        ipAddress: ip,
        userAgent: userAgent,
        endpoint: url,
        method: method,
      },
    ).catch((err: any) => {
      this.logger.warn(`Impossible de logger la violation dans l'audit: ${err.message}`);
    });
  }
}

