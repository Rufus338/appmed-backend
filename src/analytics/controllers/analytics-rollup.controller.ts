import { Body, Controller, Get, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { IsArray, IsBoolean, IsISO8601, IsOptional } from 'class-validator';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { ANALYTICS_GLOBAL_ROLES } from '../../staff/permissions/role-groups';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { AnalyticsRollupService } from '../services/analytics-rollup.service';
import { AnalyticsScope } from '../services/analytics-query.service';
import { AnalyticsMetric } from '../dto/analytics-query.dto';
import { AnalyticsRollupDimensionType } from '../entities/analytics-daily-metric.entity';

class RebuildRollupsDto {
  @ApiPropertyOptional({ description: 'Début de fenêtre (ISO 8601)' })
  @IsISO8601()
  from!: string;

  @ApiPropertyOptional({ description: 'Fin de fenêtre exclue (ISO 8601)' })
  @IsISO8601()
  to!: string;

  @ApiPropertyOptional({ enum: AnalyticsRollupDimensionType, isArray: true })
  @IsOptional()
  @IsArray()
  dimensionTypes?: AnalyticsRollupDimensionType[];

  @ApiPropertyOptional({ enum: AnalyticsMetric, isArray: true })
  @IsOptional()
  @IsArray()
  metrics?: AnalyticsMetric[];

  @ApiPropertyOptional({ description: 'Traiter tous les hôpitaux (défaut : le vôtre)' })
  @IsOptional()
  @IsBoolean()
  allTenants?: boolean;
}

@ApiTags('Analytique — palier performance')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('analytics/rollups')
export class AnalyticsRollupController {
  constructor(
    private readonly rollupService: AnalyticsRollupService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('status')
  @RequiredRoles(...ANALYTICS_GLOBAL_ROLES)
  @ApiOperation({ summary: 'État des rollups pour l’hôpital courant' })
  async status(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.rollupService.getStatus(scope);
  }

  @Post('rebuild')
  @RequiredRoles(...ANALYTICS_GLOBAL_ROLES)
  @ApiOperation({
    summary:
      'Reconstruire une fenêtre de rollups (jamais tout l’historique par accident)',
  })
  async rebuild(
    @Body() dto: RebuildRollupsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const result = await this.rollupService.rebuild({
      tenantId: dto.allTenants ? undefined : scope.tenantId,
      from: dto.from,
      to: dto.to,
      dimensionTypes: dto.dimensionTypes,
      metrics: dto.metrics,
    });

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.ANALYTICS_QUERY,
      resourceId: 'rollups-rebuild',
      endpoint: '/api/analytics/rollups/rebuild',
      httpMethod: 'POST',
      metadata: { ...result, allTenants: dto.allTenants ?? false },
      success: true,
    });

    return result;
  }

  @Post('refresh-materialized-views')
  @RequiredRoles(...ANALYTICS_GLOBAL_ROLES)
  @ApiOperation({ summary: 'Rafraîchir les vues matérialisées (palier 3)' })
  async refreshMaterializedViews(
    @Body() body: { concurrently?: boolean },
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const result = await this.rollupService.refreshMaterializedViews(
      body?.concurrently ?? true,
    );

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.ANALYTICS_QUERY,
      resourceId: 'materialized-views-refresh',
      endpoint: '/api/analytics/rollups/refresh-materialized-views',
      httpMethod: 'POST',
      metadata: { ...result },
      success: true,
    });

    return result;
  }

  private async resolveScope(membership: StaffMembership): Promise<AnalyticsScope> {
    const tenantId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return {
      tenantId,
      allowedDepartmentIds: getAccessibleDepartmentIds(membership),
    };
  }
}
