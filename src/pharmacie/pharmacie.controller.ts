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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
} from '@nestjs/swagger';
import { PharmacieService } from './pharmacie.service';
import { CreateMedicamentDto } from './dto/create-medicament.dto';
import { CreateDispensationDto } from './dto/create-dispensation.dto';
import { DispenserDto } from './dto/dispenser.dto';
import { CreateEntreeDto } from './dto/create-entree.dto';
import { AnnulerDispensationDto } from './dto/annuler-dispensation.dto';
import {
  RequiredRoles,
  RoleBasedGuard,
} from '../security/guards/role-based.guard';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import { MembershipGuard } from '../staff/guards/membership.guard';
import { TenantIsolationGuard } from '../common/guards/tenant-isolation.guard';
import {
  RequireDepartmentScope,
  DepartmentScopeGuard,
} from '../staff/guards/department-scope.guard';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  MEDICATION_CREATE_ROLES,
  MEDICATION_READ_ROLES,
  MEDICATION_UPDATE_ROLES,
  MEDICATION_DELETE_ROLES,
  STOCK_MANAGEMENT_ROLES,
  DISPENSATION_CREATE_ROLES,
  DISPENSATION_DISPENSE_ROLES,
  DISPENSATION_READ_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { PharmacyGuard } from '../subscription/guards/pharmacy.guard';
import { RequirePharmacyAccess } from '../subscription/guards/pharmacy.guard';

