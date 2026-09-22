import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  ParseIntPipe,
  Patch,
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
import { ConsultationService } from './consultation.service';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { UpdateConsultationDto } from './dto/update-consultation.dto';
import { GetConsultationsDto } from './dto/get-consultations.dto';
import { ValiderConsultationDto } from './dto/valider-consultation.dto';
import { ConsultationResponseDto } from './dto/consultation-response.dto';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import {
  OwnershipGuard,
  RequireOwnership,
} from '../common/guards/ownership.guard';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  CONSULTATION_CREATE_ROLES,
  CONSULTATION_READ_ROLES,
  CONSULTATION_UPDATE_ROLES,
  CONSULTATION_DELETE_ROLES,
  CONSULTATION_VALIDATE_ROLES,
} from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { ANALYTICS_DEPARTMENT_ROLES } from '../staff/permissions/role-groups';
import { getAccessibleDepartmentIds } from '../staff/utils/department-access.util';
import {
  MedicalSearchService,
  SearchScope,
} from '../search/services/medical-search.service';
import { MedicalSearchDto } from '../search/dto/medical-search.dto';
import { Quota } from '../quota/decorators/quota.decorator';
import { QuotaGuard } from '../quota/guards/quota.guard';
import { QuotaModuleType } from '../quota/quota.types';

@ApiTags('Consultations')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('consultations')
export class ConsultationController {
  constructor(
    private readonly consultationService: ConsultationService,
    private readonly legacyService: LegacyCompatibilityService,
    private readonly medicalSearchService: MedicalSearchService,
  ) {}

