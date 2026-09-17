import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import {
  ANALYTICS_DEPARTMENT_ROLES,
  ANALYTICS_LAB_ROLES,
  ANALYTICS_PHARMACY_ROLES,
  DIAGNOSIS_CATALOG_READ_ROLES,
} from '../../staff/permissions/role-groups';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import { AnalyticsCatalogService } from '../services/analytics-catalog.service';
import { AnalyticsQueryService, AnalyticsScope } from '../services/analytics-query.service';

@ApiTags('Analytique — catalogue de dimensions')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('analytics/catalog')
export class AnalyticsCatalogController {
  constructor(
    private readonly catalogService: AnalyticsCatalogService,
    private readonly queryService: AnalyticsQueryService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('departments')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Services ayant une activité pour l’hôpital courant' })
  async departments(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.catalogService.listDepartments(scope);
  }

  @Get('diagnoses')
  @RequiredRoles(...DIAGNOSIS_CATALOG_READ_ROLES)
  @ApiOperation({ summary: 'Référentiel diagnostique pour autocomplétion' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'limit', required: false })
  async diagnoses(
    @Query('q') q: string | undefined,
    @Query('limit') limit: string | undefined,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const parsedLimit = limit ? Number(limit) : 20;
    return this.catalogService.searchDiagnoses(
      scope,
      q,
      Number.isFinite(parsedLimit) ? parsedLimit : 20,
    );
  }

  @Get('practitioners')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Praticiens ayant une activité dans le périmètre' })
  async practitioners(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.queryService.listPractitioners(scope);
  }

  @Get('medicaments')
  @RequiredRoles(...ANALYTICS_PHARMACY_ROLES)
  @ApiOperation({ summary: 'Médicaments prescrits dans le périmètre' })
  async medicaments(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.queryService.listMedicaments(scope);
  }

  @Get('exams')
  @RequiredRoles(...ANALYTICS_LAB_ROLES)
  @ApiOperation({ summary: 'Natures d’examen du périmètre' })
  async exams(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.queryService.listExamNatures(scope);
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
