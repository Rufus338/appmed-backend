import {
  Controller,
  Post,
  Get,
  Param,
  Patch,
  Delete,
  Body,
  Query,
  ParseIntPipe,
  UseInterceptors,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { CacheInterceptor, CacheKey, CacheTTL } from '@nestjs/cache-manager';
import { PatientService } from './patient.service';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { GetPatientsDto } from './dto/get-patients.dto';
import { TransferPatientDto } from './dto/transfer-patient.dto';
import {
  ApiBearerAuth,
  ApiTags,
  ApiOperation,
  ApiQuery,
  ApiParam,
  ApiBody,
  ApiResponse,
} from '@nestjs/swagger';
import {
  RoleBasedGuard,
  RequiredRoles,
} from '../security/guards/role-based.guard';
import {
  DepartmentScopeGuard,
  RequireDepartmentScope,
} from '../staff/guards/department-scope.guard';
import { GetIdentity } from '../auth/decorators/get-identity.decorator';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  PATIENT_CREATE_ROLES,
  PATIENT_READ_ROLES,
  PATIENT_UPDATE_ROLES,
  PATIENT_DELETE_ROLES,
  PATIENT_TRANSFER_ROLES,
  DATA_EXPORT_ROLES,
} from '../staff/permissions/role-groups';
import { PatientResponseDto } from './dto/patient-response.dto';
import { Quota } from '../quota/decorators/quota.decorator';
import { QuotaGuard } from '../quota/guards/quota.guard';
import { QuotaModuleType } from '../quota/quota.types';
import { CreatePatientVitalsDto } from './dto/create-patient-vitals.dto';

@ApiTags('Patients')
@ApiBearerAuth('JWT')
@UseStaffGuards()
@Controller('patients')
export class PatientController {
  constructor(
    private readonly patientService: PatientService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  // ✅ CRÉATION - Médecins, secrétaires, direction médicale
  @Post()
  @UseGuards(QuotaGuard)
  @Quota(QuotaModuleType.PATIENTS)
  @RequireDepartmentScope()
  @RequiredRoles(...PATIENT_CREATE_ROLES)
  @ApiOperation({
    summary: 'Créer un patient',
    description:
      'Permet aux médecins, secrétaires et admins locaux de créer un nouveau patient',
  })
  @ApiBody({
    type: CreatePatientDto,
    description: 'Données du patient à créer',
  })
  @ApiResponse({
    status: 201,
    type: PatientResponseDto,
    description: 'Patient créé avec succès',
  })
  @ApiResponse({ status: 403, description: 'Accès refusé' })
  async create(
    @GetMembership() membership: StaffMembership,
    @Body() dto: CreatePatientDto,
  ) {
    const staff =
      await this.legacyService.convertMembershipToLegacyStaff(membership);
    return await this.patientService.create(dto, staff);
  }

  // ✅ LECTURE - Médecins, secrétaires, infirmiers, labo, pharmaciens, admins locaux
  @Get()
  @RequireDepartmentScope()
  @RequiredRoles(...PATIENT_READ_ROLES)
  @UseInterceptors(CacheInterceptor)
  @CacheKey('all_patients_paginated')
  @CacheTTL(300)
  @ApiOperation({
    summary: 'Lister les patients avec pagination, tri et recherche',
    description:
      'Retourne une liste paginée de patients avec options de recherche et tri. Accessible aux médecins, secrétaires, infirmiers et admins locaux.',
  })
  @ApiQuery({
    name: 'page',
    required: false,
    type: Number,
    example: 1,
    description: 'Numéro de page (défaut: 1)',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    type: Number,
    example: 10,
    description: 'Nombre de résultats par page (défaut: 10)',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    example: 'Jean',
    description: 'Recherche par nom, prénom ou sexe',
  })
  @ApiQuery({
    name: 'sort',
    required: false,
    type: String,
    example: 'DESC',
    description: 'Ordre de tri: ASC ou DESC (défaut: DESC)',
  })
  @ApiQuery({
    name: 'sex',
    required: false,
    type: String,
    example: 'M',
    description: 'Filtrer par sexe (M, F, ou autre)',
  })
  @ApiQuery({
    name: 'archived',
    required: false,
    type: Boolean,
    example: false,
    description:
      'Filtrer par archivage (true pour archivés, false pour actifs)',
  })
  @ApiQuery({
    name: 'gender',
    required: false,
    type: String,
    example: 'male',
    description: 'Filtrer par genre (male, female, other)',
  })
  @ApiResponse({
    status: 200,
    description: 'Liste paginée des patients',
    schema: {
      example: {
        message: 'Paginated list of patients',
        total: 53,
        page: 1,
        limit: 10,
        data: [
          {
            id: 15,
            lastName: 'Mutombo',
            firstName: 'Jean',
            dateOfBirth: '1990-01-15',
            gender: 'M',
            phone: '+243123456789',
            address: 'Kinshasa, RDC',
            createdAt: '2024-01-15T10:00:00Z',
          },
        ],
      },
    },
  })
  async findAll(
    @GetMembership() membership: StaffMembership,
    @Query() query: GetPatientsDto,
  ) {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);

    const page = query.page ? Number(query.page) : undefined;
    const limit =
      Number(query.limit) > 0 ? Math.min(Number(query.limit), 100) : 50;
    const sort = query.sort?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    return await this.patientService.findAllPaginated(
      userId,
      page,
      limit,
      query.search,
      sort,
      query.gender,
      query.archived,
      query.sex,
      query.cursor,
    );
  }

