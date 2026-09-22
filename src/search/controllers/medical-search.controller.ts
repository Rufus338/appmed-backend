import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { ANALYTICS_DEPARTMENT_ROLES } from '../../staff/permissions/role-groups';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import { MedicalSearchDto } from '../dto/medical-search.dto';
import {
  MedicalSearchService,
  SearchScope,
} from '../services/medical-search.service';

@ApiTags('Recherche & Analyse')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('search')
export class MedicalSearchController {
  constructor(
    private readonly searchService: MedicalSearchService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('facets')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({
    summary: 'Facettes de recherche (services, tranches d’âge, contextes)',
  })
  async facets(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.searchService.facets(scope);
  }

  @Post('consultations')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({
    summary:
      'Recherche multicritère (comptages, répartitions, tops) — corps JSON',
  })
  async searchConsultations(
    @Body() dto: MedicalSearchDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.searchService.search(scope, dto);
  }

  /**
   * Même recherche en `GET` : pratique pour tester depuis un navigateur ou
   * Swagger sans construire de corps JSON. Les tableaux s'écrivent en liste
   * séparée par des virgules (`complaints=fievre,toux`).
   */
  @Get('consultations')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Recherche multicritère (paramètres de requête)' })
  async searchConsultationsGet(
    @Query() dto: MedicalSearchDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.searchService.search(scope, dto);
  }

  @Post('consultations/patients')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({
    summary:
      'Patients correspondant aux critères (identifiants anonymisés : Patient N°<id>)',
  })
  async searchPatients(
    @Body() dto: MedicalSearchDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.searchService.listPatients(scope, dto);
  }

  @Get('consultations/patients')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({ summary: 'Patients correspondant aux critères (GET)' })
  async searchPatientsGet(
    @Query() dto: MedicalSearchDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.searchService.listPatients(scope, dto);
  }

  /** JWT/session → membership → structureId → tenantId + périmètre services. */
  private async resolveScope(membership: StaffMembership): Promise<SearchScope> {
    const tenantId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return {
      tenantId,
      allowedDepartmentIds: getAccessibleDepartmentIds(membership),
    };
  }
}
