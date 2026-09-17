import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import {
  CLINICAL_READ_ROLES,
  CLINICAL_WRITE_ROLES,
  SENIOR_MEDICAL_ROLES,
} from '../../staff/permissions/role-groups';
import { AuditService } from '../../audit/audit.service';
import { AuditAction, AuditResourceType } from '../../audit/audit.entity';
import { PatientResearchConsentService } from '../services/patient-research-consent.service';
import {
  RecordResearchConsentDto,
  WithdrawResearchConsentDto,
} from '../dto/record-research-consent.dto';

@ApiTags('Recherche — consentement patient')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller()
export class PatientResearchConsentController {
  constructor(
    private readonly consentService: PatientResearchConsentService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get('patients/:patientId/research-consent')
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({
    summary: 'Historique des consentements recherche d’un patient',
  })
  async findByPatient(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    return this.consentService.findByPatient(tenantId, patientId);
  }

  @Post('patients/:patientId/research-consent')
  @RequiredRoles(...CLINICAL_WRITE_ROLES)
  @ApiOperation({
    summary:
      'Enregistrer un consentement ou un refus (le patient reste maître de sa décision)',
  })
  async record(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Body() dto: RecordResearchConsentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const consent = await this.consentService.record(
      tenantId,
      patientId,
      dto,
      membership.id,
    );

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.RESEARCH_STUDY,
      resourceId: consent.id,
      endpoint: `/api/patients/${patientId}/research-consent`,
      httpMethod: 'POST',
      newValues: {
        patientId,
        status: consent.status,
        scope: consent.scope,
        studyId: consent.studyId,
        consentVersion: consent.consentVersion,
      },
      success: true,
    });

    return consent;
  }

  @Post('research-consents/:consentId/withdraw')
  @RequiredRoles(...SENIOR_MEDICAL_ROLES)
  @ApiOperation({ summary: 'Retirer un consentement (effet immédiat sur les runs)' })
  async withdraw(
    @Param('consentId') consentId: string,
    @Body() dto: WithdrawResearchConsentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const consent = await this.consentService.withdraw(
      tenantId,
      consentId,
      dto.reason,
    );

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.RESEARCH_STUDY,
      resourceId: consentId,
      endpoint: `/api/research-consents/${consentId}/withdraw`,
      httpMethod: 'POST',
      newValues: { status: consent.status, reason: dto.reason },
      success: true,
    });

    return consent;
  }

  private async resolveTenantId(membership: StaffMembership): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(membership.structureId);
  }
}
