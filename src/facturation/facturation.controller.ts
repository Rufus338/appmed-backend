import { UseGuards } from '@nestjs/common';
import { AllowRolesOrCapabilities } from '../staff/decorators/allow-roles-or-capabilities.decorator';
import { RolesOrCapabilitiesGuard } from '../staff/guards/roles-or-capabilities.guard';
import { Capability } from '../staff/entities/membership-capability.entity';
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
import { CreatePaiementGroupeDto } from './dto/create-paiement-groupe.dto';
import { CreateRemiseDto } from './dto/create-remise.dto';
import { CreateRemiseGroupeeDto } from './dto/create-remise-groupee.dto';
import { CreateCautionDto, RembourserCautionDto, DeduireCautionDto } from './dto/create-caution.dto';
import { CreateTarifDto, UpdateTarifDto } from './dto/create-tarif.dto';
import { CreateAssuranceDto, UpdateAssuranceDto } from './dto/create-assurance.dto';
import { CompteFinancierService } from './compte-financier.service';
import { AssuranceCalculationService } from './assurance-calculation.service';
import { PaymentAuthorizationService } from './payment-authorization.service';
import { DevisService } from './devis.service';
import { PackageMedicalService } from './package-medical.service';
import { CaisseService } from './caisse.service';
import { StatistiqueService } from './statistique.service';
import { CreateDevisDto, UpdateDevisDto, ValiderDevisDto } from './dto/create-devis.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { StatutFacture } from './facture.entity';
import { ModePaiement } from './paiement.entity';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import {
  BILLING_CREATE_ROLES,
  BILLING_READ_ROLES,
  BILLING_UPDATE_ROLES,
  BILLING_VALIDATE_ROLES,
  BILLING_DISCOUNT_ROLES,
  BILLING_DELETE_ROLES,
  BILLING_REFUND_ROLES,
  BILLING_CAUTION_ROLES,
  BILLING_REPORT_ROLES,
  BILLING_EXPORT_ROLES,
  PRICE_MANAGE_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@ApiTags('Finances & Facturation')
@ApiBearerAuth('JWT')
@UseStaffGuards()
// AuditInterceptor est maintenant global, pas besoin de @UseInterceptors
@Controller('facturation')
export class FacturationController {
  constructor(
    private readonly facturationService: FacturationService,
    private readonly compteFinancierService: CompteFinancierService,
    private readonly assuranceCalculationService: AssuranceCalculationService,
    private readonly paymentAuthorizationService: PaymentAuthorizationService,
    private readonly devisService: DevisService,
    private readonly packageMedicalService: PackageMedicalService,
    private readonly caisseService: CaisseService,
    private readonly statistiqueService: StatistiqueService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ========== FACTURES ==========

  @Post('factures')
  @RequireDepartmentScope()
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Créer une facture manuelle' })
  async createFacture(
    @Body() dto: CreateFactureDto,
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
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Lister les factures' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiQuery({ name: 'patientId', required: false, type: Number })
  @ApiQuery({ name: 'nomClient', required: false, type: String })
  @ApiQuery({ name: 'statut', required: false, enum: StatutFacture })
  @ApiQuery({
    name: 'onlyUnpaid',
    required: false,
    type: Boolean,
    description:
      'Créances uniquement : factures dont le solde restant > 0 (partielles incluses)',
  })
  async getFactures(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('cursor') cursor?: string,
    @Query('patientId') patientId?: string,
    @Query('nomClient') nomClient?: string,
    @Query('statut') statut?: StatutFacture,
    @Query('onlyUnpaid') onlyUnpaid?: string,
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
      onlyUnpaid === 'true' || onlyUnpaid === '1',
      nomClient,
    );
  }

  @Get('patients/:patientId/factures-a-payer')
  @RequireDepartmentScope()
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({
    summary:
      "Factures à payer d'un patient (impayées ou partiellement payées)",
  })
  async getFacturesAPayer(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.facturationService.getFactures(
      userId,
      1,
      200,
      patientId,
      undefined,
      undefined,
      true,
    );
    return {
      message: 'Factures à payer récupérées avec succès',
      total: result.total,
      data: result.items,
    };
  }

  @Get('patients-avec-factures')
  @RequireDepartmentScope()
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({
    summary:
      'Patients ayant des factures (vue agrégée par patient pour l’onglet Factures)',
  })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getPatientsAvecFactures(
    @GetMembership() membership: StaffMembership,
    @Query('search') search?: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.facturationService.getPatientsAvecFactures(
      userId,
      search,
      parseInt(page),
      parseInt(limit),
    );
    return {
      message: 'Patients avec factures récupérés avec succès',
      ...result,
    };
  }

  @Get('factures/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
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
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Modifier une facture (brouillon uniquement)' })
  async updateFacture(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: Partial<CreateFactureDto>,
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

  @Patch('factures/:id/annuler')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: "Annuler une facture (sauf si deja payee)" })
  async annulerFacture(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.annulerFacture(
      id,
      userId,
      membership.id,
    );
  }

  // ========== GÉNÉRATION AUTOMATIQUE ==========

  @Post('factures/dispensation/:dispensationId')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Générer facture depuis dispensation' })
  async genererFactureDispensation(
    @Param('dispensationId', ParseIntPipe) dispensationId: number,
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
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Enregistrer un paiement' })
  async enregistrerPaiement(
    @Body() dto: CreatePaiementDto,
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

  @Post('paiements/groupes')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({
    summary:
      'Enregistrer un paiement groupé : plusieurs factures du même patient en une fois',
  })
  async enregistrerPaiementsGroupes(
    @Body() dto: CreatePaiementGroupeDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.enregistrerPaiementsGroupes(
      dto,
      userId,
      membership.id,
    );
  }

  @Get('paiements')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Historique des paiements encaissés' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  @ApiQuery({ name: 'modePaiement', required: false, type: String })
  @ApiQuery({ name: 'patientId', required: false, type: Number })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getPaiementsHistorique(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('modePaiement') modePaiement?: string,
    @Query('patientId') patientId?: string,
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '20',
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const result = await this.facturationService.getPaiementsHistorique(
      userId,
      {
        startDate: startDate ? new Date(startDate) : undefined,
        endDate: endDate ? new Date(endDate) : undefined,
        modePaiement: (modePaiement as ModePaiement) || undefined,
        patientId: patientId ? parseInt(patientId) : undefined,
        page: parseInt(page),
        limit: parseInt(limit),
      },
    );
    return { message: 'Historique des paiements récupéré', ...result };
  }

  @Get('paiements/facture/:factureId')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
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
  @RequiredRoles(...BILLING_DISCOUNT_ROLES)
  @ApiOperation({
    summary:
      'Appliquer une remise (super admin, admin hôpital, médecin directeur, comptable)',
  })
  async appliquerRemise(
    @Param('factureId', ParseIntPipe) factureId: number,
    @Body() dto: CreateRemiseDto,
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
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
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

  @Post('remises/groupes')
  @RequiredRoles(...BILLING_DISCOUNT_ROLES)
  @ApiOperation({
    summary:
      'Appliquer une remise groupée à plusieurs factures non payées d’un même patient',
  })
  async appliquerRemisesGroupees(
    @Body() dto: CreateRemiseGroupeeDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.appliquerRemisesGroupees(
      dto,
      userId,
      membership.id,
    );
  }

  @Post('remises/groupes/simuler')
  @RequiredRoles(...BILLING_DISCOUNT_ROLES)
  @ApiOperation({
    summary:
      'Simuler une remise groupée (validation inline : dépassement + ventilation prévisualisée)',
  })
  async simulerRemisesGroupees(
    @Body() dto: CreateRemiseGroupeeDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.simulerRemiseGroupee(dto, userId);
  }

  @Get('factures/:id/pdf')
  @RequiredRoles(...BILLING_EXPORT_ROLES)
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
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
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
      isActive: isActive !== undefined ? (isActive === 'true' || isActive === '1') : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Post('tarifs')
  @RequiredRoles(...PRICE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Creer un tarif dans le catalogue' })
  async createTarif(
    @Body() dto: CreateTarifDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.createTarif(dto, userId);
  }

  @Put('tarifs/:id')
  @RequiredRoles(...PRICE_MANAGE_ROLES)
  @ApiOperation({ summary: 'Modifier un tarif' })
  async updateTarif(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateTarifDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.updateTarif(id, dto, userId);
  }

  @Delete('tarifs/:id')
  @RequiredRoles(...BILLING_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer un tarif' })
  async deleteTarif(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    await this.facturationService.deleteTarif(id, userId);
    return { message: 'Tarif supprime avec succes' };
  }

  @Get('assurances')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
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
      isActive: isActive !== undefined ? (isActive === 'true' || isActive === '1') : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Post('assurances')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Creer une assurance' })
  async createAssurance(
    @Body() dto: CreateAssuranceDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.createAssurance(dto, userId);
  }

  @Put('assurances/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Modifier une assurance' })
  async updateAssurance(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAssuranceDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.updateAssurance(id, dto, userId);
  }

  // ========== PRISES EN CHARGE ==========

  @Get('prises-en-charge/patient/:patientId')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: 'Prises en charge d un patient' })
  async getPrisesEnCharge(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.assuranceCalculationService.getPrisesEnCharge(patientId, userId);
  }

  @Post('prises-en-charge')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: 'Creer une prise en charge' })
  async createPriseEnCharge(
    @Body() dto: any,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.assuranceCalculationService.createPriseEnCharge({
      ...dto,
      userId,
      dateDebut: new Date(dto.dateDebut),
      dateFin: dto.dateFin ? new Date(dto.dateFin) : undefined,
    });
  }

  @Post('factures/:factureId/calculer-repartition')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: "Calculer la repartition assurance/patient d'une facture" })
  async calculerRepartition(
    @Param('factureId', ParseIntPipe) factureId: number,
    @Body('priseEnChargeId') priseEnChargeId: number | undefined,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const facture = await this.facturationService.getFacture(factureId, userId);
    return await this.assuranceCalculationService.calculerRepartition(facture, priseEnChargeId);
  }

  // ========== STATISTIQUES ADMIN ==========

  @Get('statistiques')
  @RequiredRoles(...BILLING_REPORT_ROLES)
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
  @RequiredRoles(...BILLING_REPORT_ROLES)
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

  // ========== CA PAR ACTIVITÉ (source de revenu) ==========

  @Get('stats/par-activite')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({
    summary:
      'Chiffre d’affaires par activité (CA facturé, encaissé, créances, contribution)',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'YYYY-MM-DD' })
  async getStatsParActivite(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    const stats = await this.statistiqueService.getStatsParActivite(
      userId,
      start,
      end,
    );
    return {
      message: 'Chiffre d’affaires par activité récupéré avec succès',
      data: stats,
    };
  }

  @Get('stats/par-activite/evolution')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({
    summary:
      'Évolution mensuelle du chiffre d’affaires par activité (facturé / encaissé)',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'YYYY-MM-DD' })
  async getEvolutionParActivite(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    const stats = await this.statistiqueService.getEvolutionParActivite(
      userId,
      start,
      end,
    );
    return {
      message: 'Évolution du chiffre d’affaires par activité récupérée avec succès',
      data: stats,
    };
  }

  // ========== REMISES (TRAÇABILITÉ & COMPTABILITÉ) ==========

  @Get('stats/remises')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({
    summary:
      'Rapport des remises : total, répartition par auteur (qui), par type et par mois',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'YYYY-MM-DD' })
  async getStatsRemises(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const dateDebut = startDate ? new Date(startDate) : undefined;
    const dateFin = endDate ? new Date(endDate) : undefined;
    const stats = await this.statistiqueService.getStatistiquesRemises(
      userId,
      dateDebut,
      dateFin,
    );
    return {
      message: 'Rapport des remises récupéré avec succès',
      data: stats,
    };
  }

  @Get('remises/audit')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({
    summary:
      'Audit détaillé des remises (date, auteur, facture, montant initial, remise, solde final)',
  })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'YYYY-MM-DD' })
  @ApiQuery({ name: 'membershipId', required: false, type: String })
  async getAuditRemises(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('membershipId') membershipId?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const stats = await this.statistiqueService.getAuditRemises(
      userId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
      membershipId,
    );
    return {
      message: 'Audit des remises récupéré avec succès',
      data: stats,
    };
  }

  // ========== CAUTIONS ==========

  @Post('cautions')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: "Creer une caution d'hospitalisation" })
  async createCaution(
    @Body() dto: CreateCautionDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.createCaution(
      dto,
      userId,
      membership.id,
    );
  }

  @Get('cautions')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: 'Lister les cautions' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'patientId', required: false, type: Number })
  @ApiQuery({ name: 'statut', required: false, type: String })
  @ApiQuery({ name: 'hospitalizationId', required: false, type: Number })
  async getCautions(
    @GetMembership() membership: StaffMembership,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('patientId') patientId?: number,
    @Query('statut') statut?: string,
    @Query('hospitalizationId') hospitalizationId?: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getCautions(userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      patientId: patientId ? Number(patientId) : undefined,
      statut: statut as any,
      hospitalizationId: hospitalizationId ? Number(hospitalizationId) : undefined,
    });
  }

  @Get('cautions/stats/resume')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({ summary: "Statistiques des cautions" })
  async getStatistiquesCautions(
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getStatistiquesCautions(userId);
  }

  @Get('cautions/:id')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: "Details d'une caution" })
  async getCaution(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.getCaution(id, userId);
  }

  @Post('cautions/:id/deduire')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: "Deduire un montant d'une caution" })
  async deduireCaution(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DeduireCautionDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.deduireCaution(
      id,
      dto,
      userId,
      membership.id,
    );
  }

  @Post('cautions/:id/rembourser')
  @RequiredRoles(...BILLING_REFUND_ROLES)
  @ApiOperation({ summary: "Rembourser une caution" })
  async rembourserCaution(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RembourserCautionDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.facturationService.rembourserCaution(
      id,
      dto,
      userId,
      membership.id,
    );
  }

  // ========== COMPTES FINANCIERS ==========

  @Get('comptes')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({ summary: 'Lister les comptes financiers des patients' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'statut', required: false, type: String })
  async getComptesFinanciers(
    @GetMembership() membership: StaffMembership,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string,
    @Query('statut') statut?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.compteFinancierService.getComptes(userId, {
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      statut: statut as any,
    });
  }

  @Get('comptes/:id')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({ summary: "Detail d'un compte financier patient" })
  async getCompteFinancier(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.compteFinancierService.getCompte(id, userId);
  }

  @Post('comptes/patient/:patientId')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: "Creer ou recuperer le compte financier d'un patient" })
  async getOrCreateCompteFinancier(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.compteFinancierService.getOrCreateCompte(userId, patientId);
  }

  @Post('comptes/:compteId/recalculer')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Recalculer la synthese du compte financier' })
  async recalculerCompteFinancier(
    @Param('compteId', ParseIntPipe) compteId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.compteFinancierService.recalculerCompte(compteId, userId);
  }

  @Post('comptes/:compteId/lier-facture/:factureId')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Lier une facture a un compte financier' })
  async lierFactureAuCompte(
    @Param('compteId', ParseIntPipe) compteId: number,
    @Param('factureId', ParseIntPipe) factureId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    await this.compteFinancierService.lierFacture(compteId, factureId, userId);
    return { message: 'Facture liee au compte financier' };
  }

  // ========== AUTORISATION AVANT REALISATION ==========

  // ========== DEVIS ==========

  @Post('devis')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Creer un devis' })
  async createDevis(@Body() dto: CreateDevisDto, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.create(dto, userId, membership.id);
  }

  @Get('devis')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Lister les devis' })
  async getDevis(@GetMembership() membership: StaffMembership, @Query('page') page?: number, @Query('limit') limit?: number, @Query('statut') statut?: string) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.findAll(userId, { page: page ? Number(page) : undefined, limit: limit ? Number(limit) : undefined, statut: statut as any });
  }

  @Get('devis/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Detail d un devis' })
  async getDevisById(@Param('id', ParseIntPipe) id: number, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.findOne(id, userId);
  }

  @Put('devis/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Modifier un devis' })
  async updateDevis(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDevisDto, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.update(id, dto, userId);
  }

  @Post('devis/:id/valider')
  @RequiredRoles(...BILLING_VALIDATE_ROLES)
  @ApiOperation({ summary: 'Valider un devis' })
  async validerDevis(@Param('id', ParseIntPipe) id: number, @Body() dto: ValiderDevisDto, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.valider(id, dto, userId, membership.id);
  }

  @Post('devis/:id/refuser')
  @RequiredRoles(...BILLING_VALIDATE_ROLES)
  @ApiOperation({ summary: 'Refuser un devis' })
  async refuserDevis(@Param('id', ParseIntPipe) id: number, @Body('motif') motif: string, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.refuser(id, userId, motif);
  }

  @Post('devis/:id/transformer-en-facture')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Transformer un devis valide en facture' })
  async transformerDevisEnFacture(@Param('id', ParseIntPipe) id: number, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.devisService.transformerEnFacture(id, userId, membership.id);
  }

  // ========== PACKAGES MEDICAUX ==========

  @Post('packages')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Creer un package medical' })
  async createPackage(@Body() dto: any, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.packageMedicalService.create({ ...dto, userId });
  }

  @Get('packages')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Lister les packages medicaux' })
  async getPackages(@GetMembership() membership: StaffMembership, @Query('categorie') categorie?: string) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.packageMedicalService.findAll(userId, categorie);
  }

  @Get('packages/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Detail d un package' })
  async getPackage(@Param('id', ParseIntPipe) id: number, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.packageMedicalService.findOne(id, userId);
  }

  @Put('packages/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_UPDATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Modifier un package' })
  async updatePackage(@Param('id', ParseIntPipe) id: number, @Body() dto: any, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.packageMedicalService.update(id, userId, dto);
  }

  @Delete('packages/:id')
  @RequiredRoles(...BILLING_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer un package' })
  async deletePackage(@Param('id', ParseIntPipe) id: number, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    await this.packageMedicalService.delete(id, userId);
    return { message: 'Package supprime' };
  }

  @Post('packages/:packageId/generer-facture/:patientId')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Generer une facture depuis un package medical' })
  async genererFacturePackage(@Param('packageId', ParseIntPipe) packageId: number, @Param('patientId', ParseIntPipe) patientId: number, @GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.packageMedicalService.genererFacture(packageId, patientId, userId, membership.id);
  }

  @Post('autoriser/patient/:patientId')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: "Verifier si un acte peut etre realise (controle financier)" })
  @ApiQuery({ name: 'montantEstime', required: false, type: Number })
  @ApiQuery({ name: 'acteType', required: false, type: String })
  @ApiQuery({ name: 'isUrgence', required: false, type: String })
  async verifierAutorisation(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
    @Query('montantEstime') montantEstime?: string,
    @Query('acteType') acteType?: string,
    @Query('isUrgence') isUrgence?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.paymentAuthorizationService.authorize(
      patientId,
      userId,
      {
        montantEstime: montantEstime ? Number(montantEstime) : undefined,
        acteType,
        isUrgence: isUrgence === 'true',
      },
    );
  }

  // ========== CAISSE ==========

  @Post('caisse/ouvrir')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Ouvrir la caisse journalière' })
  async ouvrirCaisse(
    @Body('fondInitial') fondInitial: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.caisseService.ouvrir(userId, membership.id, fondInitial);
  }

  @Post('caisse/:id/fermer')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_CREATE_ROLES,
    capabilities: [Capability.CASH_RECEIVE],
  })
  @ApiOperation({ summary: 'Fermer la caisse' })
  async fermerCaisse(
    @Param('id', ParseIntPipe) id: number,
    @Body('soldeReel') soldeReel: number,
    @Body('notes') notes: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.caisseService.fermer(id, userId, membership.id, soldeReel, notes);
  }

  @Get('caisse')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Lister les caisses' })
  async listerCaisses(
    @GetMembership() membership: StaffMembership,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.caisseService.lister(userId, page || 1, limit || 20);
  }

  @Get('caisse/jour')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Caisse du jour' })
  async caisseDuJour(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.caisseService.caisseDuJour(userId);
  }

  @Get('caisse/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Détail d\'une caisse' })
  async detailCaisse(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.caisseService.detail(id, userId);
  }

  // ========== STATS PAR PROFESSIONNEL ==========

  @Get('statistiques/par-professionnel')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({ summary: 'Statistiques par professionnel de santé' })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getStatsByProfessionnel(
    @GetMembership() membership: StaffMembership,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.statistiqueService.getStatsByProfessionnel(
      userId,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  // ========== RAPPORTS ASSURANCES ==========

  @Get('stats/assurances')
  @RequiredRoles(...BILLING_REPORT_ROLES)
  @ApiOperation({ summary: 'Rapport financier par assurance' })
  @ApiQuery({ name: 'assuranceId', required: false, type: Number })
  @ApiQuery({ name: 'startDate', required: false, type: String })
  @ApiQuery({ name: 'endDate', required: false, type: String })
  async getStatsAssurances(
    @GetMembership() membership: StaffMembership,
    @Query('assuranceId') assuranceId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.statistiqueService.getStatsAssurances(
      userId,
      assuranceId ? parseInt(assuranceId) : undefined,
      startDate ? new Date(startDate) : undefined,
      endDate ? new Date(endDate) : undefined,
    );
  }

  // ========== PATIENTS PAR ASSURANCE ==========

  @Get('assurances/:id/patients')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Liste des patients couverts par une assurance' })
  async getPatientsByAssurance(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.facturationService.getPatientsByAssurance(id, userId);
  }

  // ========== LISTE PATIENTS PAR ASSURANCE (FINANCE) ==========

  @Get('assurances/:id/factures')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: BILLING_READ_ROLES,
    capabilities: [Capability.CASH_RECEIVE, Capability.CASH_REFUND],
  })
  @ApiOperation({ summary: 'Factures liees a une assurance' })
  async getFacturesByAssurance(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.facturationService.getFacturesByAssurance(id, userId);
  }

  @Post('assurances/:id/regler')
  @RequiredRoles(...BILLING_CAUTION_ROLES)
  @ApiOperation({ summary: 'Enregistrer un reglement d assurance' })
  async enregistrerPaiementAssurance(
    @Param('id', ParseIntPipe) id: number,
    @Body('montant') montant: number,
    @Body('datePaiement') datePaiement: string,
    @Body('reference') reference: string,
    @Body('notes') notes: string,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.facturationService.enregistrerPaiementAssurance(
      id, montant, datePaiement || new Date().toISOString(),
      userId, membership.id, reference, notes,
    );
  }
}
