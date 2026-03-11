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
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { NurseMedicationAdministrationService } from './nurse-medication-administration.service';
import { CreateNurseMedicationAdministrationDto } from './dto/create-nurse-medication-administration.dto';
import { UpdateNurseMedicationAdministrationDto } from './dto/update-nurse-medication-administration.dto';
import { GetNurseMedicationAdministrationsDto } from './dto/get-nurse-medication-administrations.dto';
import { NurseMedicationAdministrationResponseDto } from './dto/nurse-medication-administration-response.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  NURSE_READ_ROLES,
  NURSE_ACTION_ROLES,
  ADMIN_ONLY_ROLES,
  SENIOR_NURSING_ROLES,
  NURSING_SUPERVISORY_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { PaginationInterceptor } from '../common/interceptors/pagination.interceptor';
@ApiTags('Nurse Medication Administration')
@ApiBearerAuth()
@UseStaffGuards()
@Controller('nurse/medication-administrations')
export class NurseMedicationAdministrationController {
  constructor(
    private readonly medicationAdministrationService: NurseMedicationAdministrationService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_ACTION_ROLES)
  @ApiOperation({ summary: 'Enregistrer une administration de médicament' })
  @ApiResponse({
    status: 201,
    description: 'Administration de médicament enregistrée avec succès',
    type: NurseMedicationAdministrationResponseDto,
  })
  @ApiResponse({ status: 403, description: 'Accès refusé - Rôle insuffisant' })
  async create(
    @Body() createDto: CreateNurseMedicationAdministrationDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseMedicationAdministrationResponseDto> {
    const administration =
      await this.medicationAdministrationService.createAdministration(
        createDto,
        membership,
      );
    return administration as any;
  }

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...NURSE_READ_ROLES)
  @UseInterceptors(PaginationInterceptor)
  @ApiOperation({
    summary:
      'Récupérer toutes les administrations de médicaments avec pagination',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste des administrations de médicaments',
  })
  async findAll(
    @Query() query: GetNurseMedicationAdministrationsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    return await this.medicationAdministrationService.findAllPaginated(
      query,
      membership,
    );
  }

  @Get(':id')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: 'Récupérer une administration de médicament par ID',
  })
  @ApiParam({ name: 'id', description: "ID de l'administration" })
  @ApiResponse({
    status: 200,
    description: 'Administration de médicament trouvée',
    type: NurseMedicationAdministrationResponseDto,
  })
  @ApiResponse({ status: 404, description: 'Administration non trouvée' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseMedicationAdministrationResponseDto> {
    const administration =
      await this.medicationAdministrationService.findOne(id, membership);
    return administration as any;
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...SENIOR_NURSING_ROLES)
  @ApiOperation({ summary: 'Mettre à jour une administration de médicament' })
  @ApiParam({ name: 'id', description: "ID de l'administration" })
  @ApiResponse({
    status: 200,
    description: 'Administration mise à jour',
    type: NurseMedicationAdministrationResponseDto,
  })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Vous ne pouvez modifier que vos propres administrations',
  })
  @ApiResponse({ status: 404, description: 'Administration non trouvée' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateNurseMedicationAdministrationDto,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseMedicationAdministrationResponseDto> {
    const administration =
      await this.medicationAdministrationService.updateAdministration(
        id,
        updateDto,
        membership,
      );
    return administration as any;
  }

  @Delete(':id')
  @RequiredRoles(...NURSING_SUPERVISORY_ROLES)
  @ApiOperation({ summary: 'Supprimer une administration de médicament' })
  @ApiParam({ name: 'id', description: "ID de l'administration" })
  @ApiResponse({ status: 200, description: 'Administration supprimée' })
  @ApiResponse({
    status: 403,
    description:
      'Accès refusé - Vous ne pouvez supprimer que vos propres administrations',
  })
  @ApiResponse({ status: 404, description: 'Administration non trouvée' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<{ message: string }> {
    await this.medicationAdministrationService.removeAdministration(
      id,
      membership,
    );
    return { message: 'Administration de médicament supprimée avec succès' };
  }

  @Get('patient/:patientId/date/:date')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer les administrations d'un patient pour une date donnée",
  })
  @ApiParam({ name: 'patientId', description: 'ID du patient' })
  @ApiParam({ name: 'date', description: 'Date (YYYY-MM-DD)' })
  @ApiResponse({
    status: 200,
    description: 'Administrations du patient pour la date',
    type: [NurseMedicationAdministrationResponseDto],
  })
  async findByPatientAndDate(
    @Param('patientId', ParseIntPipe) patientId: number,
    @Param('date') date: string,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseMedicationAdministrationResponseDto[]> {
    const administrations =
      await this.medicationAdministrationService.findByPatientAndDate(
        patientId,
        date,
        membership,
      );
    return administrations as any;
  }

  @Get('ordonnance/:ordonnanceId')
  @RequiredRoles(...NURSE_READ_ROLES)
  @ApiOperation({
    summary: 'Récupérer les administrations pour une ordonnance',
  })
  @ApiParam({ name: 'ordonnanceId', description: "ID de l'ordonnance" })
  @ApiResponse({
    status: 200,
    description: "Administrations pour l'ordonnance",
    type: [NurseMedicationAdministrationResponseDto],
  })
  async findByOrdonnance(
    @Param('ordonnanceId', ParseIntPipe) ordonnanceId: number,
    @GetMembership() membership: StaffMembership,
  ): Promise<NurseMedicationAdministrationResponseDto[]> {
    const administrations =
      await this.medicationAdministrationService.findByOrdonnance(
        ordonnanceId,
        membership,
      );
    return administrations as any;
  }
}
