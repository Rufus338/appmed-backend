import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  ParseIntPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { NurseObservationService } from './nurse-observation.service';
import { CreateNurseObservationDto } from './dto/create-nurse-observation.dto';
import { UpdateNurseObservationDto } from './dto/update-nurse-observation.dto';
import { GetNurseObservationsDto } from './dto/get-nurse-observations.dto';
import { CreateNurseObservationBatchDto } from './dto/create-nurse-observation-batch.dto';
import { NurseObservation } from './nurse-observation.entity';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { NURSE_READ_ROLES, NURSE_ACTION_ROLES, ADMIN_ONLY_ROLES } from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@ApiTags('Observations Infirmières')
@ApiBearerAuth()
@UseStaffGuards()
@Controller('nurse-observations')
export class NurseObservationController {
  constructor(
    private readonly nurseObservationService: NurseObservationService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Créer une nouvelle observation infirmière' })
  @ApiResponse({ status: 201, description: 'Observation créée avec succès.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  async create(
    @Body() createDto: CreateNurseObservationDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseObservation> {
    return await this.nurseObservationService.createObservation(
      createDto,
      membership,
    );
  }

  @Post('batch')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Créer plusieurs observations en une seule fois' })
  @ApiResponse({ status: 201, description: 'Observations créées avec succès.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  async createBatch(
    @Body() batchDto: CreateNurseObservationBatchDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseObservation[]> {
    return await this.nurseObservationService.createBatch(
      batchDto.observations,
      membership,
    );
  }

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les observations infirmières avec pagination',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des observations récupérée avec succès.',
  })
  async findAll(
    @Query() query: GetNurseObservationsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    return await this.nurseObservationService.findAllPaginated(
      query,
      membership,
    );
  }

  @Get(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({ summary: 'Récupérer une observation infirmière par ID' })
  @ApiParam({ name: 'id', description: "ID de l'observation" })
  @ApiResponse({ status: 200, description: 'Observation trouvée.' })
  @ApiResponse({ status: 404, description: 'Observation non trouvée.' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseObservation> {
    return await this.nurseObservationService.findOne(id, membership);
  }

  @Get('patient/:patientId/abnormal')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer les observations anormales d'un patient",
  })
  @ApiParam({ name: 'patientId', description: 'ID du patient' })
  @ApiResponse({
    status: 200,
    description: 'Observations anormales récupérées avec succès.',
  })
  async findAbnormalByPatient(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseObservation[]> {
    return await this.nurseObservationService.findAbnormalByPatient(
      patientId,
      membership,
    );
  }

  @Get('patient/:patientId/vital-signs/:parametre')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer l'historique des signes vitaux d'un patient",
  })
  @ApiParam({ name: 'patientId', description: 'ID du patient' })
  @ApiParam({ name: 'parametre', description: 'Type de paramètre vital' })
  @ApiQuery({
    name: 'days',
    description: "Nombre de jours d'historique",
    required: false,
  })
  @ApiResponse({ status: 200, description: 'Historique récupéré avec succès.' })
  async getVitalSignsHistory(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Param('parametre') parametre: string,
    @GetMembership() membership: StaffMembership,
    @Query('days') days?: number,
  ): Promise<NurseObservation[]> {
    return await this.nurseObservationService.findVitalSignsHistory(
      patientId,
      parametre,
      days,
      membership,
    );
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Modifier une observation infirmière' })
  @ApiParam({ name: 'id', description: "ID de l'observation" })
  @ApiResponse({
    status: 200,
    description: 'Observation modifiée avec succès.',
  })
  @ApiResponse({ status: 404, description: 'Observation non trouvée.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateNurseObservationDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseObservation> {
    return await this.nurseObservationService.updateObservation(
      id,
      updateDto,
      membership,
    );
  }

  @Delete(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Supprimer une observation infirmière' })
  @ApiParam({ name: 'id', description: "ID de l'observation" })
  @ApiResponse({
    status: 204,
    description: 'Observation supprimée avec succès.',
  })
  @ApiResponse({ status: 404, description: 'Observation non trouvée.' })
  @ApiResponse({ status: 403, description: 'Accès refusé.' })
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<void> {
    await this.nurseObservationService.removeObservation(id, membership);
  }
}
