import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { BreakGlassService } from './break-glass.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Patient } from '../patient/patient.entity';

/**
 * Phase 4 — Break-Glass Access Enterprise
 *
 * Guard: BreakGlassGuard
 *
 * Vérifie qu'une session break-glass active existe avant d'autoriser l'accès
 * à une ressource patient en dehors du périmètre normal (cross-tenant, cross-department).
 *
 * Usage avec @RequireBreakGlass() decorator:
 *
 * ```typescript
 * @Get('patients/:patientId/consultations')
 * @RequireBreakGlass()
 * async getConsultations(@Param('patientId') patientId: number) {
 *   // Ce endpoint nécessite un break-glass actif si le patient
 *   // n'appartient pas au tenant du requester
 * }
 * ```
 *
 * Flow:
 * 1. Extrait le staff membership du token JWT (req.user)
 * 2. Extrait le patientId depuis les params/body/query
 * 3. Vérifie si le patient appartient au même tenant que le staff
 * 4. Si cross-tenant: vérifie session break-glass active
 * 5. Si session active: autorise + enregistre l'activité
 * 6. Sinon: rejette avec ForbiddenException
 *
 * Integration:
 * - BreakGlassService pour vérifier session active
 * - AuditService pour logger tous les accès break-glass
 * - TenantContextService (Phase 3) pour override RLS temporairement
 */

/**
 * Decorator pour marquer un endpoint comme nécessitant un break-glass
 * si le patient est en dehors du périmètre normal
 */
export const RequireBreakGlass = () => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata('require-break-glass', true, descriptor.value);
    return descriptor;
  };
};

/**
 * Decorator pour désactiver la vérification break-glass sur un endpoint
 * (utile pour les endpoints publics ou de metadata)
 */
export const SkipBreakGlass = () => {
  return (target: any, propertyKey: string, descriptor: PropertyDescriptor) => {
    Reflect.defineMetadata('skip-break-glass', true, descriptor.value);
    return descriptor;
  };
};

@Injectable()
export class BreakGlassGuard implements CanActivate {
  private readonly logger = new Logger(BreakGlassGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly breakGlassService: BreakGlassService,
    private readonly auditService: AuditService,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Vérifier si le endpoint nécessite break-glass
    const requireBreakGlass = this.reflector.get<boolean>(
      'require-break-glass',
      context.getHandler(),
    );

    const skipBreakGlass = this.reflector.get<boolean>(
      'skip-break-glass',
      context.getHandler(),
    );

    if (skipBreakGlass || !requireBreakGlass) {
      // Pas de vérification nécessaire
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (!user || !user.membershipId) {
      this.logger.warn(
        '🚨 Break-glass guard: No user or membershipId in request',
      );
      throw new ForbiddenException('Authentication required');
    }

    // Extraire le patientId de la requête
    const patientId = this.extractPatientId(request);

    if (!patientId) {
      // Pas de patientId dans la requête, on ne peut pas vérifier
      // Laisser passer (le guard n'est applicable que sur les endpoints patient-specific)
      return true;
    }

    // Vérifier si le patient appartient au même tenant que le staff
    const staffStructureId = user.userId; // userId est en fait le structureId
    const patientStructureId = await this.getPatientStructureId(patientId);

    if (!patientStructureId) {
      this.logger.warn(
        `🚨 Break-glass guard: Patient ${patientId} not found or has no structure`,
      );
      throw new ForbiddenException('Patient not found');
    }

    // Si même tenant: autoriser sans break-glass
    if (staffStructureId === patientStructureId) {
      return true;
    }

    // Cross-tenant access: vérifier session break-glass
    this.logger.warn(
      `⚠️ Cross-tenant access attempt: Staff structure ${staffStructureId} → Patient structure ${patientStructureId}`,
    );

    const hasActiveSession =
      await this.breakGlassService.hasActiveAccessToPatient(
        user.membershipId,
        patientId,
      );

    if (!hasActiveSession) {
      // Log l'accès refusé
      await this.auditService.logAsync({
        userId: staffStructureId,
        membershipId: user.membershipId,
        action: AuditAction.ACCESS_DENIED,
        resourceType: AuditResourceType.PATIENT,
        resourceId: patientId.toString(),
        endpoint: request.url,
        httpMethod: request.method,
        success: false,
        metadata: {
          reason: 'Cross-tenant access without active break-glass session',
          staffStructureId,
          patientStructureId,
        },
      });

      this.logger.error(
        `🚨 BREAK-GLASS REQUIRED: Staff ${user.membershipId} attempted cross-tenant access to patient ${patientId} without active session`,
      );

      throw new ForbiddenException(
        'Break-glass session required for cross-tenant patient access',
      );
    }

    // Session active: autoriser et enregistrer l'activité
    const session = await this.breakGlassService.getActiveSession(
      user.membershipId,
    );

    if (session) {
      await this.breakGlassService.recordSessionActivity(
        session.id,
        'patient',
        patientId,
        request.method,
      );

      // Log l'accès break-glass
      await this.auditService.logAsync({
        userId: staffStructureId,
        membershipId: user.membershipId,
        action: AuditAction.READ,
        resourceType: AuditResourceType.PATIENT,
        resourceId: patientId.toString(),
        endpoint: request.url,
        httpMethod: request.method,
        success: true,
        metadata: {
          breakGlassSessionId: session.id,
          staffStructureId,
          patientStructureId,
          remainingMinutes: session.getRemainingMinutes(),
        },
      });

      this.logger.warn(
        `✅ BREAK-GLASS ACCESS: Staff ${user.membershipId} accessed patient ${patientId} via session ${session.id} (${session.getRemainingMinutes()}min remaining)`,
      );
    }

    return true;
  }

  /**
   * Extrait le patientId depuis les params/body/query de la requête
   */
  private extractPatientId(request: any): number | null {
    // Essayer les params d'URL
    if (request.params?.patientId) {
      return parseInt(request.params.patientId, 10);
    }

    // Essayer le body
    if (request.body?.patientId) {
      return parseInt(request.body.patientId, 10);
    }

    // Essayer les query params
    if (request.query?.patientId) {
      return parseInt(request.query.patientId, 10);
    }

    // Pas trouvé
    return null;
  }

  /**
   * Récupère le structureId (userId) propriétaire d'un patient
   *
   * TODO: Implémenter en interrogeant la table patient
   * Pour l'instant, on retourne null (nécessite injection du PatientRepository)
   */
  private async getPatientStructureId(
    patientId: number,
  ): Promise<number | null> {
    try {
      const row = await this.patientRepository
        .createQueryBuilder('patient')
        .select('patient.userId', 'userId')
        .where('patient.id = :id', { id: patientId })
        .getRawOne();

      if (!row || !row.userId) {
        return null;
      }

      return parseInt(String(row.userId), 10);
    } catch (err) {
      this.logger.error(
        `Failed to query patient structure id for patient ${patientId}`,
        err instanceof Error ? err.stack : err,
      );
      return null;
    }
  }
}
