import { Controller, Post, Param, ParseIntPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { ADMIN_ONLY_ROLES } from '../../staff/permissions/role-groups';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { ClinicalContextReprocessingService } from '../services/clinical-context-reprocessing.service';

@ApiTags('Clinical Context - Admin')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@RequiredRoles(...ADMIN_ONLY_ROLES)
@Controller('system/clinical-context')
export class ClinicalContextAdminController {
  constructor(
    private readonly reprocessingService: ClinicalContextReprocessingService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post('reprocess/:id')
  @ApiOperation({ summary: 'Schedule reprocessing of clinical context for a patient (admin only)' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Reprocessing scheduled' })
  async scheduleReprocess(
    @Param('id', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    // ✅ Contrôle de rôle centralisé via @RequiredRoles(...ADMIN_ONLY_ROLES)
    const { userId } = await this.legacyService.resolveUserStructure(membership);
    await this.reprocessingService.scheduleReprocessing(patientId, userId);

    return { message: 'Reprocessing scheduled' };
  }
}
