import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NurseNotificationService } from './nurse-notification.service';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { NURSE_READ_ROLES } from '../staff/permissions/role-groups';

@ApiTags('Nurse Alerts & Dashboard Stats')
@ApiBearerAuth()
@UseStaffGuards()
@Controller('nurse')
export class NurseNotificationController {
  constructor(private readonly notificationService: NurseNotificationService) {}

  @Get('alerts')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer les alertes pour un infirmier' })
  async getAlerts(
    @GetMembership() membership: StaffMembership,
    @Query('severity') severity?: string,
  ) {
    const alerts = await this.notificationService.generateAlerts(membership.id);
    if (severity) {
        return alerts.filter(a => a.severity === severity);
    }
    return alerts;
  }

  @Get('dashboard/stats')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer les stats du dashboard infirmier' })
  async getDashboardStats(@GetMembership() membership: StaffMembership) {
    return this.notificationService.getDashboardStats(membership.id);
  }
}
