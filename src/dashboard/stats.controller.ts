import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { StaffGuard } from '../staff/staff.guard';
import { RolesInternes } from '../staff/decorators/roles-internes.decorator';
import { GetStaff } from '../staff/decorators/get-staff.decorator';
import { StaffRole } from '../staff/staff.entity';

interface StatsItem {
  date: string;
  count: number;
}
@ApiTags('Statistics')
@ApiBearerAuth('JWT')
@UseGuards(StaffGuard)
@Controller('stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('consultations')
  @RolesInternes(StaffRole.ADMIN_LOCAL, StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Statistics on consultations' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getConsultationStats(
    @GetStaff('userId') userId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    return this.statsService.getConsultationStats(userId, startDate, endDate);
  }

  @Get('patients')
  @RolesInternes(StaffRole.ADMIN_LOCAL, StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Statistics on patients' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getPatientStats(
    @GetStaff('userId') userId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    return this.statsService.getPatientStats(userId, startDate, endDate);
  }

  @Get('examens')
  @RolesInternes(StaffRole.ADMIN_LOCAL, StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Statistics on exams' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getExamStats(
    @GetStaff('userId') userId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    return this.statsService.getExamStats(userId, startDate, endDate);
  }

  @Get('ordonnances')
  @RolesInternes(StaffRole.ADMIN_LOCAL, StaffRole.MEDECIN)
  @ApiOperation({ summary: 'Statistics on prescriptions' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getOrdonnanceStats(
    @GetStaff('userId') userId: number,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    return this.statsService.getOrdonnanceStats(userId, startDate, endDate);
  }
}