@ApiTags('Pharmacie')
@ApiBearerAuth('JWT')
@UseGuards(
  SecureAuthGuard,
  MembershipGuard,
  TenantIsolationGuard,
  DepartmentScopeGuard,
  RoleBasedGuard,
  PharmacyGuard,
)
@RequirePharmacyAccess()
@Controller('pharmacie')
export class PharmacieController {
  constructor(
    private readonly pharmacieService: PharmacieService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ========== MÉDICAMENTS ==========

  @Post('medicaments')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: MEDICATION_CREATE_ROLES,
    capabilities: [
      Capability.CATALOG_WRITE_PHARMACY,
      Capability.PRICE_WRITE_PHARMACY,
    ],
  })
  @ApiOperation({ summary: 'Créer un médicament' })
  async createMedicament(
    @Body() dto: CreateMedicamentDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.createMedicament(dto, userId);
  }

  @Get('medicaments')
  @RequiredRoles(...MEDICATION_READ_ROLES)
  @ApiOperation({ summary: 'Lister les médicaments' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  async getMedicaments(
    @Query('page') page: string = '1',
    @Query('limit') limit: string = '10',
    @Query('cursor') cursor?: string,
    @Query('search') search?: string,
    @GetMembership() membership?: StaffMembership,
  ) {
    if (!membership) {
      throw new Error('Membership context is required to list medicaments');
    }
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getMedicaments(
      userId,
      parseInt(page),
      parseInt(limit),
      search,
      cursor,
    );
  }

  @Get('medicaments/:id')
  @RequiredRoles(...MEDICATION_READ_ROLES)
  @ApiOperation({ summary: 'Détails d\'un médicament' })
  async getMedicament(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getMedicament(id, userId);
  }

  @Put('medicaments/:id')
  @UseGuards(RolesOrCapabilitiesGuard)
  @AllowRolesOrCapabilities({
    roles: MEDICATION_UPDATE_ROLES,
    capabilities: [
      Capability.CATALOG_WRITE_PHARMACY,
      Capability.PRICE_WRITE_PHARMACY,
    ],
  })
  @ApiOperation({ summary: 'Modifier un médicament' })
  async updateMedicament(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: Partial<CreateMedicamentDto>,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.updateMedicament(id, dto, userId);
  }

  @Delete('medicaments/:id')
  @RequiredRoles(...MEDICATION_DELETE_ROLES)
  @ApiOperation({ summary: 'Supprimer un médicament (ADMIN_HOPITAL uniquement)' })
  async deleteMedicament(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    await this.pharmacieService.deleteMedicament(id, userId);
    return { message: 'Médicament supprimé avec succès' };
  }

  // ========== STOCKS ==========

  @Get('stocks')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Lister les stocks avec pagination' })
  @ApiQuery({
    name: 'medicamentId',
    required: false,
    type: Number,
    description: 'Filtrer par médicament',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    description: 'Numéro de page',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    description: 'Nombre d\'éléments par page',
  })
  @ApiQuery({
    name: 'stockFaible',
    required: false,
    type: String,
    description: 'Filtrer uniquement les stocks faibles (true/false)',
  })
  async getStocks(
    @GetMembership() membership: StaffMembership,
    @Query('medicamentId') medicamentId?: number,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('stockFaible') stockFaible?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getStocks(userId, {
      medicamentId: medicamentId ? Number(medicamentId) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      stockFaible: stockFaible === 'true' || stockFaible === '1',
    });
  }

  @Get('stocks/alertes')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Stocks faibles (alertes)' })
  async getStocksFaibles(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getStocksFaibles(userId);
  }

  // ========== ENTRÉES DE STOCK ==========

  @Post('entrees')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Créer une entrée de stock' })
  async createEntree(
    @Body() dto: CreateEntreeDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.createEntree(
      dto,
      userId,
      membership.id,
    );
  }

  @Patch('entrees/:id/valider')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Valider une entrée de stock' })
  async validerEntree(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.validerEntree(
      id,
      userId,
      membership.id,
    );
  }

  // ========== DISPENSATIONS ==========

  @Post('dispensations')
  @RequireDepartmentScope()
  @RequiredRoles(...DISPENSATION_CREATE_ROLES)
  @ApiOperation({ summary: 'Créer une dispensation' })
  async creerDispensation(
    @Body() dto: CreateDispensationDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.creerDispensation(
      dto,
      userId,
      membership.id,
    );
  }

  @Post('dispensations/:id/dispenser')
  @RequiredRoles(...DISPENSATION_DISPENSE_ROLES)
  @ApiOperation({ summary: 'Effectuer la dispensation' })
  async dispenser(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DispenserDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.dispenser(
      id,
      dto,
      userId,
      membership.id,
    );
  }

  @Patch('dispensations/:id/annuler')
  @RequiredRoles(...DISPENSATION_DISPENSE_ROLES)
  @ApiOperation({ summary: 'Annuler une dispensation en attente' })
  async annulerDispensation(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AnnulerDispensationDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.annulerDispensation(
      id,
      dto,
      userId,
      membership.id,
    );
  }

  @Get('dispensations/ordonnance/:ordonnanceId')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Dispensations d\'une ordonnance' })
  async getDispensationsByOrdonnance(
    @Param('ordonnanceId', ParseIntPipe) ordonnanceId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getDispensationsByOrdonnance(
      ordonnanceId,
      userId,
    );
  }

  @Get('dispensations/patient/:patientId')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Historique dispensations patient' })
  async getDispensationsByPatient(
    @Param('patientId', ParseIntPipe) patientId: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getDispensationsByPatient(
      patientId,
      userId,
    );
  }

  @Get('dispensations/:id')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Détails d\'une dispensation' })
  async getDispensation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getDispensation(id, userId);
  }

  @Get('dispensations')
  @RequiredRoles(...DISPENSATION_READ_ROLES)
  @ApiOperation({ summary: 'Liste paginée des dispensations' })
  @ApiQuery({ name: 'patientId', required: false, type: Number })
  @ApiQuery({ name: 'ordonnanceId', required: false, type: Number })
  @ApiQuery({ name: 'statut', required: false, type: String })
  @ApiQuery({ name: 'search', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  async getDispensations(
    @GetMembership() membership: StaffMembership,
    @Query('patientId') patientId?: number,
    @Query('ordonnanceId') ordonnanceId?: number,
    @Query('statut') statut?: string,
    @Query('search') search?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getDispensations(userId, {
      patientId: patientId ? Number(patientId) : undefined,
      ordonnanceId: ordonnanceId ? Number(ordonnanceId) : undefined,
      statut: statut as any,
      search,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Get('inventaires')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Liste paginée des inventaires' })
  @ApiQuery({ name: 'statut', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  async getInventaires(
    @GetMembership() membership: StaffMembership,
    @Query('statut') statut?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getInventaires(userId, {
      statut: statut as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Get('sorties')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Liste paginée des sorties de stock' })
  @ApiQuery({ name: 'type', required: false, type: String })
  @ApiQuery({ name: 'statut', required: false, type: String })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'cursor', required: false, type: String })
  async getSorties(
    @GetMembership() membership: StaffMembership,
    @Query('type') type?: string,
    @Query('statut') statut?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('cursor') cursor?: string,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    return await this.pharmacieService.getSorties(userId, {
      type: type as any,
      statut: statut as any,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
      cursor,
    });
  }

  @Get('stats/overview')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Statistiques globales de la pharmacie' })
  async getStats(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const stats = await this.pharmacieService.getPharmacieStats(userId);
    return {
      message: 'Statistiques pharmacie récupérées avec succès',
      data: stats,
    };
  }

  @Get('stats/ruptures')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Liste des médicaments en rupture de stock' })
  async getRupturesStock(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const ruptures = await this.pharmacieService.getRupturesStock(userId);
    return {
      message: 'Ruptures de stock récupérées avec succès',
      data: ruptures,
    };
  }

  @Get('stats/peremptions')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Liste des médicaments proches de la péremption (<30j)' })
  async getPeremptionsProches(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const peremptions = await this.pharmacieService.getPeremptionsProches(userId);
    return {
      message: 'Péremptions proches récupérées avec succès',
      data: peremptions,
    };
  }

  @Get('stats/top-dispensations')
  @RequiredRoles(...STOCK_MANAGEMENT_ROLES)
  @ApiOperation({ summary: 'Top 10 des médicaments les plus dispensés ce mois' })
  async getTopDispensations(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(membership.structureId);
    const top = await this.pharmacieService.getTopDispensations(userId);
    return {
      message: 'Top dispensations récupérées avec succès',
      data: top,
    };
  }

}
