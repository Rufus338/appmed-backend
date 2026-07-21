import {
  Controller,
  Get,
  Patch,
  Param,
  Query,
  ParseIntPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { AlertePharmacieService } from '../services/alerte-pharmacie.service';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';

@ApiTags('Pharmacie - Alertes')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('pharmacie/alertes')
export class AlerteController {
  constructor(
    private readonly alerteService: AlertePharmacieService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'File d\'alertes pharmacie' })
  @ApiQuery({ name: 'acquittee', required: false, type: Boolean })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAlertes(
    @GetMembership() membership: StaffMembership,
    @Query('acquittee') acquittee?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.alerteService.getAlertes(
      userId,
      acquittee === 'true' || acquittee === '1' ? true : acquittee === 'false' || acquittee === '0' ? false : undefined,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  @Patch(':id/acquitter')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Acquitter une alerte' })
  async acquitterAlerte(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.alerteService.acquitterAlerte(id, userId, membership.id);
  }
}