  // ✅ CRÉATION - MEDECIN_SIMPLE et au-dessus
  @Post()
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.CONSULTATIONS)
  @RequireDepartmentScope()
  @RequiredRoles(...CONSULTATION_CREATE_ROLES)
  @ApiOperation({
    summary: 'Créer une consultation',
    description: 'Permet aux médecins de créer une nouvelle consultation',
  })
  @ApiBody({
    type: CreateConsultationDto,
    description: 'Données de la consultation à créer',
  })
  @ApiResponse({
    status: 201,
    type: ConsultationResponseDto,
    description: 'Consultation créée avec succès',
  })
  @ApiResponse({ status: 403, description: 'Accès refusé' })
  async create(
    @GetMembership() membership: StaffMembership,
    @Body() dto: CreateConsultationDto,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    // Utiliser directement le membership ID (UUID) du nouveau système
    return await this.consultationService.create(dto, membership, userId);
  }

  // ✅ LECTURE - Tous sauf MEDECIN_STAGIAIRE, INFIRMIER_STAGIAIRE
  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...CONSULTATION_READ_ROLES)
  @ApiOperation({
    summary: 'Lister les consultations avec pagination et filtres',
    description:
      'Accessible aux médecins, infirmiers et administrateurs locaux',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: 'number',
    description: 'Numéro de page',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: 'number',
    description: "Nombre d'éléments par page",
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: 'string',
    description: 'Terme de recherche',
  })
  @ApiQuery({
    name: 'startDate',
    required: false,
    type: 'string',
    description: 'Date de début (YYYY-MM-DD)',
  })
  @ApiQuery({
    name: 'endDate',
    required: false,
    type: 'string',
    description: 'Date de fin (YYYY-MM-DD)',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste paginée des consultations',
  })
  async getConsultations(
    @GetMembership() membership: StaffMembership,
    @Query() query: GetConsultationsDto,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.consultationService.findAllPaginated(userId, query, membership);
  }

  // 🔎 ALIAS DE COMPATIBILITÉ — le frontend appelle `GET /api/consultations/search`
  // (endpoint canonique : `GET /api/search/consultations`). Déclaré AVANT `:id`
  // pour ne pas être capturé comme un identifiant (sinon ParseIntPipe → 400).
  // Délègue au MÊME service de recherche : comportement identique.
  @Get('search')
  @RequiredRoles(...ANALYTICS_DEPARTMENT_ROLES)
  @ApiOperation({
    summary:
      'Recherche médicale multicritère (alias de /api/search/consultations)',
  })
  async searchConsultations(
    @GetMembership() membership: StaffMembership,
    @Query() dto: MedicalSearchDto,
  ) {
    const tenantId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const scope: SearchScope = {
      tenantId,
      allowedDepartmentIds: getAccessibleDepartmentIds(membership),
    };
    return this.medicalSearchService.search(scope, dto);
  }

  // ✅ LECTURE DÉTAILLÉE - Médecins, infirmiers, pharmaciens et admins locaux
  @Get(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...CONSULTATION_READ_ROLES)
  @ApiOperation({
    summary: "Obtenir les détails d'une consultation",
    description:
      "Récupère les informations détaillées d'une consultation par son ID",
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID de la consultation',
  })
  @ApiResponse({
    status: 200,
    type: ConsultationResponseDto,
    description: 'Détails de la consultation',
  })
  @ApiResponse({ status: 404, description: 'Consultation non trouvée' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.consultationService.findOne(id, userId, membership);
  }

  // ✅ MODIFICATION - MEDECIN_SIMPLE et au-dessus
  @Put(':id')
  @RequireDepartmentScope()
  @UseGuards(OwnershipGuard)
  @RequireOwnership(true)
  // NOTE: Role-based check intentionally handled in service (ownership + admin)
  // Removed @RequiredRoles to avoid duplicate/incorrect RoleBasedGuard denial in some cases
  @ApiOperation({
    summary: 'Mettre à jour une consultation',
    description:
      'Permet aux médecins et administrateurs de modifier une consultation',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID de la consultation à modifier',
  })
  @ApiBody({
    type: UpdateConsultationDto,
    description: 'Données de modification de la consultation',
  })
  @ApiResponse({
    status: 200,
    type: ConsultationResponseDto,
    description: 'Consultation mise à jour avec succès',
  })
  @ApiResponse({ status: 404, description: 'Consultation non trouvée' })
  @ApiResponse({ status: 403, description: 'Accès refusé' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateConsultationDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.consultationService.update(id, dto, membership, userId);
  }

  // ✅ SUPPRESSION - MEDECIN_SIMPLE et au-dessus
  @Delete(':id')
  @RequireDepartmentScope()
  @RequiredRoles(...CONSULTATION_DELETE_ROLES)
  @ApiOperation({
    summary: 'Supprimer une consultation',
    description:
      'Supprime une consultation. Réservé aux médecins et admins locaux.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID de la consultation à supprimer',
  })
  @ApiResponse({
    status: 200,
    description: 'Consultation supprimée avec succès',
  })
  @ApiResponse({ status: 404, description: 'Consultation non trouvée' })
  @ApiResponse({ status: 403, description: 'Accès refusé' })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return await this.consultationService.remove(id, membership, userId);
  }

  // ✅ VALIDATION - MEDECIN_SIMPLE et au-dessus
  @Patch(':id/valider')
  @RequireDepartmentScope()
  @RequiredRoles(...CONSULTATION_VALIDATE_ROLES)
  @ApiOperation({
    summary: 'Valider une consultation',
    description: 'Permet aux médecins de valider une consultation',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID de la consultation à valider',
  })
  @ApiBody({
    type: ValiderConsultationDto,
    description: 'Données de validation',
  })
  @ApiResponse({ status: 200, description: 'Consultation validée avec succès' })
  @ApiResponse({ status: 404, description: 'Consultation non trouvée' })
  async validerConsultation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
    @Body() dto: ValiderConsultationDto,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.consultationService.validerConsultation(
      id,
      membership,
      userId,
      dto,
    );
  }

  // ✅ EXAMENS - Tous sauf MEDECIN_STAGIAIRE, INFIRMIER_STAGIAIRE
  @Get(':id/examens')
  @RequiredRoles(...CONSULTATION_READ_ROLES)
  @ApiOperation({
    summary: "Lister les examens d'une consultation",
    description: 'Récupère tous les examens associés à une consultation',
  })
  @ApiResponse({ status: 200, description: 'Liste des examens récupérée' })
  async getExamensByConsultation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.consultationService.getExamensByConsultationId(
      id,
      userId,
      membership,
    );
  }

  // ✅ ORDONNANCES - Tous sauf MEDECIN_STAGIAIRE, INFIRMIER_STAGIAIRE
  @Get(':id/ordonnances')
  @RequiredRoles(...CONSULTATION_READ_ROLES)
  @ApiOperation({
    summary: "Lister les ordonnances d'une consultation",
    description: 'Récupère toutes les ordonnances associées à une consultation',
  })
  @ApiResponse({ status: 200, description: 'Liste des ordonnances récupérée' })
  async getOrdonnancesByConsultation(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    return this.consultationService.getOrdonnancesByConsultationId(
      id,
      userId,
      membership,
    );
  }
}
