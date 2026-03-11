import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Res,
  ParseIntPipe,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { OrdonnanceService } from './ordonnance.service';
import { CreateOrdonnanceDto } from './dto/create-ordonnance.dto';
import { UpdateOrdonnanceDto } from './dto/update-ordonnance.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  PRESCRIPTION_READ_ROLES,
  PRESCRIPTION_CREATE_ROLES,
  PRESCRIPTION_UPDATE_ROLES,
  PRESCRIPTION_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@ApiTags('Ordonnances')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('ordonnances')
export class OrdonnanceController {
  constructor(
    private readonly ordonnanceService: OrdonnanceService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({ summary: 'Lister toutes les ordonnances' })
  async getAll(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const res = await this.ordonnanceService.findByUser(userId);
    return res; // {items,total,page,limit,totalPages}
  }

  @Get('consultation/:id')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({ summary: "Lister les ordonnances d'une consultation" })
  async getByConsultation(
    @Param('id') consultationId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const ordonnances = await this.ordonnanceService.getOrdonnancesByConsultationId(
      consultationId,
      userId,
    );
    // ordonnances est déjà { message, data: OrdonnanceResponseDto[] }
    return ordonnances;
  }

  @Get('patient/:id')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({ summary: "Lister les ordonnances d'un patient" })
  async getByPatient(
    @Param('id') patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return this.ordonnanceService.getOrdonnancesByPatientId(patientId, userId);
  }

  @Get('consultation/:id/export.csv')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: "Exporter les ordonnances d'une consultation (CSV)",
  })
  async exportCsv(
    @Param('id', ParseIntPipe) consultationId: number,
    @GetMembership() membership: StaffMembership,
    @Res() res: Response,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const buffer = await this.ordonnanceService.exportCsvByConsultation(
      consultationId,
      userId,
    );
    res
      .type('text/csv')
      .set(
        'Content-Disposition',
        'attachment; filename="ordonnances_consultation_' +
          consultationId +
          '.csv"',
      )
      .send(buffer);
  }

  @Get('consultation/:id/export.pdf')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({
    summary: "Exporter les ordonnances d'une consultation (PDF)",
  })
  async exportPdf(
    @Param('id', ParseIntPipe) consultationId: number,
    @GetMembership() membership: StaffMembership,
    @Res() res: Response,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const buffer = await this.ordonnanceService.exportPdfByConsultation(
      consultationId,
      userId,
    );
    res
      .type('application/pdf')
      .set(
        'Content-Disposition',
        'attachment; filename="ordonnances_consultation_' +
          consultationId +
          '.pdf"',
      )
      .send(buffer);
  }

  @Post()
  @RequireDepartmentScope()
  @RequiredRoles(...PRESCRIPTION_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer une nouvelle ordonnance' })
  @ApiBody({ type: CreateOrdonnanceDto })
  async create(
    @Body() createDto: CreateOrdonnanceDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const created = await this.ordonnanceService.create(createDto, membership, userId);
    return {
      message: 'Ordonnance créée avec succès',
      data: created,
    };
  }

  @Post('follow-up/:followUpId')
  @RequireDepartmentScope()
  @RequiredRoles(...PRESCRIPTION_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer une ordonnance pour un suivi d\'hospitalisation' })
  @ApiBody({ type: CreateOrdonnanceDto })
  async createForFollowUp(
    @Param('followUpId', ParseIntPipe) followUpId: number,
    @Body() createDto: CreateOrdonnanceDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const created = await this.ordonnanceService.createForFollowUp(createDto, followUpId, membership, userId);
    return {
      message: 'Ordonnance créée avec succès pour le suivi',
      data: created,
    };
  }

  @Patch(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...PRESCRIPTION_UPDATE_ROLES)
  @ApiOperation({ summary: 'Mettre à jour une ordonnance' })
  @ApiBody({ type: UpdateOrdonnanceDto })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateDto: UpdateOrdonnanceDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const updated = await this.ordonnanceService.update(id, updateDto, membership, userId);
    return {
      message: 'Ordonnance mise à jour avec succès',
      data: updated,
    };
  }

  @Get(':id')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({ summary: "Détail d'une ordonnance" })
  async getOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const res = await this.ordonnanceService.getOne(id, userId);
    return { message: 'Ordonnance récupérée', data: res };
  }

  @Delete(':id')
  @RequiredRoles(...PRESCRIPTION_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer une ordonnance' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    await this.ordonnanceService.remove(id, membership, userId);
    return { message: 'Ordonnance supprimée avec succès' };
  }

  @Get(':id/medicaments')
  @RequiredRoles(...PRESCRIPTION_READ_ROLES)
  @ApiOperation({ summary: 'Lister les médicaments d\'une ordonnance (paginé)' })
  async listMedicaments(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    // Lecture non paramétrée; les query params sont gérés dans le service via request (optionnel)
    return this.ordonnanceService.listMedicaments(id, userId);
  }

}
