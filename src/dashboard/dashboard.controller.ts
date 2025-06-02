// 📁 src/dashboard/dashboard.controller.ts
import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StaffGuard } from '../staff/staff.guard';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { DashboardService } from './dashboard.service';
import { StaffRole } from '../staff/staff.entity';

@ApiTags('Dashboard')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  @Get('vue-globale')
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Vue globale des statistiques internes' })
  async globalStats(
    @GetStaff() staff: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getGlobalStats(
      staff.userId,
      startDate,
      endDate,
    );
  }

  @Get('activite-par-role')
  @RolesInternes(StaffRole.ADMIN_LOCAL)
  @ApiOperation({ summary: 'Activité du personnel par rôle' })
  async statsParRole(
    @GetStaff() staff: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.dashboardService.getStatsParRole(
      staff.userId,
      startDate,
      endDate,
    );
  }
}
