import { Controller, Get, Query, Logger } from '@nestjs/common';
import { AuditService } from './audit.service';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { AuditAction, AuditResourceType } from './audit.entity';
import { SkipAudit } from './audit.interceptor';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  AUDIT_READ_ROLES,
  AUDIT_TECHNICAL_READ_ROLES,
  CLINICAL_READ_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { StaffRole } from '../staff/entities/membership-role.entity';
@ApiTags('Audit')
@Controller('audit')
@UseStaffGuards()
@ApiBearerAuth('JWT')
export class AuditController {
  private readonly logger = new Logger(AuditController.name);

  constructor(
    private readonly auditService: AuditService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('logs')
  @RequiredRoles(...AUDIT_READ_ROLES)
  @SkipAudit() // Skip audit pour éviter les boucles infinies
  @ApiOperation({
    summary: "Lister les logs d'activité",
    description: "Retourne les logs d'audit filtrés. Admin local uniquement.",
  })
  // Debug: Logger l'appel
  // Note: Les logs seront dans le service
  @ApiQuery({ name: 'membershipId', required: false, type: String })
  @ApiQuery({ name: 'module', required: false, type: String })
  @ApiQuery({ name: 'userId', required: false, type: Number })
  @ApiQuery({
    name: 'action',
    required: false,
    enum: [
      'CREATE',
      'READ',
      'UPDATE',
      'DELETE',
      'LOGIN',
      'LOGOUT',
      'EXPORT',
      'VALIDATE',
      'TRANSFER',
    ],
  })
  @ApiQuery({
    name: 'resourceType',
    required: false,
    enum: [
      'PATIENT',
      'CONSULTATION',
      'EXAMEN',
      'ORDONNANCE',
      'DOSSIER_MEDICAL',
      'ACTE_CHIRURGICAL',
      'USER',
      'STAFF',
      'HOSPITALIZATION',
      'HOSPITALIZATION_FOLLOWUP',
      'WAITING_QUEUE',
      'MEDICAMENT',
      'STOCK',
      'ENTREE_STOCK',
      'SORTIE_STOCK',
      'DISPENSATION',
      'INVENTAIRE',
      'FACTURE',
      'PAIEMENT',
      'REMISE',
      'TARIF',
      'ASSURANCE',
      'SYSTEM',
    ],
  })
  @ApiQuery({ name: 'resourceId', required: false, type: Number })
  @ApiQuery({ name: 'success', required: false, type: Boolean })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getLogs(
    @GetMembership() membership: StaffMembership,
    @Query('membershipId') membershipId?: string,
    @Query('module') module?: string,
    @Query('userId') requestedUserId?: number,
    @Query('action') action?: string,
    @Query('resourceType') resourceType?: string,
    @Query('resourceId') resourceId?: number,
    @Query('success') success?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    // ✅ Isolation tenant stricte: toujours limiter aux logs de la structure courante
    const structureUserId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );

    if (requestedUserId !== undefined) {
      this.logger.warn(
        `userId query param ignoré pour isolation tenant (requested=${requestedUserId}, enforced=${structureUserId})`,
      );
    }

    const filters: any = {
      membershipId: membershipId ? membershipId : undefined,
      module: module ? module.trim() : undefined,
      // userId query ignoré volontairement pour empêcher l'escalade cross-tenant
      userId: structureUserId,
      action: action ? (action as AuditAction) : undefined,
      resourceType: resourceType
        ? (resourceType as AuditResourceType)
        : undefined,
      resourceId: resourceId ? Number(resourceId) : undefined,
      success: success !== undefined ? success === 'true' : undefined,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      search: search || undefined,
    };

    // Nettoyer les filtres undefined
    Object.keys(filters).forEach((key) => {
      if (filters[key] === undefined) {
        delete filters[key];
      }
    });

    // ✅ HAUTE #2: Pagination avec limite max
    const maxLimit = 100;
    const safeLimit = Math.min(Number(limit) || 50, maxLimit);
    const safePage = Math.max(Number(page) || 1, 1);

    // ✅ HAUTE #3: Utiliser logger structuré
    this.logger.debug(`getLogs called`, {
      filters,
      page: safePage,
      limit: safeLimit,
    });

    const { data, total } = await this.auditService.getAuditLogs(
      filters,
      safePage,
      safeLimit,
    );

    // ✅ HAUTE #3: Logger structuré
    this.logger.debug(`getLogs result`, {
      total,
      returned: data.length,
      page: safePage,
      limit: safeLimit,
    });

    // Retourner directement les données - le ResponseTransformInterceptor les enveloppera
    return {
      items: data,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  // ============================================================
  // 🖥️ AUDIT TECHNIQUE (rédigé) — réservé Informatique IT / admin
  // ============================================================

  @Get('logs/technical')
  @RequiredRoles(...AUDIT_TECHNICAL_READ_ROLES)
  @SkipAudit()
  @ApiOperation({
    summary: "Journal d'audit technique (rédigé)",
    description:
      "Vue technique pour l'IT : qui/quand/action/endpoint, SANS PHI ni montants. " +
      'Les valeurs avant/après et identifiants sensibles sont masqués.',
  })
  @ApiQuery({ name: 'action', required: false, type: String })
  @ApiQuery({ name: 'success', required: false, type: Boolean })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getTechnicalLogs(
    @GetMembership() membership: StaffMembership,
    @Query('action') action?: string,
    @Query('success') success?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    const structureUserId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );

    const filters: any = {
      userId: structureUserId,
      action: action ? (action as AuditAction) : undefined,
      success: success !== undefined ? success === 'true' : undefined,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    };
    Object.keys(filters).forEach((key) => {
      if (filters[key] === undefined) delete filters[key];
    });

    const safeLimit = Math.min(Number(limit) || 50, 100);
    const safePage = Math.max(Number(page) || 1, 1);

    const { data, total } = await this.auditService.getAuditLogs(
      filters,
      safePage,
      safeLimit,
    );

    return {
      items: this.redactForTechnical(data),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      redacted: true,
    };
  }

  private static readonly TECHNICAL_SENSITIVE_RESOURCES = new Set([
    'PATIENT',
    'CONSULTATION',
    'EXAMEN',
    'ORDONNANCE',
    'DOSSIER_MEDICAL',
    'ACTE_CHIRURGICAL',
    'HOSPITALIZATION',
    'HOSPITALIZATION_FOLLOWUP',
    'DISPENSATION',
    'MEDICAMENT',
    'STOCK',
    'ENTREE_STOCK',
    'SORTIE_STOCK',
    'INVENTAIRE',
    'FACTURE',
    'PAIEMENT',
    'REMISE',
    'TARIF',
    'ASSURANCE',
  ]);

  private static readonly SENSITIVE_METADATA_KEY =
    /password|token|secret|refresh|montant|prix|amount|marge|co[uû]t|diagnostic|observation|note|patient|telephone|phone|email|adresse/i;

  /** Projection IT : jamais de valeurs avant/après ni de données PHI/financières. */
  private redactForTechnical(items: any[]): any[] {
    return (items ?? []).map((log) => {
      const isSensitive = AuditController.TECHNICAL_SENSITIVE_RESOURCES.has(
        log.resourceType,
      );
      const safeMetadata: Record<string, any> = {};
      if (log.metadata && typeof log.metadata === 'object') {
        for (const [key, value] of Object.entries(log.metadata)) {
          if (AuditController.SENSITIVE_METADATA_KEY.test(key)) continue;
          safeMetadata[key] = value;
        }
      }
      return {
        id: log.id,
        action: log.action,
        resourceType: log.resourceType,
        module: log.module,
        endpoint: log.endpoint,
        httpMethod: log.httpMethod,
        success: log.success,
        containsSensitiveData: log.containsSensitiveData,
        identityId: log.identityId, // acteur (enquête technique)
        membershipId: log.membershipId,
        createdAt: log.createdAt,
        resourceId: isSensitive ? null : log.resourceId,
        metadata: safeMetadata,
        // oldValues/newValues volontairement omis
      };
    });
  }

  @Get('actions-personnelles')
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @SkipAudit() // Skip audit pour éviter les boucles infinies
  @ApiOperation({
    summary: "Récupérer les actions personnelles d'un staff",
    description: "Retourne les logs d'audit pour le staff connecté",
  })
  @ApiQuery({
    name: 'resourceType',
    required: false,
    enum: [
      'PATIENT',
      'CONSULTATION',
      'EXAMEN',
      'ORDONNANCE',
      'DOSSIER_MEDICAL',
      'ACTE_CHIRURGICAL',
      'USER',
      'STAFF',
      'HOSPITALIZATION',
      'HOSPITALIZATION_FOLLOWUP',
      'WAITING_QUEUE',
      'MEDICAMENT',
      'STOCK',
      'ENTREE_STOCK',
      'SORTIE_STOCK',
      'DISPENSATION',
      'INVENTAIRE',
      'FACTURE',
      'PAIEMENT',
      'REMISE',
      'TARIF',
      'ASSURANCE',
      'SYSTEM',
    ],
  })
  @ApiQuery({
    name: 'action',
    required: false,
    enum: [
      'CREATE',
      'READ',
      'UPDATE',
      'DELETE',
      'LOGIN',
      'LOGOUT',
      'EXPORT',
      'VALIDATE',
      'TRANSFER',
    ],
  })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'module', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getActionsPersonnelles(
    @GetMembership() membership: StaffMembership,
    @Query('resourceType') resourceType?: string,
    @Query('action') action?: string,
    @Query('module') module?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const filters: any = {
      membershipId: membership.id,
      module: module ? module.trim() : undefined,
      userId,
      action: action ? (action as AuditAction) : undefined,
      resourceType: resourceType
        ? (resourceType as AuditResourceType)
        : undefined,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
    };

    // Nettoyer les filtres undefined
    Object.keys(filters).forEach((key) => {
      if (filters[key] === undefined) {
        delete filters[key];
      }
    });

    // ✅ HAUTE #2: Pagination avec limite max
    const maxLimit = 100;
    const safeLimit = Math.min(Number(limit) || 50, maxLimit);
    const safePage = Math.max(Number(page) || 1, 1);

    const { data, total } = await this.auditService.getAuditLogs(
      filters,
      safePage,
      safeLimit,
    );

    // ✅ HAUTE #3: Utiliser logger structuré au lieu de console.log
    this.logger.debug(
      `getActionsPersonnelles - Found ${total} logs, returning ${data.length} items`,
      {
        filters,
        page: safePage,
        limit: safeLimit,
      },
    );

    // Retourner directement les données - le ResponseTransformInterceptor les enveloppera
    return {
      items: data,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    };
  }

  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec les services d'audit
   */
}
