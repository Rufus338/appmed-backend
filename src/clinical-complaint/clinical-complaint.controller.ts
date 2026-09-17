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
  CLINICAL_READ_ROLES,
  CLINICAL_WRITE_ROLES,
  DIAGNOSIS_REVIEW_ROLES,
} from '../staff/permissions/role-groups';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { ClinicalComplaintService } from './clinical-complaint.service';
import { ComplaintInputDto } from './dto/complaint-input.dto';
import { ComplaintMappingStatus } from './enums/clinical-complaint.enums';
import { DiagnosisEncounterType } from '../clinical-diagnosis/enums/clinical-diagnosis.enums';
import { IsEnum, IsInt, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { MapDiagnosisDto } from '../clinical-diagnosis/dto/map-diagnosis.dto';

class CreateComplaintDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  patientId!: number;

  @ApiProperty({ enum: DiagnosisEncounterType })
  @IsEnum(DiagnosisEncounterType)
  encounterType!: DiagnosisEncounterType;

  @ApiProperty()
  @IsInt()
  @Min(1)
  encounterId!: number;

  @ApiProperty({ type: ComplaintInputDto })
  @ValidateNested()
  @Type(() => ComplaintInputDto)
  complaint!: ComplaintInputDto;
}

@ApiTags('Plaintes cliniques normalisées')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('clinical-complaints')
export class ClinicalComplaintController {
  constructor(
    private readonly service: ClinicalComplaintService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly auditService: AuditService,
  ) {}

  @Get()
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({ summary: "Plaintes/symptômes/signes d'une rencontre" })
  async find(
    @Query('encounterType') encounterType: DiagnosisEncounterType,
    @Query('encounterId', ParseIntPipe) encounterId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    if (!encounterType || !encounterId) {
      throw new BadRequestException('`encounterType` et `encounterId` sont requis');
    }
    const tenantId = await this.resolveTenantId(membership);
    return this.service.findForEncounter(tenantId, encounterType, encounterId);
  }

  @Get('review')
  @RequiredRoles(...DIAGNOSIS_REVIEW_ROLES)
  @ApiOperation({ summary: 'File de revue des correspondances de plaintes' })
  async review(
    @Query('status') status: ComplaintMappingStatus | undefined,
    @Query('page') page: string | undefined,
    @Query('limit') limit: string | undefined,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    return this.service.findReviewQueue(
      tenantId,
      status,
      page ? Number(page) : 1,
      limit ? Number(limit) : 50,
    );
  }

  @Post()
  @RequiredRoles(...CLINICAL_WRITE_ROLES)
  @ApiOperation({ summary: 'Ajouter une plainte (le texte d’origine est conservé)' })
  async create(
    @Body() dto: CreateComplaintDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const created = await this.service.appendComplaint({
      tenantId,
      patientId: dto.patientId,
      encounterType: dto.encounterType,
      encounterId: dto.encounterId,
      createdByMembershipId: membership.id,
      complaints: [dto.complaint],
    });

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.CLINICAL_COMPLAINT,
      resourceId: created.id,
      endpoint: '/api/clinical-complaints',
      httpMethod: 'POST',
      newValues: { label: created.label, nature: created.nature },
      success: true,
    });

    return created;
  }

  @Patch(':id/map')
  @RequiredRoles(...DIAGNOSIS_REVIEW_ROLES)
  @ApiOperation({ summary: 'Valider la correspondance vers le catalogue des plaintes' })
  async map(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MapDiagnosisDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const tenantId = await this.resolveTenantId(membership);
    const updated = await this.service.mapToCatalogue(id, dto.dictionaryId, tenantId);

    await this.auditService.logAsync({
      userId: tenantId,
      membershipId: membership.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.CLINICAL_COMPLAINT,
      resourceId: id,
      endpoint: `/api/clinical-complaints/${id}/map`,
      httpMethod: 'PATCH',
      newValues: { dictionaryId: updated.dictionaryId, nature: updated.nature },
      success: true,
    });

    return updated;
  }

  private async resolveTenantId(membership: StaffMembership): Promise<number> {
    return this.legacyService.getUserIdFromStructureId(membership.structureId);
  }
}
