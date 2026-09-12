// 📁 src/dashboard/dashboard.controller.ts
import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
  ApiQuery,
} from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { DashboardService } from './dashboard.service';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  DASHBOARD_READ_ROLES,
  DASHBOARD_ADMIN_ROLES,
  GLOBAL_FINANCE_ROLES,
} from '../staff/permissions/role-groups';

@ApiTags('Dashboard')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('dashboard')
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('vue-globale')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Vue globale des statistiques internes' })
  async globalStats(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const response: any = await this.dashboardService.getGlobalStats(
      userId, // ✅ Utiliser userId (institution)
      startDate,
      endDate,
    );

    // 🔒 ABAC : le bloc financier (CA, impayés) n'est visible que pour la finance globale
    if (response?.data && !this.canViewGlobalFinance(membership)) {
      delete response.data.financial;
    }
    return response;
  }

  /** ✅ Finances globales : direction + comptable uniquement (RBAC/ABAC v2). */
  private canViewGlobalFinance(membership: StaffMembership): boolean {
    return membership
      .getActiveRoles()
      .some((r) => GLOBAL_FINANCE_ROLES.includes(r.role));
  }

  @Get('activite-par-role')
  @RequiredRoles(...DASHBOARD_ADMIN_ROLES)
  @ApiOperation({ summary: 'Activité du personnel par rôle' })
  async statsParRole(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.dashboardService.getStatsParRole(
      userId, // ✅ Utiliser userId (institution)
      startDate,
      endDate,
    );
  }

  @Get('hospitalisations-par-departement')
  @RequireDepartmentScope()
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: "Statistiques d'hospitalisation par département" })
  @ApiQuery({
    name: 'startDate',
    required: false,
    description: 'Date de début (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    description: 'Date de fin (YYYY-MM-DD)',
  })
  async getHospitalizationStatsByDepartment(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.dashboardService.getHospitalizationStatsByDepartment(
      userId, // ✅ Utiliser userId (institution)
      startDate,
      endDate,
    );
  }

  @Get()
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Dashboard principal' })
  async getDashboard(@GetMembership() membership: StaffMembership) {
    // ✅ Utiliser le service réel au lieu de données hardcodées
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const stats = await this.dashboardService.getGlobalStats(userId);
    return {
      message: 'Dashboard principal récupéré avec succès',
      data: {
        totalPatients: stats.patients,
        totalConsultations: stats.consultations,
        totalHospitalizations: stats.hospitalisations,
        totalExamens: stats.examens,
        totalOrdonnances: stats.ordonnances,
        lastUpdate: new Date().toISOString(),
      },
    };
  }

  @Get('stats')
  @RequiredRoles(...DASHBOARD_READ_ROLES)
  @ApiOperation({ summary: 'Statistiques du dashboard' })
  async getDashboardStats(@GetMembership() membership: StaffMembership) {
    // ✅ Utiliser le service réel au lieu de données hardcodées
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const stats = await this.dashboardService.getGlobalStats(userId);
    return {
      message: 'Statistiques du dashboard récupérées avec succès',
      data: {
        stats: {
          patients: stats.patients,
          consultations: stats.consultations,
          hospitalizations: stats.hospitalisations,
          examens: stats.examens,
          ordonnances: stats.ordonnances,
        },
        lastUpdate: new Date().toISOString(),
      },
    };
  }
  /**
   * Convertir structureId (UUID) en userId (number) pour compatibilité avec le service legacy
   */
}
