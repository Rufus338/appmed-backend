import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import {
  ANALYTICS_DEPARTMENT_ROLES,
  ANALYTICS_EXPORT_ROLES,
  ANALYTICS_GLOBAL_ROLES,
  ANALYTICS_LAB_ROLES,
  ANALYTICS_PHARMACY_ROLES,
} from '../../staff/permissions/role-groups';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import {
  AnalyticsDimension,
  AnalyticsQueryDto,
} from '../dto/analytics-query.dto';
import { AnalyticsExportDto } from '../dto/analytics-export.dto';
import {
  AnalyticsQueryService,
  AnalyticsScope,
} from '../services/analytics-query.service';
import { AnalyticsCacheService } from '../services/analytics-cache.service';
import { AnalyticsExportService } from '../services/analytics-export.service';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';

@ApiTags('Analytique')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly queryService: AnalyticsQueryService,
    private readonly cacheService: AnalyticsCacheService,
    private readonly exportService: AnalyticsExportService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('kpi')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Indicateurs clés (KPI) de l’hôpital courant' })
  async kpi(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, false, () =>
      this.queryService.getKpi(scope, spec),
    );
  }

  @Get('distributions')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Répartition selon une dimension' })
  async distributions(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getDistribution(scope, spec),
    );
  }

  @Get('distributions/:dimension')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Répartition (forme REST)' })
  async distributionByDimension(
    @Param('dimension') dimension: string,
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    if (!Object.values(AnalyticsDimension).includes(dimension as AnalyticsDimension)) {
      throw new BadRequestException('Dimension inconnue');
    }
    spec.dimension = dimension as AnalyticsDimension;
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getDistribution(scope, spec),
    );
  }

  @Get('crosstab')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Table de contingence (diagnostic × dimension)' })
  async crosstab(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getCrosstab(scope, spec),
    );
  }

  @Get('timeseries')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Série temporelle d’une métrique' })
  async timeseries(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, false, () =>
      this.queryService.getTimeseries(scope, spec),
    );
  }

  @Get('timeseries/diagnosis')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Série temporelle des diagnostics exploitables' })
  async diagnosisTimeseries(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    // Pas de cache partagé : la route a sa propre sémantique de filtre.
    return this.queryService.getDiagnosisTimeseries(scope, spec);
  }

  @Get('pharmacy/top')
  @RequiredRoles(...ANALYTICS_PHARMACY_ROLES)
  @ApiOperation({ summary: 'Top DCI / médicaments / classes ATC' })
  async pharmacyTop(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getPharmacyTop(scope, spec),
    );
  }

  @Get('lab/turnaround')
  @RequiredRoles(...ANALYTICS_LAB_ROLES)
  @ApiOperation({ summary: 'Délais de rendu et taux d’anomalie par examen' })
  async labTurnaround(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getLabTurnaround(scope, spec),
    );
  }

  @Get('hospitalization/los')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Durée de séjour, mortalité et transferts par service' })
  async hospitalizationLos(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getHospitalizationLos(scope, spec),
    );
  }

  @Get('department-month-heatmap')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({
    summary: 'Activité service × mois (vue matérialisée si activée)',
  })
  async departmentMonthHeatmap(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getDepartmentMonthHeatmap(scope, spec),
    );
  }

  @Get('patients/recency')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Nouveaux vs récurrents et démographie' })
  async patientRecency(
    @Query() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.cached(scope, spec, true, () =>
      this.queryService.getPatientRecency(scope, spec),
    );
  }

  @Get('periods')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Bornes temporelles des données disponibles' })
  async periods(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.queryService.getPeriods(scope);
  }

  @Get('data-coverage')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({
    summary:
      'Enregistrements chiffrés donc exclus des statistiques (transparence)',
  })
  async dataCoverage(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.queryService.getDataCoverage(scope);
  }

  @Post('query')
  @RequiredRoles(...ANALYTICS_GLOBAL_ROLES)
  @ApiOperation({
    summary: 'Requête analytique générique (scope injecté serveur)',
  })
  async query(
    @Body() spec: AnalyticsQueryDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    this.stripCohortFilter(spec);
    if (spec.dimensionB) {
      return this.cached(scope, spec, true, () =>
        this.queryService.getCrosstab(scope, spec),
      );
    }
    if (spec.dimension) {
      return this.cached(scope, spec, true, () =>
        this.queryService.getDistribution(scope, spec),
      );
    }
    return this.queryService.getKpi(scope, spec);
  }

  @Post('cache/invalidate')
  @RequiredRoles(...ANALYTICS_GLOBAL_ROLES)
  @ApiOperation({ summary: 'Invalider le cache analytique de l’hôpital courant' })
  async invalidateCache(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return { invalidated: this.cacheService.invalidateTenant(scope.tenantId) };
  }

  @Post('export')
  @RequiredRoles(...ANALYTICS_EXPORT_ROLES)
  @ApiOperation({ summary: 'Créer un export CSV agrégé (k-anonymat appliqué)' })
  async createExport(
    @Body() dto: AnalyticsExportDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    this.stripCohortFilter(dto);
    const job = await this.exportService.createExport(scope, dto);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.EXPORT,
      resourceType: AuditResourceType.ANALYTICS_EXPORT,
      resourceId: job.id,
      endpoint: '/api/analytics/export',
      httpMethod: 'POST',
      metadata: {
        kind: job.kind,
        status: job.status,
        rowCount: job.rowCount,
        suppressedCellCount: job.suppressedCellCount,
        minCellSize: dto.minCellSize ?? 5,
      },
      success: job.status === 'COMPLETED',
    });

    return job;
  }

  @Get('export/:jobId')
  @RequiredRoles(...ANALYTICS_EXPORT_ROLES)
  @ApiOperation({ summary: 'Statut d’un export analytique' })
  async exportStatus(
    @Param('jobId') jobId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.exportService.getJob(scope, jobId);
  }

  @Get('export/:jobId/download')
  @RequiredRoles(...ANALYTICS_EXPORT_ROLES)
  @ApiOperation({ summary: 'Télécharger le contenu CSV d’un export' })
  async exportDownload(
    @Param('jobId') jobId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const file = this.exportService.download(scope, jobId);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.EXPORT,
      resourceType: AuditResourceType.ANALYTICS_EXPORT,
      resourceId: jobId,
      endpoint: `/api/analytics/export/${jobId}/download`,
      httpMethod: 'GET',
      metadata: { filename: file.filename },
      success: true,
    });

    return { ...file, mimeType: 'text/csv' };
  }

  /**
   * Résolution du scope côté serveur :
   * JWT/session → membership → structureId → tenantId → départements autorisés.
   * Aucun `tenantId` n'est jamais lu du corps ou de la query.
   */
  private async resolveScope(membership: StaffMembership): Promise<AnalyticsScope> {
    const tenantId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return {
      tenantId,
      allowedDepartmentIds: getAccessibleDepartmentIds(membership),
    };
  }

  private async cached<T>(
    scope: AnalyticsScope,
    spec: AnalyticsQueryDto,
    detail: boolean,
    loader: () => Promise<T>,
  ): Promise<T> {
    // 🔒 Défense en profondeur : la cohorte consentie (usage interne Recherche)
    // n'est jamais pilotable par une requête HTTP. On nettoie l'objet reçu, qui
    // est aussi celui capturé par le loader.
    this.stripCohortFilter(spec);
    const key = this.cacheService.buildKey(scope.tenantId, spec, detail);
    const cachedValue = this.cacheService.get<T>(key);
    if (cachedValue !== null) {
      return cachedValue;
    }
    const value = await loader();
    this.cacheService.set(key, value, detail);
    return value;
  }

  /** Supprime le filtre de cohorte interne d'une requête HTTP entrante. */
  private stripCohortFilter(spec: AnalyticsQueryDto | undefined): void {
    if (spec && Object.prototype.hasOwnProperty.call(spec, 'patientIds')) {
      delete (spec as { patientIds?: number[] }).patientIds;
    }
  }
}
