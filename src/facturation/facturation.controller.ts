import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  ParseIntPipe,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { FacturationService } from './facturation.service';
import { CreateFactureDto } from './dto/create-facture.dto';
import { CreatePaiementDto } from './dto/create-paiement.dto';
import { CreateRemiseDto } from './dto/create-remise.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { StatutFacture } from './facture.entity';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  BILLING_CREATE_ROLES,
  BILLING_READ_ROLES,
  BILLING_UPDATE_ROLES,
  BILLING_VALIDATE_ROLES,
  BILLING_DELETE_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@ApiTags('Facturation')
@ApiBearerAuth('JWT')
@UseStaffGuards()
// AuditInterceptor est maintenant global, pas besoin de @UseInterceptors
@Controller('facturation')
export class FacturationController {
  constructor(
    private readonly facturationService: FacturationService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ========== FACTURES ==========

  @Post('factures')
  @RequireDepartmentScope()
  @RequiredRoles(...BILLING_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer une facture manuelle' })
  async createFacture(
    @Body() dto: CreateFactureDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.createFacture(
      dto,
      userId,
      membership.id,
    );
  }

  @Get('factures')
  @RequireDepartmentScope()
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: 'Lister les factures' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiQuery({ name: 'patientId', required: false, type: Number })
  @ApiQuery({ name: 'statut', required: false, enum: StatutFacture })
  async getFactures(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('cursor') cursor?: string,
    @Query('patientId') patientId?: string,
    @Query('statut') statut?: StatutFacture,
    @GetMembership() membership?: StaffMembership,
  ) {
    const userId = membership
      ? await this.legacyService.getUserIdFromStructureId(
          membership.structureId,
        )
      : undefined;
    return await this.facturationService.getFactures(
      userId!,
      parseInt(page),
      parseInt(limit),
      patientId ? parseInt(patientId) : undefined,
      statut,
      cursor,
    );
  }

  @Get('factures/:id')
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: "Détails d'une facture" })
  async getFacture(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getFacture(id, userId);
  }

  @Put('factures/:id')
  @RequiredRoles(...BILLING_UPDATE_ROLES)
  @ApiOperation({ summary: 'Modifier une facture (brouillon uniquement)' })
  async updateFacture(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: Partial<CreateFactureDto>,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const role = membership.getActiveRoles()[0]?.role || StaffRole.SECRETAIRE;
    return await this.facturationService.updateFacture(
      id,
      dto,
      userId,
      membership.id,
      role as any,
    );
  }

  @Delete('factures/:id')
  @RequiredRoles(...BILLING_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer une facture (brouillon uniquement)' })
  async deleteFacture(
    @Param('id', ParseIntPipe) id: number,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const role =
      membership.getActiveRoles()[0]?.role || StaffRole.ADMIN_HOPITAL;
    await this.facturationService.deleteFacture(id, userId, membership.id, role as any);
    return { message: 'Facture supprimée avec succès' };
  }

  @Patch('factures/:id/valider')
  @RequiredRoles(...BILLING_VALIDATE_ROLES)
  @ApiOperation({ summary: 'Valider une facture' })
  async validerFacture(
    @Param('id', ParseIntPipe) id: number,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.validerFacture(
      id,
      userId,
      membership.id,
    );
  }

  // ========== GÉNÉRATION AUTOMATIQUE ==========

  @Post('factures/dispensation/:dispensationId')
  @RequiredRoles(...BILLING_CREATE_ROLES)
  @ApiOperation({ summary: 'Générer facture depuis dispensation' })
  async genererFactureDispensation(
    @Param('dispensationId', ParseIntPipe) dispensationId: number,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.genererFactureDispensation(
      dispensationId,
      userId,
      membership.id,
    );
  }

  // ========== PAIEMENTS ==========

  @Post('paiements')
  @RequiredRoles(...BILLING_CREATE_ROLES)
  @ApiOperation({ summary: 'Enregistrer un paiement' })
  async enregistrerPaiement(
    @Body() dto: CreatePaiementDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.enregistrerPaiement(
      dto,
      userId,
      membership.id,
    );
  }

  @Get('paiements/facture/:factureId')
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: "Paiements d'une facture" })
  async getPaiementsByFacture(
    @Param('factureId', ParseIntPipe) factureId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getPaiementsByFacture(
      factureId,
      userId,
    );
  }

  // ========== REMISES ==========

  @Post('factures/:factureId/remises')
  @RequiredRoles(...BILLING_VALIDATE_ROLES)
  @ApiOperation({ summary: 'Appliquer une remise' })
  async appliquerRemise(
    @Param('factureId', ParseIntPipe) factureId: number,
    @Body() dto: CreateRemiseDto,
    @GetIdentity() identity: Identity,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.appliquerRemise(
      factureId,
      dto,
      userId,
      membership.id,
    );
  }

  @Get('factures/:factureId/remises')
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: "Remises d'une facture" })
  async getRemisesByFacture(
    @Param('factureId', ParseIntPipe) factureId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const facture = await this.facturationService.getFacture(factureId, userId);
    return facture.remises || [];
  }

  @Get('factures/:id/pdf')
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: 'Exporter facture en PDF' })
  async exportFacturePDF(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
    @Res() res: Response,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const pdfBuffer = await this.facturationService.genererPDF(id, userId);

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename=facture-${id}.pdf`,
      'Content-Length': pdfBuffer.length,
    });

    res.send(pdfBuffer);
  }

  @Get('tarifs')
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: 'Liste paginée des tarifs' })
  @ApiQuery({ name: 'type', required: false, type: String })
  @ApiQuery({ name: 'isActive', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  async getTarifs(
    @GetMembership() membership: StaffMembership,
    @Query('type') type?: string,
    @Query('isActive') isActive?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getTarifs(userId, {
      type,
      isActive: isActive === 'true' || isActive === '1',
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Get('assurances')
  @RequiredRoles(...BILLING_CREATE_ROLES)
  @ApiOperation({ summary: 'Liste paginée des assurances' })
  @ApiQuery({ name: 'isActive', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  async getAssurances(
    @GetMembership() membership: StaffMembership,
    @Query('isActive') isActive?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getAssurances(userId, {
      isActive: isActive === 'true' || isActive === '1',
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  // ========== STATISTIQUES ADMIN ==========

  @Get('statistiques')
  @RequiredRoles(...BILLING_READ_ROLES)
  @ApiOperation({ summary: 'Statistiques de facturation pour les admins' })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: String,
    description: 'Date de début (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    type: String,
    description: 'Date de fin (YYYY-MM-DD)',
  })
  async getStatistiquesFacturation(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getStatistiquesFacturation(
      userId,
      start,
      end,
    );
  }

  @Get('stats/moyens-paiement')
  @RequiredRoles(...BILLING_CREATE_ROLES)
  @ApiOperation({ summary: 'Statistiques des moyens de paiement' })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: String,
    description: 'YYYY-MM-DD',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    type: String,
    description: 'YYYY-MM-DD',
  })
  async getStatsMoyensPaiement(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    const stats = await this.facturationService.getStatsMoyensPaiement(
      userId,
      start,
      end,
    );
    return {
      message: 'Statistiques des moyens de paiement récupérées avec succès',
      data: stats,
    };
  }
}
