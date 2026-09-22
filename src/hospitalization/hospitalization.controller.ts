import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Request,
  Query,
  Patch,
  Delete,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { HospitalizationService } from './hospitalization.service';
import { CreateHospitalizationDto } from './dto/create-hospitalization.dto';
import { DischargeHospitalizationDto } from './dto/discharge-hospitalization.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  HOSPITALIZATION_CREATE_ROLES,
  HOSPITALIZATION_READ_ROLES,
  HOSPITALIZATION_UPDATE_ROLES,
  HOSPITALIZATION_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { Quota } from '../quota/decorators/quota.decorator';
import { QuotaGuard } from '../quota/guards/quota.guard';
import { QuotaModuleType } from '../quota/quota.types';
import { HospitalizationFollowUpService } from './followup.service';

@ApiTags('Hospitalizations')
@Controller('hospitalizations')
@ApiBearerAuth()
@UseStaffGuards()
export class HospitalizationController {
  constructor(
    private readonly hospitalizationService: HospitalizationService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly followupService: HospitalizationFollowUpService,
  ) {}

  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({
    summary: 'Get all hospitalizations (pagination cursor-based)',
  })
  @ApiQuery({
    name: 'patientId',
    required: false,
    description: 'Filter by patient ID',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    description: 'Page number (fallback if cursor not provided)',
  })
  @ApiQuery({ name: 'limit', required: false, description: 'Items per page' })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description: 'Cursor for cursor-based pagination',
  })
  async findAll(
    @GetMembership() membership: StaffMembership,
    @Query('patientId') patientId?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const userContext = { userId, structureId: membership.structureId };
    if (patientId) {
      return this.hospitalizationService.findByPatient(
        +patientId,
        userContext as any,
        membership,
      );
    }
    return this.hospitalizationService.findAll(userContext as any, membership);
  }

  // ✅ IMPORTANT : Routes stats AVANT :id pour éviter que "stats" soit interprété comme un ID
  @Get('stats/critiques')
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: 'Liste des patients en état critique' })
  async getPatientsCritiques(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const critiques = await this.hospitalizationService.getPatientsCritiques(
      userId,
      membership,
    );
    return {
      message: 'Patients critiques récupérés avec succès',
      data: critiques,
    };
  }

  @Get('stats/by-department')
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: "Statistiques d'hospitalisation par département" })
  async getHospitalizationStatsByDepartment(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const userContext = { userId, structureId: membership.structureId };
    const stats = await this.hospitalizationService.getHospitalizationStatsByDepartment(
      userContext as any,
      startDate,
      endDate,
    );
    return {
      message: "Statistiques d'hospitalisation par département récupérées",
      data: stats,
    };
  }

  @Get('stats/current-patients')
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: 'Patients actuellement hospitalisés par département' })
  async getCurrentHospitalizedPatients(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const userContext = { userId, structureId: membership.structureId };
    const stats =
      await this.hospitalizationService.getCurrentHospitalizedPatientsByDepartment(
        userContext as any,
        membership,
      );
    return {
      message: 'Patients hospitalisés récupérés',
      data: stats,
    };
  }

  @Get('stats/fin')
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: "Statistiques des hospitalisations terminées (décès, sorties, transferts, sorties forcées)" })
  async getTerminatedStats(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const stats = await this.hospitalizationService.getTerminatedHospitalizationsStats(
      userId,
      membership,
    );
    return {
      message: 'Statistiques des hospitalisations terminées récupérées',
      data: stats,
    };
  }

  @Get('stats/sorties-prevues')
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: "Liste des sorties prévues aujourd'hui" })
  async getSortiesPrevues(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const sorties = await this.hospitalizationService.getSortiesPrevues(
      userId,
      membership,
    );
    return {
      message: 'Sorties prévues récupérées avec succès',
      data: sorties,
    };
  }

  @Get(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: 'Get hospitalization by id' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const userContext = { userId, structureId: membership.structureId };
    return this.hospitalizationService.findOne(
      id,
      userContext as any,
      membership,
    );
  }

  @Post()
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.HOSPITALIZATIONS)
  @RequireDepartmentScope()
  @RequiredRoles(...HOSPITALIZATION_CREATE_ROLES)
  @ApiOperation({ summary: 'Create a new hospitalization' })
  async create(
    @Body() createHospitalizationDto: CreateHospitalizationDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.hospitalizationService.create(
      createHospitalizationDto,
      membership,
      userId,
    );
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...HOSPITALIZATION_UPDATE_ROLES)
  @ApiOperation({ summary: 'Update hospitalization information' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateData: Partial<CreateHospitalizationDto>,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.hospitalizationService.update(
      id,
      updateData,
      membership,
      userId,
    );
    return {
      message: 'Hospitalisation mise à jour avec succès',
      data: result,
    };
  }

  @Delete(':id')
  @RequiredRoles(...HOSPITALIZATION_DELETE_ROLES)
  @ApiOperation({ summary: 'Delete a hospitalization' })
  async delete(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.hospitalizationService.delete(id, membership, userId);
  }

  // ── v6.0: Actions de statut dédiées ──

  @Patch(':id/pending-discharge')
  @RequiredRoles(...HOSPITALIZATION_UPDATE_ROLES)
  @ApiOperation({ summary: 'Mettre en attente de sortie' })
  async setPendingDischarge(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.hospitalizationService.setPendingDischarge(id, userId, membership);
    return { message: 'Patient mis en attente de sortie', data: result };
  }

  @Patch(':id/discharge')
  @RequireDepartmentScope()
  @RequiredRoles(...HOSPITALIZATION_UPDATE_ROLES)
  @ApiOperation({ summary: 'Terminer une hospitalisation (sortie, décès, sortie forcée)' })
  async dischargePatient(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: DischargeHospitalizationDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.hospitalizationService.dischargePatient(
      id,
      body.dischargeType,
      body.summary || '',
      { id: userId } as any,
      body.dischargeDate,
      {
        finalDiagnoses: body.finalDiagnoses,
        causeOfDeath: body.causeOfDeath,
      },
    );
    return { message: 'Hospitalisation terminée', data: result };
  }

  @Patch(':id/transfer')
  @RequiredRoles(...HOSPITALIZATION_UPDATE_ROLES)
  @ApiOperation({ summary: 'Transférer le patient' })
  async transferPatient(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { transferDetails?: string; transferDate?: Date },
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.hospitalizationService.transferPatient(id, userId, membership, body.transferDetails, body.transferDate);
    return { message: 'Patient transféré', data: result };
  }

  @Patch(':id/reopen')
  @RequiredRoles(...HOSPITALIZATION_UPDATE_ROLES)
  @ApiOperation({ summary: 'Rouvrir une hospitalisation' })
  async reopenHospitalization(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.hospitalizationService.reopenHospitalization(id, userId, membership);
    return { message: 'Hospitalisation rouverte', data: result };
  }

  // ── v6.0: Contexte clinique d'une hospitalisation ──

  @Get(':id/clinical-context')
  @RequiredRoles(...HOSPITALIZATION_READ_ROLES)
  @ApiOperation({ summary: 'Contexte clinique agrégé pour le suivi' })
  async getClinicalContext(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const hosp = await this.hospitalizationService.findOne(
      id,
      { id: userId } as any,
      membership,
    );
    const { items: followups, total: followupsCount } =
      await this.followupService.findRecentByHospitalization(
        id,
        3,
        membership,
        userId,
      );

    const originConsultation = hosp.originConsultation;
    const doctorIdentity = hosp.responsibleDoctorMembership?.identity;

    return {
      hospitalizationId: hosp.id,
      patientId: hosp.patient?.id,
      patientName: `${hosp.patient?.firstName || ''} ${hosp.patient?.lastName || ''}`.trim(),
      admissionReason: hosp.admissionReason,
      admissionDate: hosp.admissionDate,
      status: hosp.status,
      roomType: hosp.roomType,
      originConsultation: originConsultation ? {
        id: originConsultation.id,
        motif: (originConsultation as any).motifEtPlaintes,
        diagnosticPrincipal: (originConsultation as any).diagnosticPrincipal,
        outcome: (originConsultation as any).outcome,
      } : null,
      department: hosp.department,
      responsibleDoctor: doctorIdentity
        ? `${doctorIdentity.prenom || ''} ${doctorIdentity.nom || ''}`.trim()
        : null,
      lastFollowup: followups.length > 0 ? {
        id: (followups[0] as any).id,
        dateTime: (followups[0] as any).dateTime,
        soap: (followups[0] as any).soap,
        analyseIA: (followups[0] as any).analyseIA,
      } : null,
      followupsCount,
      // Les 3 derniers suivis pour le contexte d'évolution
      recentFollowups: followups.slice(0, 3).map((f: any) => ({
        id: f.id,
        dateTime: f.dateTime,
        evolution: f.soap?.appreciation?.evolution,
        diagnostics: f.soap?.appreciation?.diagnostics,
        commentaireClinique: f.soap?.appreciation?.commentaireClinique,
      })),
    };
  }
}
