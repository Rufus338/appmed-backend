import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
  ADMIN_ONLY_ROLES,
  RESEARCH_APPROVE_ROLES,
  RESEARCH_CREATE_ROLES,
  RESEARCH_EXPORT_ROLES,
  RESEARCH_RUN_ROLES,
} from '../../staff/permissions/role-groups';
import { getAccessibleDepartmentIds } from '../../staff/utils/department-access.util';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { ResearchStudyService, ResearchScope } from '../services/research-study.service';
import { PatientResearchConsentService } from '../services/patient-research-consent.service';
import { CreateResearchStudyDto } from '../dto/create-research-study.dto';
import { UpdateResearchStudyDto } from '../dto/update-research-study.dto';
import { RejectResearchStudyDto } from '../dto/reject-research-study.dto';
import { CreateResearchExportDto } from '../dto/create-research-export.dto';
import { ResearchStudyStatus } from '../enums/research.enums';

@ApiTags('Recherche')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('research')
export class ResearchController {
  constructor(
    private readonly studyService: ResearchStudyService,
    private readonly consentService: PatientResearchConsentService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Post('studies')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer une étude (brouillon) dans l’hôpital courant' })
  async create(
    @Body() dto: CreateResearchStudyDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const study = await this.studyService.create(dto, scope);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.RESEARCH_STUDY,
      resourceId: study.id,
      endpoint: '/api/research/studies',
      httpMethod: 'POST',
      newValues: { title: study.title, status: study.status },
      success: true,
    });

    return study;
  }

  @Get('studies')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Lister les études de l’hôpital courant' })
  async list(
    @Query('page') page: string | undefined,
    @Query('limit') limit: string | undefined,
    @Query('status') status: string | undefined,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const parsedStatus = Object.values(ResearchStudyStatus).includes(
      status as ResearchStudyStatus,
    )
      ? (status as ResearchStudyStatus)
      : undefined;
    return this.studyService.list(scope, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      status: parsedStatus,
    });
  }

  @Get('access-log/verify')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: 'Vérifier l’intégrité de la chaîne d’accès recherche' })
  async verifyAccessLog(@GetMembership() membership: StaffMembership) {
    const scope = await this.resolveScope(membership);
    return this.studyService.verifyAccessChain(scope.tenantId);
  }

  @Get('exports/:exportId/download')
  @RequiredRoles(...RESEARCH_EXPORT_ROLES)
  @ApiOperation({ summary: 'Télécharger un export d’étude (agrégé, tracé)' })
  async downloadExport(
    @Param('exportId') exportId: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const file = await this.studyService.downloadExport(exportId, scope);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.EXPORT,
      resourceType: AuditResourceType.RESEARCH_EXPORT,
      resourceId: exportId,
      endpoint: `/api/research/exports/${exportId}/download`,
      httpMethod: 'GET',
      metadata: { filename: file.filename },
      success: true,
    });

    return { ...file, mimeType: 'text/csv' };
  }

  @Get('studies/:id')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Détail d’une étude (runs et exports)' })
  async findOne(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.findOneDetailed(id, scope);
  }

  @Patch('studies/:id')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Modifier une étude en brouillon' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateResearchStudyDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.update(id, dto, scope);
  }

  @Post('studies/:id/submit')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Soumettre l’étude pour approbation' })
  async submit(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.submit(id, scope);
  }

  @Post('studies/:id/approve')
  @RequiredRoles(...RESEARCH_APPROVE_ROLES)
  @ApiOperation({ summary: 'Approuver une étude soumise (séparation des tâches)' })
  async approve(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const study = await this.studyService.approve(id, scope);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.RESEARCH_STUDY,
      resourceId: study.id,
      endpoint: `/api/research/studies/${id}/approve`,
      httpMethod: 'POST',
      newValues: { status: study.status },
      success: true,
    });

    return study;
  }

  @Post('studies/:id/reject')
  @RequiredRoles(...RESEARCH_APPROVE_ROLES)
  @ApiOperation({ summary: 'Refuser une étude soumise' })
  async reject(
    @Param('id') id: string,
    @Body() dto: RejectResearchStudyDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.reject(id, scope, dto.reason);
  }

  @Post('studies/:id/activate')
  @RequiredRoles(...RESEARCH_APPROVE_ROLES)
  @ApiOperation({ summary: 'Activer une étude approuvée' })
  async activate(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.activate(id, scope);
  }

  @Post('studies/:id/run')
  @RequiredRoles(...RESEARCH_RUN_ROLES)
  @ApiOperation({ summary: 'Exécuter la spec figée de l’étude' })
  async run(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const run = await this.studyService.run(id, scope);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.READ,
      resourceType: AuditResourceType.RESEARCH_RUN,
      resourceId: run.id,
      endpoint: `/api/research/studies/${id}/run`,
      httpMethod: 'POST',
      metadata: {
        studyId: id,
        status: run.status,
        cohortSize: run.cohortSize,
        specHash: run.specHash,
      },
      success: run.status === 'COMPLETED',
    });

    return run;
  }

  @Get('studies/:id/runs')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Historique des exécutions' })
  async listRuns(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.listRuns(id, scope);
  }

  @Get('studies/:id/consent-coverage')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({
    summary:
      'Couverture des consentements de l’étude (comptages, aucune identité)',
  })
  async consentCoverage(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    // Vérifie l'appartenance de l'étude (404 pour un autre hôpital).
    await this.studyService.findOne(id, scope);
    const coverage = await this.consentService.getCoverage(scope.tenantId, id);
    this.consentService.logCoverage(coverage);
    return coverage;
  }

  @Post('studies/:id/export')
  @RequiredRoles(...RESEARCH_EXPORT_ROLES)
  @ApiOperation({ summary: 'Générer un export agrégé (pseudonymisation simple)' })
  async createExport(
    @Param('id') id: string,
    @Body() dto: CreateResearchExportDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    const exportRow = await this.studyService.createExport(id, dto, scope);

    await this.auditService.logAsync({
      userId: scope.tenantId,
      membershipId: membership.id,
      action: AuditAction.EXPORT,
      resourceType: AuditResourceType.RESEARCH_EXPORT,
      resourceId: exportRow.id,
      endpoint: `/api/research/studies/${id}/export`,
      httpMethod: 'POST',
      metadata: {
        level: exportRow.level,
        status: exportRow.status,
        rowCount: exportRow.rowCount,
      },
      success: exportRow.status === 'COMPLETED',
    });

    return exportRow;
  }

  @Get('studies/:id/exports')
  @RequiredRoles(...RESEARCH_EXPORT_ROLES)
  @ApiOperation({ summary: 'Lister les exports d’une étude' })
  async listExports(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.listExports(id, scope);
  }

  @Post('studies/:id/close')
  @RequiredRoles(...RESEARCH_CREATE_ROLES)
  @ApiOperation({ summary: 'Clôturer une étude active' })
  async close(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.close(id, scope);
  }

  @Post('studies/:id/revoke')
  @RequiredRoles(...RESEARCH_APPROVE_ROLES)
  @ApiOperation({ summary: 'Révoquer une étude (fin de vie)' })
  async revoke(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const scope = await this.resolveScope(membership);
    return this.studyService.revoke(id, scope);
  }

  /** JWT/session → membership → structureId → tenantId + périmètre services. */
  private async resolveScope(membership: StaffMembership): Promise<ResearchScope> {
    const tenantId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return {
      tenantId,
      membershipId: membership.id,
      allowedDepartmentIds: getAccessibleDepartmentIds(membership),
    };
  }
}
