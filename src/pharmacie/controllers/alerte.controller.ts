import { Controller, Get, Patch, Param, Query, ParseIntPipe, UseInterceptors } from '@nestjs/common';
import { ApiBearerAuth, ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { AlertePharmacieService } from '../services/alerte-pharmacie.service';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { STOCK_MANAGEMENT_ROLES } from '../../staff/permissions/role-groups';
import { ResolveUserIdInterceptor } from '../interceptors/resolve-user-id.interceptor';
import { ResolvedUserId } from '../decorators/resolved-user-id.decorator';

@ApiTags('Pharmacie - Alertes')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@UseInterceptors(ResolveUserIdInterceptor)
@Controller('pharmacie/alertes')
export class AlerteController {
  constructor(private readonly alerteService: AlertePharmacieService) {}

  @Get()
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: "File d'alertes pharmacie" })
  @ApiQuery({ name: 'acquittee', required: false })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAlertes(
    @ResolvedUserId() userId: number,
    @Query('acquittee') acquittee?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.alerteService.getAlertes(
      userId,
      acquittee === 'true' ? true : acquittee === 'false' ? false : undefined,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  @Patch(':id/acquitter')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Acquitter une alerte' })
  async acquitterAlerte(
    @Param('id', ParseIntPipe) id: number,
    @ResolvedUserId() userId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    return this.alerteService.acquitterAlerte(id, userId, membership.id);
  }
}
