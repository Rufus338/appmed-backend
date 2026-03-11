import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Delete,
  ParseIntPipe,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { DepartmentService } from './department.service';
import { DepartmentSeeder } from './department.seeder';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  DEPARTMENT_READ_ROLES,
  DEPARTMENT_MANAGE_ROLES,
  CLINICAL_READ_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { StaffRole } from '../staff/entities/membership-role.entity';

@ApiTags('Départements')
@Controller('department')
@UseStaffGuards()
@ApiBearerAuth()
export class DepartmentController {
  private readonly logger = new Logger(DepartmentController.name);

  constructor(
    private readonly departmentService: DepartmentService,
    private readonly departmentSeeder: DepartmentSeeder,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Obtenir tous les départements' })
  async getAllDepartments() {
    return this.departmentService.findAll();
  }

  @Get('stats/hospitalization')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: "Statistiques d'hospitalisation par département" })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getHospitalizationStatsByDepartment(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      return await this.departmentService.getHospitalizationStatsByDepartment(
        membership,
        startDate,
        endDate,
      );
    } catch (error) {
      // ✅ HAUTE #3: Utiliser logger structuré
      this.logger.error(
        'Error in getHospitalizationStatsByDepartment',
        error instanceof Error ? error.stack : String(error),
      );
      return {
        departments: [],
        total: 0,
        message: 'Données temporairement indisponibles',
      };
    }
  }

  @Get('stats/consultations')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Statistiques de consultations par département' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getConsultationStatsByDepartment(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    try {
      return await this.departmentService.getConsultationStatsByDepartment(
        membership,
        startDate,
        endDate,
      );
    } catch (error) {
      this.logger.error(
        'Error in getConsultationStatsByDepartment:',
        error instanceof Error ? error.stack : String(error),
      );
      return {
        departments: [],
        total: 0,
        message: 'Données temporairement indisponibles',
      };
    }
  }

  @Get('stats/waiting-queue')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({
    summary: "Statistiques de la file d'attente par département",
  })
  async getWaitingQueueStatsByDepartment(
    @GetMembership() membership: StaffMembership,
  ) {
    return this.departmentService.getWaitingQueueStatsByDepartment(membership);
  }

  @Get(':id')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Obtenir un département par ID' })
  async getDepartmentById(@Param('id') id: string) {
    return this.departmentService.findOne(+id);
  }

  @Get(':id/stats')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: "Statistiques complètes d'un département" })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getDepartmentStats(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.departmentService.getDepartmentStats(
      +id,
      membership,
      startDate,
      endDate,
    );
  }

  @Get(':id/consultations')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: "Consultations d'un département spécifique" })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getConsultationsByDepartment(
    @Param('id') id: string,
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.departmentService.getConsultationsByDepartment(
      +id,
      membership,
      startDate,
      endDate,
    );
  }

  @Get('consultations/all')
  @RequiredRoles(...DEPARTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Toutes les consultations par département' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getAllConsultationsByDepartment(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.departmentService.getAllConsultationsByDepartment(
      membership,
      startDate,
      endDate,
    );
  }

  // 🌱 SEEDING ENDPOINTS - ADMIN LOCAUX UNIQUEMENT
  @Post('seed')
  @RequiredRoles(...DEPARTMENT_MANAGE_ROLES)
  @ApiOperation({
    summary: 'Initialiser les départements par défaut',
    description:
      'Crée automatiquement tous les départements prédéfinis (16 départements)',
  })
  @ApiResponse({
    status: 201,
    description: 'Départements initialisés avec succès',
  })
  async seedDepartments(@GetMembership() membership: StaffMembership) {
    await this.departmentSeeder.seed();
    return {
      message: 'Départements initialisés avec succès',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('status')
  @RequiredRoles(...CLINICAL_READ_ROLES)
  @ApiOperation({
    summary: 'Statut des départements',
    description: 'Affiche le nombre et la liste des départements existants',
  })
  @ApiResponse({ status: 200, description: 'Statut récupéré avec succès' })
  async getDepartmentStatus(@GetMembership() membership: StaffMembership) {
    const total = await this.departmentService.count();
    const departments = await this.departmentService.findAll();

    return {
      message: 'Statut des départements',
      total,
      departments: departments.map((dept) => ({
        id: dept.id,
        name: dept.name,
        code: dept.code,
        type: dept.type,
        isActive: dept.isActive,
        capacity: dept.capacity,
        createdAt: dept.createdAt,
      })),
    };
  }

  @Delete('clear')
  @RequiredRoles(...DEPARTMENT_MANAGE_ROLES)
  @ApiOperation({
    summary: 'Supprimer tous les départements',
    description:
      '⚠️ ATTENTION: Supprime tous les départements (pour les tests uniquement)',
  })
  @ApiResponse({ status: 200, description: 'Tous les départements supprimés' })
  async clearDepartments(@GetMembership() membership: StaffMembership) {
    await this.departmentSeeder.clear();
    return {
      message: 'Tous les départements supprimés',
      timestamp: new Date().toISOString(),
    };
  }
}
