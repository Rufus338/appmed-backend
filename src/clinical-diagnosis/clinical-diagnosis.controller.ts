import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  ADMIN_ONLY_ROLES,
  CLINICAL_READ_ROLES,
  DIAGNOSIS_REVIEW_ROLES,
  SENIOR_MEDICAL_ROLES,
} from '../staff/permissions/role-groups';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { ClinicalDiagnosisService } from './clinical-diagnosis.service';
import { ClinicalDiagnosisBackfillService } from './clinical-diagnosis-backfill.service';
import { QueryClinicalDiagnosesDto } from './dto/query-clinical-diagnoses.dto';
import { ReviewQueueDto } from './dto/review-queue.dto';
import { MapDiagnosisDto } from './dto/map-diagnosis.dto';
import { UpdateDiagnosisStatusDto } from './dto/update-diagnosis-status.dto';
import { BackfillDiagnosesDto } from './dto/backfill-diagnoses.dto';

@ApiTags('Diagnostics cliniques normalisés')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('clinical-diagnoses')
export class ClinicalDiagnosisController {
  constructor(
    private readonly service: ClinicalDiagnosisService,
    private readonly backfillService: ClinicalDiagnosisBackfillService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({ summary: "Diagnostics courants d'une rencontre ou d'un séjour" })
  async find(
    @Query() query: QueryClinicalDiagnosesDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);

    if (query.hospitalizationId) {
      return this.service.findForHospitalization(
        tenantId,
        query.hospitalizationId,
      );
    }
    if (query.encounterType && query.encounterId) {
      return this.service.findForEncounter(
        tenantId,
        query.encounterType,
        query.encounterId,
      );
    }
    throw new BadRequestException(
      'Précisez `hospitalizationId` ou le couple `encounterType` + `encounterId`',
    );
  }

  @Get('review')
  @RequiredRoles(...DIAGNOSIS_REVIEW_ROLES)
  @ApiOperation({ summary: 'File de revue des correspondances à valider' })
  async review(
    @Query() query: ReviewQueueDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    return this.service.findReviewQueue(
      tenantId,
      query.status,
      query.page,
      query.limit,
    );
  }

  @Get('backfill/:runId')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({ summary: "Statut agrégé d'un lot de backfill" })
  async backfillStatus(@Param('runId') runId: string) {
    return this.backfillService.getRunSummary(runId);
  }

  @Post('backfill')
  @RequiredRoles(...ADMIN_ONLY_ROLES)
  @ApiOperation({
    summary:
      'Backfill non destructif des diagnostics historiques (dry-run par défaut)',
  })
  async backfill(
    @Body() dto: BackfillDiagnosesDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const report = await this.backfillService.run({
      source: dto.source,
      tenantId,
      batchSize: dto.batchSize,
      dryRun: dto.dryRun ?? true,
    });

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: report.dryRun ? AuditAction.READ : AuditAction.CREATE,
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: report.runId,
      endpoint: '/api/clinical-diagnoses/backfill',
      httpMethod: 'POST',
      metadata: { ...report },
      success: true,
    });

    return report;
  }

  @Patch(':id/map')
  @RequiredRoles(...DIAGNOSIS_REVIEW_ROLES)
  @ApiOperation({ summary: 'Valider la correspondance vers le référentiel' })
  async map(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MapDiagnosisDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const updated = await this.service.mapToDictionary(
      id,
      dto.dictionaryId,
      tenantId,
    );

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: id,
      endpoint: `/api/clinical-diagnoses/${id}/map`,
      httpMethod: 'PATCH',
      newValues: {
        dictionaryId: updated.dictionaryId,
        cim10Code: updated.cim10Code,
      },
      success: true,
    });

    return updated;
  }

  @Patch(':id/status')
  @RequiredRoles(...SENIOR_MEDICAL_ROLES)
  @ApiOperation({ summary: "Mettre à jour l'état clinique d'un diagnostic" })
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateDiagnosisStatusDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const updated = await this.service.updateClinicalStatus(
      id,
      tenantId,
      dto.clinicalStatus,
    );

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.CLINICAL_CATALOG,
      resourceId: id,
      endpoint: `/api/clinical-diagnoses/${id}/status`,
      httpMethod: 'PATCH',
      newValues: { clinicalStatus: updated.clinicalStatus },
      success: true,
    });

    return updated;
  }

  private async resolveTenantId(membership: StaffMembership): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(membership.structureId);
  }
}
