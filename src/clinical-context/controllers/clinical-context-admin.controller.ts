import { Controller, Post, Param, ParseIntPipe, ForbiddenException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { ClinicalContextReprocessingService } from '../services/clinical-context-reprocessing.service';

@ApiTags('Clinical Context - Admin')
@ApiBearerAuth('JWT')
@UseStaffGuards()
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
    // Only admins may trigger reprocessing
    if (!membership.hasAdminRoles?.() && !membership.hasAdminRoles) {
      throw new ForbiddenException('Admin role required');
    }

    const { userId } = await this.legacyService.resolveUserStructure(membership);
    await this.reprocessingService.scheduleReprocessing(patientId, userId);

    return { message: 'Reprocessing scheduled' };
  }
}
