import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  ParseIntPipe,
  Logger,
  HttpCode,
  HttpStatus,
  Inject,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam, ApiQuery } from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { AppointmentService } from './appointment.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto, CancelAppointmentDto, RescheduleAppointmentDto, ConfirmAppointmentDto, CheckInDto } from './dto/update-appointment.dto';
import { GetAppointmentsDto, GetAvailableSlotsDto } from './dto/get-appointments.dto';
import { CreateRecurringScheduleDto, UpdateRecurringScheduleDto, CreateScheduleExceptionDto, GetScheduleDto } from './dto/schedule.dto';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import {
  APPOINTMENT_CREATE_ROLES,
  APPOINTMENT_READ_ROLES,
  APPOINTMENT_UPDATE_ROLES,
  APPOINTMENT_DELETE_ROLES,
} from '../staff/permissions/role-groups';

interface SlotInfo {
  date: string;
  startTime: string;
  endTime: string;
  staffMembershipId: string;
  staffName?: string;
  isAvailable: boolean;
}

@ApiTags('Appointments')
@ApiBearerAuth()
@UseStaffGuards()
@Controller('appointments')
export class AppointmentController {
  constructor(
    private readonly appointmentService: AppointmentService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ==================== Rendez-vous ====================

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...APPOINTMENT_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer un nouveau rendez-vous' })
  @ApiResponse({ status: 201, description: 'RDV créé avec succès' })
  async create(
    @Body() dto: CreateAppointmentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.create(dto, userId, membership);
  }

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Lister les rendez-vous' })
  @ApiResponse({ status: 200, description: 'Liste des RDV' })
  async findAll(
    @Query() query: GetAppointmentsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.getAll(query, userId);
  }

  @Get('today')
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'RDV du jour' })
  @ApiQuery({ name: 'staffMembershipId', required: false, type: String, description: 'ID du membership du médecin (UUID)' })
  @ApiQuery({ name: 'notify', required: false, type: String, description: 'Créer une notification pour les rendez-vous du jour (true/false)' })
  async getToday(
    @Query('staffMembershipId') staffMembershipId: string,
    @Query('notify') notify: string | undefined,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const shouldNotify = notify === 'true' || notify === '1';
    const effectiveMembershipId = staffMembershipId || membership.id; // ✅ Utiliser membership ID du staff connecté par défaut
    
    if (shouldNotify) {
      try {
        await this.appointmentService.notifyTodayAppointments(userId, effectiveMembershipId);
      } catch (error) {
        Logger.error(`[APPOINTMENT] Erreur dans notifyTodayAppointments:`, error);
      }
    }
    
    return this.appointmentService.getTodayAppointments(userId, effectiveMembershipId);
  }

  @Get('upcoming')
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'RDV à venir' })
  async getUpcoming(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.getAll({ upcoming: true, limit: 100 }, userId);
  }

  @Get('stats')
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Statistiques des RDV' })
  @ApiQuery({ name: 'startDate', required: false })
  @ApiQuery({ name: 'endDate', required: false })
  async getStats(
    @Query('startDate') startDate: string,
    @Query('endDate') endDate: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.getStats(userId, startDate, endDate);
  }

  @Get('slots/available')
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Créneaux disponibles' })
  async getAvailableSlots(
    @Query() query: GetAvailableSlotsDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<SlotInfo[]> {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.getAvailableSlots(query, userId);
  }

  @Get(':id')
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Détails d\'un RDV' })
  @ApiParam({ name: 'id', type: Number })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.getById(id, userId);
  }

  @Patch(':id')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Modifier un RDV' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAppointmentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.update(id, dto, userId);
  }

  @Patch(':id/confirm')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Confirmer un RDV' })
  async confirm(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfirmAppointmentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.confirm(id, userId, membership);
  }

  @Patch(':id/check-in')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Marquer le patient comme arrivé' })
  async checkIn(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CheckInDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.checkIn(id, userId);
  }

  @Patch(':id/start')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Démarrer la consultation' })
  async start(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.start(id, userId);
  }

  @Patch(':id/complete')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Terminer le RDV' })
  @ApiQuery({ name: 'consultationId', required: false, type: Number })
  async complete(
    @Param('id', ParseIntPipe) id: number,
    @Query('consultationId') consultationId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.complete(id, userId, consultationId);
  }

  @Patch(':id/cancel')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Annuler un RDV' })
  async cancel(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CancelAppointmentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.cancel(id, dto, userId, membership);
  }

  @Patch(':id/no-show')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Marquer comme absent' })
  async markNoShow(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.markNoShow(id, userId);
  }

  @Patch(':id/reschedule')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Reporter un RDV' })
  async reschedule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RescheduleAppointmentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.reschedule(id, dto, userId);
  }

  @Delete(':id')
  @RequiredRoles(...APPOINTMENT_DELETE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un RDV' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    await this.appointmentService.delete(id, userId);
  }

  // ==================== Plannings ====================

  @Post('schedules')
  @RequiredRoles(...APPOINTMENT_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer un planning récurrent' })
  async createSchedule(
    @Body() dto: CreateRecurringScheduleDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.createSchedule(dto, userId, membership);
  }

  @Get('schedules/list')
  @RequiredRoles(...APPOINTMENT_READ_ROLES)
  @ApiOperation({ summary: 'Lister les plannings' })
  @ApiQuery({ name: 'membershipId', required: false, type: String })
  async getSchedules(
    @GetMembership() membership: StaffMembership,
    @Query('membershipId') membershipId?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.getSchedules(membershipId, userId);
  }

  @Patch('schedules/:id')
  @RequiredRoles(...APPOINTMENT_UPDATE_ROLES)
  @ApiOperation({ summary: 'Modifier un planning' })
  async updateSchedule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateRecurringScheduleDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.updateSchedule(id, dto, userId);
  }

  @Delete('schedules/:id')
  @RequiredRoles(...APPOINTMENT_DELETE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un planning' })
  async deleteSchedule(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    await this.appointmentService.deleteSchedule(id, userId);
  }

  // ==================== Exceptions ====================

  @Post('exceptions')
  @RequiredRoles(...APPOINTMENT_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer une exception de planning (congé, etc.)' })
  async createException(
    @Body() dto: CreateScheduleExceptionDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.appointmentService.createException(dto, userId, membership);
  }

  @Delete('exceptions/:id')
  @RequiredRoles(...APPOINTMENT_DELETE_ROLES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer une exception' })
  async deleteException(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    await this.appointmentService.deleteException(id, userId);
  }
}


