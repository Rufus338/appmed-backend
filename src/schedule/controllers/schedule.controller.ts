// 📁 src/schedule/controllers/schedule.controller.ts
// Controller unifié pour la gestion des programmes hospitaliers
// UN SEUL SYSTÈME : PeriodicSchedule (hebdomadaire/mensuel)

import { Logger } from '@nestjs/common';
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

import { PeriodicScheduleService } from '../periodic/services/periodic-schedule.service';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { GetMembership } from '../../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../../staff/entities/staff-membership.entity';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { LegacyCompatibilityService } from '../../staff/services/legacy-compatibility.service';
import {
  SCHEDULE_CREATE_ROLES,
  SCHEDULE_READ_ROLES,
  SCHEDULE_UPDATE_ROLES,
  SCHEDULE_DELETE_ROLES,
} from '../../staff/permissions/role-groups';
import { CreatePeriodicScheduleDto } from '../periodic/dto/create-periodic-schedule.dto';
import { AddDailyAssignmentDto } from '../periodic/dto/add-daily-assignment.dto';
import { CreateRotationPatternDto } from '../periodic/dto/create-rotation-pattern.dto';
import {
  ScheduleStatus,
  ScheduleType,
} from '../entities/schedule-enums.entity';

@ApiTags('Programmes Hospitaliers')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('schedules')
export class ScheduleController {
  constructor(
    private readonly scheduleService: PeriodicScheduleService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ========================================
  // CRUD PROGRAMMES (ADMIN_LOCAL uniquement)
  // ========================================

  @Post()
  @RequiredRoles(...SCHEDULE_CREATE_ROLES)
  @ApiOperation({
    summary: 'Créer un programme hospitalier',
    description:
      'Permet de créer un nouveau programme (hebdomadaire/mensuel). Réservé aux administrateurs locaux uniquement.',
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
    return this.scheduleService.create(dto, userId, membership);
  }

  @Get()
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les programmes hospitaliers',
    description: 'Récupère la liste des programmes avec pagination.',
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
    const result = await this.scheduleService.findAll(
      userId,
      page,
      limit,
      membership,
    );
    // Log pour debug
    Logger.log('[ScheduleController] findAll result:', {
      userId,
      page,
      limit,
      total: result.meta?.total,
      dataCount: result.data?.length,
      firstItem: result.data?.[0],
    });
    return result;
  }

  // ========================================
  // HISTORIQUE (programmes archivés)
  // ========================================

  @Get('archived')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les programmes archivés',
    description: 'Récupère la liste des programmes archivés avec pagination.',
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
  @ApiResponse({ status: 200, description: 'Liste des programmes archivés' })
  async findArchived(
    @GetMembership() membership: StaffMembership,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.scheduleService.findArchived(userId, page, limit, membership);
  }

  // ========================================
  // VUES FILTRÉES (lecture seule)
  // ========================================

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
    return this.scheduleService.getTodaySchedule(
      userId,
      departmentId ? parseInt(departmentId.toString()) : undefined,
      type,
      membership,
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
    return this.scheduleService.getWeekSchedule(
      userId,
      startDate,
      departmentId ? parseInt(departmentId.toString()) : undefined,
      type,
      membership,
    );
  }

  @Get('month')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: 'Obtenir les programmes du mois (vue filtrée)',
    description:
      'Récupère les programmes ACTIFS pour ce mois. Vue filtrée en lecture seule.',
  })
  @ApiQuery({
    name: 'monthStart',
    required: false,
    type: String,
    description: 'Date de début du mois (YYYY-MM-DD)',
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
  @ApiResponse({ status: 200, description: 'Assignations du mois' })
  async getMonthSchedule(
    @GetMembership() membership: StaffMembership,
    @Query('monthStart') monthStart?: string,
    @Query('departmentId') departmentId?: number,
    @Query('type') type?: ScheduleType,
  ) {
    const startDate = monthStart ? new Date(monthStart) : new Date();
    startDate.setDate(1); // Premier jour du mois
    startDate.setHours(0, 0, 0, 0);

    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.scheduleService.getMonthSchedule(
      userId,
      startDate,
      departmentId ? parseInt(departmentId.toString()) : undefined,
      type,
      membership,
    );
  }

  @Get(':id')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: "Obtenir les détails d'un programme",
    description: 'Récupère un programme avec toutes ses assignations par jour.',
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
    return this.scheduleService.findOne(id, userId, membership);
  }

  // ========================================
  // GESTION DES ASSIGNATIONS PAR JOUR (ADMIN_LOCAL uniquement)
  // ⚠️ PeriodicDailyAssignment = sous-agrégat, pas de CRUD autonome
  // ========================================

  @Post(':id/days')
  @RequiredRoles(...SCHEDULE_UPDATE_ROLES)
  @ApiOperation({
    summary: "Ajouter/modifier les assignations d'un jour",
    description:
      'Ajoute ou modifie les assignations pour un jour spécifique du programme. Validations strictes selon le type de programme. PeriodicDailyAssignment est un sous-agrégat, pas une entité autonome.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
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
    return this.scheduleService.addDailyAssignment(id, dto, userId, membership);
  }

  // ========================================
  // GESTION DES STATUTS (ADMIN_LOCAL uniquement)
  // ⚠️ Programme ACTIF = verrou logique
  // ========================================

  @Patch(':id/status')
  @RequiredRoles(...SCHEDULE_UPDATE_ROLES)
  @ApiOperation({
    summary: "Modifier le statut d'un programme",
    description:
      'Change le statut du programme (CONFIRMED, ACTIVE, CANCELLED). Une fois ACTIVE, le programme devient une référence officielle verrouillée. Réservé aux administrateurs locaux.',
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
        return this.scheduleService.confirm(id, userId, membership);
      case ScheduleStatus.ACTIVE:
        return this.scheduleService.activate(id, userId, membership);
      case ScheduleStatus.CANCELLED:
        return this.scheduleService.cancel(id, userId, membership);
      default:
        throw new BadRequestException(`Statut ${status} non géré`);
    }
  }

  @Delete(':id')
  @RequiredRoles(...SCHEDULE_DELETE_ROLES)
  @ApiOperation({
    summary: 'Supprimer un programme',
    description:
      'Supprime un programme. Interdit si CONFIRMED ou ACTIVE. Réservé aux administrateurs locaux.',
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
    await this.scheduleService.delete(id, userId, membership);
    return { message: 'Programme supprimé avec succès' };
  }

  // ========================================
  // GESTION DES ROULEMENTS (ROTATION PATTERNS)
  // ========================================

  @Post(':id/rotation-patterns')
  @RequiredRoles(...SCHEDULE_CREATE_ROLES)
  @ApiOperation({
    summary: 'Créer un modèle de roulement pour un programme',
    description:
      'Crée un modèle de roulement (semaine type) qui peut être appliqué au programme. Réservé aux administrateurs locaux.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
  @ApiBody({ type: CreateRotationPatternDto })
  @ApiResponse({
    status: 201,
    description: 'Modèle de roulement créé avec succès',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - ADMIN_LOCAL requis',
  })
  async createRotationPattern(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) scheduleId: number,
    @Body() dto: CreateRotationPatternDto,
  ) {
    // Associer le pattern au programme
    dto.periodicScheduleId = scheduleId;
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.scheduleService.createRotationPattern(dto, userId, membership);
  }

  @Get(':id/rotation-patterns')
  @RequiredRoles(...SCHEDULE_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer les modèles de roulement d'un programme",
    description:
      'Récupère tous les modèles de roulement associés à un programme.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
  @ApiResponse({ status: 200, description: 'Liste des modèles de roulement' })
  async getRotationPatterns(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) scheduleId: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.scheduleService.getRotationPatterns(
      scheduleId,
      userId,
      membership,
    );
  }

  @Post(':id/rotation-patterns/:patternId/apply')
  @RequiredRoles(...SCHEDULE_UPDATE_ROLES)
  @ApiOperation({
    summary: 'Appliquer un modèle de roulement à un programme',
    description:
      'Applique un modèle de roulement à tous les jours de la période du programme. Génère automatiquement les assignations selon le pattern. Réservé aux administrateurs locaux.',
  })
  @ApiParam({ name: 'id', type: Number, description: 'ID du programme' })
  @ApiParam({
    name: 'patternId',
    type: Number,
    description: 'ID du modèle de roulement',
  })
  @ApiResponse({ status: 200, description: 'Modèle appliqué avec succès' })
  @ApiResponse({
    status: 400,
    description: 'Le programme doit être en brouillon',
  })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - ADMIN_LOCAL requis',
  })
  async applyRotationPattern(
    @GetMembership() membership: StaffMembership,
    @Param('id', ParseIntPipe) scheduleId: number,
    @Param('patternId', ParseIntPipe) patternId: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.scheduleService.applyRotationPattern(
      scheduleId,
      patternId,
      userId,
      membership,
    );
  }
}
