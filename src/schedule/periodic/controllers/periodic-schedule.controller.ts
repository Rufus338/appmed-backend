// 📁 src/schedule/periodic/controllers/periodic-schedule.controller.ts
// Controller pour la gestion des programmes hospitaliers périodiques

import {
  Controller,
  Post,
  Get,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseIntPipe,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiBody,
  ApiQuery,
} from '@nestjs/swagger';

import { PeriodicScheduleService } from '../services/periodic-schedule.service';
import { RequiredRoles } from '../../../security/guards/role-based.guard';
import { UseStaffGuards } from '../../../staff/decorators/use-staff-guards.decorator';
import { GetMembership } from '../../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import {
  SCHEDULE_CREATE_ROLES,
  SCHEDULE_READ_ROLES,
  SCHEDULE_UPDATE_ROLES,
  SCHEDULE_DELETE_ROLES,
} from '../../../staff/permissions/role-groups';
import { StaffRole } from '../../../staff/entities/membership-role.entity';
import { LegacyCompatibilityService } from '../../../staff/services/legacy-compatibility.service';
import { CreatePeriodicScheduleDto } from '../dto/create-periodic-schedule.dto';
import { AddDailyAssignmentDto } from '../dto/add-daily-assignment.dto';
import {
  ScheduleStatus,
  ScheduleType,
} from '../../entities/schedule-enums.entity';

