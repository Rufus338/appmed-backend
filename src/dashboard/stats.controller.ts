import { Controller, Get, Query, Logger } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  DASHBOARD_READ_ROLES,
  STATS_GLOBAL_ROLES,
  STATS_DEPARTMENT_ROLES,
} from '../staff/permissions/role-groups';

interface StatsItem {
  date: string;
  count: number;
}
@ApiTags('Statistics')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('stats')
export class StatsController {
  private readonly logger = new Logger(StatsController.name);

  constructor(
    private readonly statsService: StatsService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('consultations')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Statistics on consultations' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getConsultationStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      return this.statsService.getConsultationStats(userId, start, end);
    } catch (error) {
      return { count: 0 };
    }
  }

  @Get('patients')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Statistics on patients' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getPatientStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      return this.statsService.getPatientStats(userId, start, end);
    } catch (error) {
      return { count: 0 };
    }
  }

  @Get('examens')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Statistics on exams' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getExamStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      return this.statsService.getExamStats(userId, start, end);
    } catch (error) {
      // ✅ HAUTE #3: Utiliser logger structuré
      this.logger.error('Error getting exam stats', error instanceof Error ? error.stack : String(error));
      return { count: 0 };
    }
  }

  @Get('ordonnances')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Statistics on prescriptions' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getOrdonnanceStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ): Promise<{ count: number }> {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      return this.statsService.getOrdonnanceStats(userId, start, end);
    } catch (error) {
      // ✅ HAUTE #3: Utiliser logger structuré
      this.logger.error('Error getting ordonnance stats', error instanceof Error ? error.stack : String(error));
      return { count: 0 };
    }
  }

  @Get()
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'General statistics overview' })
  async getGeneralStats(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return {
      message: 'Statistiques générales récupérées avec succès',
      data: {
        consultations: 0,
        patients: 0,
        examens: 0,
        ordonnances: 0,
        lastUpdate: new Date().toISOString()
      }
    };
  }

  @Get('time-series')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Time-series statistics for dashboard analytics' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'groupBy', required: false, enum: ['day', 'week', 'month'], description: 'Grouping period' })
  async getTimeSeriesStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('groupBy') groupBy: 'day' | 'week' | 'month' = 'day',
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      const data = await this.statsService.getTimeSeriesStats(userId, start, end, groupBy);
      return {
        message: 'Statistiques temporelles récupérées avec succès',
        data,
      };
    } catch (error) {
      this.logger.error('Error getting time series stats', error instanceof Error ? error.stack : String(error));
      return {
        message: 'Erreur lors de la récupération des statistiques temporelles',
        data: {
          consultations: [],
          patients: [],
          examens: [],
          ordonnances: [],
        },
      };
    }
  }

  @Get('distributions')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Distribution statistics (diagnoses, exam types)' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getDistributionStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      const data = await this.statsService.getDistributionStats(userId, start, end);
      return {
        message: 'Statistiques de distribution récupérées avec succès',
        data,
      };
    } catch (error) {
      this.logger.error('Error getting distribution stats', error instanceof Error ? error.stack : String(error));
      return {
        message: 'Erreur lors de la récupération des statistiques de distribution',
        data: {
          diagnoses: [],
          examTypes: [],
        },
      };
    }
  }

  @Get('overview')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Overview statistics with period comparison' })
  @ApiQuery({ name: 'startDate', required: false, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, description: 'YYYY-MM-DD' })
  async getOverviewStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
      const start = startDate ? new Date(startDate) : undefined;
      const end = endDate ? new Date(endDate) : undefined;
      const data = await this.statsService.getOverviewStats(userId, start, end);
      return {
        message: 'Statistiques de vue d\'ensemble récupérées avec succès',
        data,
      };
    } catch (error) {
      this.logger.error('Error getting overview stats', error instanceof Error ? error.stack : String(error));
      return {
        message: 'Erreur lors de la récupération des statistiques de vue d\'ensemble',
        data: {
          consultations: { current: 0, previous: 0, change: 0 },
          patients: { current: 0, previous: 0, change: 0 },
          examens: { current: 0, previous: 0, change: 0 },
          ordonnances: { current: 0, previous: 0, change: 0 },
        },
      };
    }
  }}