  // ✅ LECTURE DÉTAILLÉE - Médecins, secrétaires, infirmiers, labo, admins locaux
  @Get(':id')
  @RequiredRoles(...PATIENT_READ_ROLES)
  @ApiOperation({
    summary: "Obtenir les détails d'un patient",
    description: "Récupère les informations détaillées d'un patient par son ID",
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID du patient',
  })
  @ApiResponse({
    status: 200,
    type: PatientResponseDto,
    description: 'Détails du patient',
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  async findOne(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const staff =
      await this.legacyService.convertMembershipToLegacyStaff(membership);
    return await this.patientService.findOne(id, staff, membership);
  }

  // ✅ SIGNES VITAUX - Médecins, infirmiers, secrétaires (sauvegarde vitals post-triage)
  @Post(':id/vitals')
  @RequiredRoles(...PATIENT_UPDATE_ROLES)
  @ApiOperation({
    summary: "Enregistrer les signes vitaux d'un patient",
    description:
      'Enregistre les signes vitaux pris lors du triage (infirmier) ou pendant la consultation (médecin)',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID du patient',
  })
  @ApiBody({
    type: CreatePatientVitalsDto,
    description: 'Signes vitaux à enregistrer',
  })
  @ApiResponse({
    status: 201,
    description: 'Signes vitaux enregistrés avec succès',
    schema: {
      example: {
        id: 1,
        patientId: 123,
        tensionArterielle: { systolique: 140, diastolique: 90 },
        frequenceCardiaque: { valeur: 80 },
        temperature: { valeur: 37.2 },
        recordedAt: '2026-05-23T14:30:00Z',
        source: 'WAITING_QUEUE_TRIAGE',
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé' })
  async createVitals(
    @Param('id', ParseIntPipe) id: number,
    @Body() vitalsDto: CreatePatientVitalsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const staff =
      await this.legacyService.convertMembershipToLegacyStaff(membership);
    return await this.patientService.createVitals(id, vitalsDto, staff);
  }

  // ✅ MODIFICATION - Médecins, secrétaires, admins hospitaliers
  @Patch(':id')
  @RequiredRoles(...PATIENT_UPDATE_ROLES)
  @ApiOperation({
    summary: 'Modifier un patient',
    description:
      "Met à jour les informations d'un patient. Les secrétaires ont des permissions limitées.",
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID du patient à modifier',
  })
  @ApiBody({
    type: UpdatePatientDto,
    description: 'Données de modification du patient',
  })
  @ApiResponse({
    status: 200,
    type: PatientResponseDto,
    description: 'Patient modifié avec succès',
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé' })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdatePatientDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const staff =
      await this.legacyService.convertMembershipToLegacyStaff(membership);
    return await this.patientService.update(id, dto, staff);
  }

  // ✅ SUPPRESSION/ARCHIVAGE - Médecins, admins locaux
  @Delete(':id')
  @RequiredRoles(...PATIENT_DELETE_ROLES)
  @ApiOperation({
    summary: 'Archiver un patient',
    description:
      'Archive un patient (suppression logique). Réservé aux médecins et admins locaux.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID du patient à archiver',
  })
  @ApiResponse({
    status: 200,
    description: 'Patient archivé avec succès',
    schema: {
      example: {
        message: 'Patient successfully archived',
        data: { id: 15, isArchived: true },
      },
    },
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  @ApiResponse({
    status: 403,
    description: 'Accès refusé - Médecin ou admin requis',
  })
  async remove(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const staff =
      await this.legacyService.convertMembershipToLegacyStaff(membership);
    return await this.patientService.remove(id, staff);
  }

  // ✅ TRANSFERT - Médecins uniquement
  @Post(':id/transfer')
  @RequiredRoles(...PATIENT_TRANSFER_ROLES)
  @ApiOperation({
    summary: 'Transférer un patient',
    description:
      'Transfère un patient vers un autre département ou structure. Réservé aux médecins.',
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID du patient à transférer',
  })
  @ApiBody({
    type: TransferPatientDto,
    description: 'Informations de transfert',
  })
  @ApiResponse({
    status: 200,
    description: 'Patient transféré avec succès',
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  @ApiResponse({ status: 403, description: 'Accès refusé - Médecin requis' })
  async transferPatient(
    @Param('id', ParseIntPipe) id: number,
    @Body() transferDto: TransferPatientDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);

    // ✅ Convertir targetPublicId en targetUserId si nécessaire
    let targetUserId = transferDto.targetUserId;
    if (!targetUserId && transferDto.targetPublicId) {
      targetUserId = await this.legacyService.getUserIdFromStructureId(
        transferDto.targetPublicId,
      );
    }

    if (!targetUserId) {
      throw new BadRequestException(
        'targetUserId ou targetPublicId doit être fourni',
      );
    }

    // Créer un nouveau DTO avec le targetUserId résolu
    const resolvedDto = {
      ...transferDto,
      targetUserId,
    };

    return await this.patientService.transferPatient(id, resolvedDto, userId);
  }

  // ✅ EXPORT CSV - Médecins, secrétaires, admins hospitaliers
  @Get('export/csv')
  @RequiredRoles(...DATA_EXPORT_ROLES)
  @ApiOperation({
    summary: 'Exporter les patients en CSV',
    description:
      'Génère un fichier CSV avec la liste des patients selon les critères de recherche',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    type: String,
    description: "Critères de recherche pour filtrer l'export",
  })
  @ApiResponse({
    status: 200,
    description: 'Export CSV généré avec succès',
    schema: {
      example: {
        message: 'Export CSV generated successfully',
        filename: 'patients_export_2024-01-15.csv',
        count: 25,
      },
    },
  })
  async exportCsv(
    @Query() query: GetPatientsDto,
    @GetMembership() membership: StaffMembership,
  ) {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);
    return await this.patientService.exportToCsv(query, userId);
  }

  // ✅ STATISTIQUES - Tous les rôles sauf stagiaires
  @Get('stats/overview')
  @RequiredRoles(...PATIENT_READ_ROLES)
  @UseInterceptors(CacheInterceptor)
  @CacheKey('patient_stats')
  @CacheTTL(600) // 10 minutes
  @ApiOperation({
    summary: 'Statistiques des patients',
    description:
      'Retourne des statistiques générales sur les patients. Réservé aux médecins et admins locaux.',
  })
  @ApiResponse({
    status: 200,
    description: 'Statistiques des patients',
    schema: {
      example: {
        message: 'Patient statistics',
        data: {
          total: 150,
          active: 142,
          archived: 8,
          byGender: { M: 75, F: 75 },
          byAgeGroup: { '0-18': 30, '19-65': 90, '65+': 30 },
          thisMonth: 12,
          thisWeek: 3,
        },
      },
    },
  })
  async getStatistics(@GetMembership() membership: StaffMembership) {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);
    return await this.patientService.getStatistics(userId);
  }

  // ✅ HISTORIQUE - Tous les rôles sauf stagiaires
  @Get(':id/history')
  @RequiredRoles(...PATIENT_READ_ROLES)
  @ApiOperation({
    summary: "Historique médical d'un patient",
    description:
      "Récupère l'historique complet des consultations, examens et traitements du patient",
  })
  @ApiParam({
    name: 'id',
    required: true,
    type: Number,
    description: 'ID du patient',
  })
  @ApiResponse({
    status: 200,
    description: 'Historique médical du patient',
  })
  @ApiResponse({ status: 404, description: 'Patient non trouvé' })
  async getPatientHistory(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);
    return await this.patientService.getPatientHistory(id, userId, membership);
  }

  // ✅ RECHERCHE AVANCÉE - Tous les rôles sauf stagiaires
  @Post('search/advanced')
  @RequiredRoles(...PATIENT_READ_ROLES)
  @ApiOperation({
    summary: 'Recherche avancée de patients',
    description:
      'Recherche de patients avec des critères avancés (âge, diagnostic, etc.)',
  })
  @ApiBody({
    description: 'Critères de recherche avancée',
    schema: {
      example: {
        ageMin: 18,
        ageMax: 65,
        gender: 'M',
        hasAllergies: true,
        lastConsultationDays: 30,
        diagnosis: 'hypertension',
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Résultats de la recherche avancée',
  })
  async advancedSearch(
    @Body() searchCriteria: any,
    @GetMembership() membership: StaffMembership,
  ) {
    const { userId } =
      await this.legacyService.resolveUserStructure(membership);
    // ✅ SÉCURITÉ: Whitelist des champs acceptés pour éviter l'injection
    const allowedFields = [
      'ageMin',
      'ageMax',
      'gender',
      'hasAllergies',
      'lastConsultationDays',
      'diagnosis',
      'search',
      'page',
      'limit',
    ];
    const sanitizedCriteria: Record<string, any> = {};
    for (const key of allowedFields) {
      if (searchCriteria[key] !== undefined) {
        sanitizedCriteria[key] = searchCriteria[key];
      }
    }
    return await this.patientService.advancedSearch(
      sanitizedCriteria,
      userId,
      membership,
    );
  }

  /**
   * 🗑️ Méthodes helpers supprimées - utiliser legacyService à la place
   * - getUserIdFromStructureId()
   * - convertMembershipToStaff()
   * - getLegacyStaffIdFromMembership()
   *
   * 📌 Migration vers LegacyCompatibilityService :
   * const { userId } = await this.legacyService.resolveUserStructure(membership);
   * const staff = await this.legacyService.convertMembershipToLegacyStaff(membership);
   */
}