@ApiTags('Programmes Périodiques')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('periodic-schedules')
export class PeriodicScheduleController {
  constructor(
    private readonly periodicScheduleService: PeriodicScheduleService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ========================================
  // CRUD PROGRAMMES
  // ========================================

  @Post()
  @RequiredRoles(...SCHEDULE_CREATE_ROLES)
  @ApiOperation({
    summary: 'Créer un programme périodique',
    description:
      'Permet de créer un nouveau programme périodique (hebdomadaire/mensuel). Réservé aux administrateurs locaux uniquement.',
  })
  @ApiBody({ type: CreatePeriodicScheduleDto })
  @ApiResponse({ status: 201, description: 'Programme créé avec succès' })
  @ApiResponse({ status: 400, description: 'Données invalides' })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - ADMIN_LOCAL requis',
  })
  async create(
    @GetMembership() membership: StaffMembership,
    @Body() dto: CreatePeriodicScheduleDto,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.periodicScheduleService.create(dto, userId, membership);
  }

  @Get()
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les programmes périodiques',
    description:
      'Récupère la liste des programmes périodiques avec pagination.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Numéro de page',
    example: 1,
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Éléments par page',
    example: 10,
  })
  @ApiResponse({ status: 200, description: 'Liste des programmes' })
  async findAll(
    @GetMembership() membership: StaffMembership,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.periodicScheduleService.findAll(userId, page, limit);
  }

  @Get('today')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: 'Obtenir les programmes du jour (vue filtrée)',
    description:
      "Récupère les programmes ACTIFS pour aujourd'hui. Vue filtrée en lecture seule.",
  })
  @ApiQuery({
    name: 'departmentId',
    required: false,
    type: Number,
    description: 'ID du département',
  })
  @ApiQuery({
    name: 'type',
    required: false,
    enum: ScheduleType,
    description: 'Type de programme',
  })
  @ApiResponse({ status: 200, description: 'Assignations du jour' })
  async getTodaySchedule(
    @GetMembership() membership: StaffMembership,
    @Query('departmentId') departmentId?: number,
    @Query('type') type?: ScheduleType,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.periodicScheduleService.getTodaySchedule(
      userId,
      departmentId ? parseInt(departmentId.toString()) : undefined,
      type,
    );
  }

  @Get('week')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: 'Obtenir les programmes de la semaine (vue filtrée)',
    description:
      'Récupère les programmes ACTIFS pour cette semaine. Vue filtrée en lecture seule.',
  })
  @ApiQuery({
    name: 'weekStart',
    required: false,
    type: String,
    description: 'Date de début de la semaine (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'departmentId',
    required: false,
    type: Number,
    description: 'ID du département',
  })
  @ApiQuery({
    name: 'type',
    required: false,
    enum: ScheduleType,
    description: 'Type de programme',
  })
  @ApiResponse({ status: 200, description: 'Assignations de la semaine' })
  async getWeekSchedule(
    @GetMembership() membership: StaffMembership,
    @Query('weekStart') weekStart?: string,
    @Query('departmentId') departmentId?: number,
    @Query('type') type?: ScheduleType,
  ) {
    const startDate = weekStart ? new Date(weekStart) : new Date();
    startDate.setHours(0, 0, 0, 0);
    // Ajuster au lundi de la semaine
    const day = startDate.getDay();
    const diff = startDate.getDate() - day + (day === 0 ? -6 : 1); // Ajuster au lundi
    startDate.setDate(diff);

    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.periodicScheduleService.getWeekSchedule(
      userId,
      startDate,
      departmentId ? parseInt(departmentId.toString()) : undefined,
      type,
    );
  }

  @Get(':id')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: "Obtenir les détails d'un programme périodique",
    description:
      'Récupère un programme périodique avec toutes ses assignations par jour.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
  @ApiResponse({ status: 200, description: 'Détails du programme' })
  @ApiResponse({ status: 404, description: 'Programme non trouvé' })
  async findOne(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.periodicScheduleService.findOne(id, userId);
  }

  // ========================================
  // GESTION DES ASSIGNATIONS
  // ========================================

  @Post(':id/days')
  @RequiredRoles(...SCHEDULE_UPDATE_ROLES)
  @ApiOperation({
    summary: "Ajouter/modifier les assignations d'un jour",
    description:
      'Ajoute ou modifie les assignations pour un jour spécifique du programme. Validations strictes selon le type de programme.',
  })
  @ApiParam({
    name: 'id',
    type: Number,
    description: 'ID du programme périodique',
  })
  @ApiBody({ type: AddDailyAssignmentDto })
  @ApiResponse({
    status: 201,
    description: 'Assignations ajoutées avec succès',
  })
  @ApiResponse({
    status: 400,
    description: 'Données invalides ou validations échouées',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - ADMIN_LOCAL requis',
  })
  async addDailyAssignment(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddDailyAssignmentDto,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.periodicScheduleService.addDailyAssignment(
      id,
      dto,
      userId,
      membership,
    );
  }

  // ========================================
  // GESTION DES STATUTS
  // ========================================

  @Patch(':id/status')
  @RequiredRoles(...SCHEDULE_UPDATE_ROLES)
  @ApiOperation({
    summary: "Modifier le statut d'un programme",
    description:
      'Change le statut du programme (CONFIRMED, ACTIVE, CANCELLED). Réservé aux administrateurs locaux.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
  @ApiQuery({
    name: 'status',
    enum: ScheduleStatus,
    description: 'Nouveau statut',
  })
  @ApiResponse({ status: 200, description: 'Statut modifié avec succès' })
  @ApiResponse({ status: 400, description: 'Transition de statut invalide' })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - ADMIN_LOCAL requis',
  })
  async updateStatus(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) id: number,
    @Query('status') status: ScheduleStatus,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    switch (status) {
      case ScheduleStatus.CONFIRMED:
        return this.periodicScheduleService.confirm(id, userId, membership);
      case ScheduleStatus.ACTIVE:
        return this.periodicScheduleService.activate(id, userId, membership);
      case ScheduleStatus.CANCELLED:
        return this.periodicScheduleService.cancel(id, userId, membership);
      default:
        throw new BadRequestException(`Statut ${status} non géré`);
    }
  }

  @Delete(':id')
  @RequiredRoles(...SCHEDULE_DELETE_ROLES)
  @ApiOperation({
    summary: 'Supprimer un programme périodique',
    description:
      'Supprime un programme périodique. Interdit si CONFIRMED ou ACTIVE. Réservé aux administrateurs locaux.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
  @ApiResponse({ status: 200, description: 'Programme supprimé avec succès' })
  @ApiResponse({
    status: 400,
    description:
      'Le programme ne peut pas être supprimé (statut CONFIRMED ou ACTIVE)',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - ADMIN_LOCAL requis',
  })
  async delete(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) id: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    await this.periodicScheduleService.delete(id, userId, membership);
    return { message: 'Programme supprimé avec succès' };
  }
}
