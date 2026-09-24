import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  Logger,
  BadRequestException,
  InternalServerErrorException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder, EntityManager } from 'typeorm';
import { Consultation } from './consultation.entity';
import { CreateConsultationDto } from './dto/create-consultation.dto';
import { UpdateConsultationDto } from './dto/update-consultation.dto';
import { plainToInstance } from 'class-transformer';
import { ConsultationResponseDto } from './dto/consultation-response.dto';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Patient } from '../patient/patient.entity';
import { User } from '../user/user.entity';
import { GetConsultationsDto } from './dto/get-consultations.dto';
import { AuditService } from '../audit/audit.service';
import { Examen } from '../examens/examens.entity';
import { normalizeExamResultats } from '../examens/utils/normalize-resultats';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { PublicIdConverter } from '../common/utils/public-id-converter.helper';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CursorPaginationResult } from '../common/pagination/cursor-pagination.dto';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject } from '@nestjs/common';
import { Cache } from 'cache-manager';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { NotificationService } from '../notification/notification.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';
import {
  assertDepartmentAccess,
  applyDepartmentScopeToQuery,
  getDepartmentScopeCacheKey,
  resolveDepartmentForScopedWrite,
} from '../staff/utils/department-access.util';
import { QuotaService } from '../quota/services/quota.service';
import { QuotaModuleType } from '../quota/quota.types';
import { ClinicalContextShadowWriteService } from '../clinical-context/services/clinical-context-shadow-write.service';
import { ClinicalDiagnosisService } from '../clinical-diagnosis/clinical-diagnosis.service';
import { DiagnosisInputDto } from '../clinical-diagnosis/dto/diagnosis-input.dto';
import { ClinicalComplaintService } from '../clinical-complaint/clinical-complaint.service';
import { ComplaintInputDto } from '../clinical-complaint/dto/complaint-input.dto';
import {
  DiagnosisEncounterType,
  DiagnosisSourceType,
} from '../clinical-diagnosis/enums/clinical-diagnosis.enums';
import { FeatureFlagService } from '../common/services/feature-flag.service';

@Injectable()
export class ConsultationService {
  private readonly logger = new Logger(ConsultationService.name); // ✅ CRITIQUE #26

  constructor(
    @InjectRepository(Consultation)
    private readonly consultationRepo: Repository<Consultation>,
    @InjectRepository(Patient)
    private readonly patientRepo: Repository<Patient>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Examen)
    private readonly examenRepo: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepo: Repository<Ordonnance>,
    private readonly auditService: AuditService,
    private readonly publicIdConverter: PublicIdConverter,
    private readonly cursorPaginationService: CursorPaginationService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly dashboardCacheService: DashboardCacheService,
    private readonly quotaService: QuotaService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly clinicalContextShadowWriteService?: ClinicalContextShadowWriteService,
    @Optional()
    private readonly eventEmitter?: EventEmitter2,
    @Optional()
    private readonly clinicalDiagnosisService?: ClinicalDiagnosisService,
    @Optional()
    private readonly clinicalComplaintService?: ClinicalComplaintService,
    @Optional()
    private readonly featureFlags?: FeatureFlagService,
  ) {}

  /**
   * 🧠 Normalisation diagnostique optionnelle et non bloquante.
   *
   * Derrière `CLINICAL_DIAGNOSIS_ENABLED` (off par défaut). Un échec de
   * normalisation ne doit JAMAIS empêcher la création/validation d'une
   * consultation : le champ narratif `hypotheseDiagnostique` reste la référence.
   */
  private async syncClinicalDiagnoses(params: {
    userId: number;
    patientId: number;
    encounterId: number;
    departmentId?: number | null;
    practitionerMembershipId?: string | null;
    diagnosedAt: Date;
    diagnoses?: DiagnosisInputDto[];
    manager?: EntityManager;
  }): Promise<void> {
    if (!this.featureFlags?.isEnabled('CLINICAL_DIAGNOSIS_ENABLED')) {
      return;
    }
    const diagnoses = params.diagnoses ?? [];
    if (!this.clinicalDiagnosisService || diagnoses.length === 0) {
      return;
    }

    try {
      await this.clinicalDiagnosisService.replaceForEncounter({
        tenantId: params.userId,
        patientId: params.patientId,
        encounterType: DiagnosisEncounterType.CONSULTATION,
        encounterId: params.encounterId,
        departmentId: params.departmentId ?? null,
        practitionerMembershipId: params.practitionerMembershipId ?? null,
        diagnosedAt: params.diagnosedAt,
        sourceType: DiagnosisSourceType.FORM_TEXT,
        diagnoses,
        manager: params.manager,
      });
    } catch (error) {
      this.logger.error(
        `Échec de la normalisation diagnostique (consultation #${params.encounterId}) : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * 💬 Normalisation des plaintes/symptômes/signes (optionnelle, non bloquante).
   * Derrière `CLINICAL_COMPLAINT_ENABLED` (off par défaut).
   */
  private async syncClinicalComplaints(params: {
    userId: number;
    patientId: number;
    encounterId: number;
    membershipId?: string | null;
    plaintes?: ComplaintInputDto[];
    manager?: EntityManager;
  }): Promise<void> {
    if (!this.featureFlags?.isEnabled('CLINICAL_COMPLAINT_ENABLED')) {
      return;
    }
    const plaintes = params.plaintes ?? [];
    if (!this.clinicalComplaintService || plaintes.length === 0) {
      return;
    }

    try {
      await this.clinicalComplaintService.replaceForEncounter({
        tenantId: params.userId,
        patientId: params.patientId,
        encounterType: DiagnosisEncounterType.CONSULTATION,
        encounterId: params.encounterId,
        createdByMembershipId: params.membershipId ?? null,
        complaints: plaintes,
        manager: params.manager,
      });
    } catch (error) {
      this.logger.error(
        `Échec de la normalisation des plaintes (consultation #${params.encounterId}) : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async create(
    createDto: CreateConsultationDto,
    creatorMembership: StaffMembership,
    userId: number,
  ) {
    const scopedDepartmentId = resolveDepartmentForScopedWrite(
      creatorMembership,
      createDto.departmentId,
    );

    // ✅ FIX: Convertir publicId en id si nécessaire (support UUID)
    // Note: Les patients n'ont pas de publicId, donc on accepte uniquement les IDs numériques
    let patientId: number;
    if (typeof createDto.patientId === 'string') {
      // Si c'est une string numérique, la convertir
      const parsed = parseInt(createDto.patientId, 10);
      if (isNaN(parsed)) {
        throw new BadRequestException(
          'Patient ID invalide: doit être un nombre entier',
        );
      }
      patientId = parsed;
    } else {
      patientId = createDto.patientId;
    }

    // ✅ Utiliser directement le membership ID (UUID) du nouveau système
    const medecinMembershipId = createDto.medecinMembershipId;

    if (!medecinMembershipId) {
      throw new BadRequestException(
        'Médecin membership ID invalide (UUID requis)',
      );
    }

    // ✅ CRITIQUE #13: Vérifier que le patient existe, appartient au tenant, et n'est pas archivé
    const patient = await this.patientRepo.findOne({
      where: {
        id: patientId,
        user: { id: userId }, // ✅ Isolation tenant
        isArchived: false, // ✅ ÉLEVÉ #28: Vérification d'état
      },
    });

    if (!patient) {
      throw new NotFoundException(
        'Patient not found, archived, or does not belong to your structure',
      );
    }

    // ✅ CRITIQUE #13: Vérifier que le membership du médecin existe, appartient au tenant, et est actif
    const medecinMembership = await this.membershipRepo.findOne({
      where: {
        id: medecinMembershipId,
        structureId: creatorMembership.structureId, // ✅ Isolation tenant
      },
      relations: ['roles'],
    });

    if (!medecinMembership) {
      throw new NotFoundException(
        'Médecin membership not found or does not belong to your structure',
      );
    }

    // ✅ Vérifier que le membership est actif
    if (!medecinMembership.isCurrentlyActive()) {
      throw new BadRequestException("Le membership du médecin n'est pas actif");
    }

    // ✅ Vérifier que le membership a un rôle médical
    const hasMedicalRole = medecinMembership.hasMedicalRoles();
    const isCreatorUsingOwnId = medecinMembershipId === creatorMembership.id;
    const creatorHasAdminRoles = creatorMembership.hasAdminRoles();
    const creatorHasNursingRoles = creatorMembership.hasNursingRoles();

    if (!isCreatorUsingOwnId && !hasMedicalRole) {
      // Si ce n'est pas le créateur qui utilise son propre ID, vérifier que c'est un médecin
      throw new BadRequestException(
        "Le membership sélectionné n'a pas de rôle médical",
      );
    }

    // ✅ Permettre aux ADMIN et INFIRMIER d'utiliser leur propre ID comme medecinMembershipId
    if (
      isCreatorUsingOwnId &&
      (creatorHasAdminRoles || creatorHasNursingRoles)
    ) {
      this.logger.debug(
        `ADMIN/INFIRMIER utilise son propre membership ID (${creatorMembership.id}) comme medecinMembershipId`,
      );
    }

    // EXECUTE WITH QUOTA — quota check + consultation creation in ONE atomic transaction.
    // Guarantees: no quota consumed without consultation created, no consultation without quota.
    const { diagnoses: _diagnoses, plaintes: _plaintes, ...createDtoFields } = createDto;
    const consultationData = {
      ...createDtoFields,
      department: scopedDepartmentId ? { id: scopedDepartmentId } : undefined,
      departmentId: scopedDepartmentId,
      patient: { id: patientId },
      medecin: { id: medecinMembershipId },
      user: { id: userId },
      createdByMembershipId: creatorMembership.id,
      analyseIA: createDto.analyseIA,
      examenNeurologiqueComplet: createDto.examenNeurologiqueComplet,
      examenPsychiatrique: createDto.examenPsychiatrique,
      scoresCliniques: createDto.scoresCliniques,
      hypotheseDiagnostique: createDto.hypotheseDiagnostique,
    };

    const isOwner = !!(creatorMembership as any).isOwner;

    const savedConsultation = await this.quotaService.executeWithQuota(
      userId,
      QuotaModuleType.CONSULTATIONS,
      async (tx) => {
        const consultation = tx
          .getRepository(Consultation)
          .create(consultationData as any);
        const _saved = await tx.getRepository(Consultation).save(consultation);
        const saved = Array.isArray(_saved) ? _saved[0] : _saved;

        // Normalisation diagnostique (optionnelle) dans la MÊME transaction.
        await this.syncClinicalDiagnoses({
          userId,
          patientId,
          encounterId: (saved as any).id,
          departmentId: scopedDepartmentId,
          practitionerMembershipId: medecinMembershipId,
          diagnosedAt: (saved as any).createdAt ?? new Date(),
          diagnoses: createDto.diagnoses,
          manager: tx,
        });

        await this.syncClinicalComplaints({
          userId,
          patientId,
          encounterId: (saved as any).id,
          membershipId: medecinMembershipId,
          plaintes: createDto.plaintes,
          manager: tx,
        });

        return saved;
      },
      { bypassLimit: isOwner },
    );
    if (!savedConsultation) {
      this.logger.error('Failed to save consultation', {
        membershipId: creatorMembership.id,
        userId: userId,
        consultationData: createDto,
      });
      throw new InternalServerErrorException(
        'Une erreur est survenue lors de la création de la consultation. Veuillez réessayer.',
      );
    }

    // ✅ FIX: Utiliser excludeExtraneousValues: false pour la création afin de retourner toutes les données
    // L'ID est critique pour le workflow frontend (analyse IA, mise à jour, etc.)
    const transformedData = plainToInstance(
      ConsultationResponseDto,
      savedConsultation,
      {
        excludeExtraneousValues: false, // ✅ FIX: Inclure toutes les propriétés pour la création
      },
    );

    // ✅ FIX: S'assurer que l'ID est toujours présent (fallback de sécurité)
    if (!transformedData.id && (savedConsultation as any).id) {
      (transformedData as any).id = (savedConsultation as any).id;
    }

    const response = {
      message: 'Consultation successfully created',
      data: transformedData,
    };

    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.CONSULTATION,
      resourceId: (savedConsultation as any).id,
      membershipId: creatorMembership.id, // ✅ Utiliser membership ID pour audit
      userId,
      endpoint: '/api/consultations',
      httpMethod: 'POST',
      newValues: savedConsultation,
      metadata: {
        message: 'Consultation créée',
      },
    });

    // ✅ Notification: Consultation créée
    if (this.notificationService) {
      try {
        // Notifier le médecin assigné (si différent du créateur)
        if (medecinMembershipId !== creatorMembership.id) {
          await this.notificationService.createNotification({
            membershipId: medecinMembershipId, // ✅ Utiliser membership ID
            type: NotificationType.CONSULTATION_CREATED,
            priority: NotificationPriority.MEDIUM,
            title: 'Nouvelle consultation assignée',
            message: `Patient: ${patient.firstName} ${patient.lastName} - ${createDto.motifEtPlaintes || 'Consultation'}`,
            data: {
              consultationId: (savedConsultation as any).id,
              patientId: patient.id,
              patientName: `${patient.firstName} ${patient.lastName}`,
            },
            link: `/consultations/${(savedConsultation as any).id}`,
          });
        }
      } catch (notifError) {
        // Ne pas bloquer la création si la notification échoue
        this.logger.error(
          `Erreur notification consultation créée: ${notifError instanceof Error ? notifError.message : String(notifError)}`,
        );
      }
    }

    await this.bumpUserCacheVersion(userId);

    // ✅ Invalider le cache du dashboard après création
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    this.clinicalContextShadowWriteService?.scheduleConsultationShadowWrite(
      savedConsultation as Consultation,
    );

    // ✅ GÉNÉRATION AUTOMATIQUE DE LA FACTURE (BROUILLON) À LA CRÉATION
    // Émet un événement écouté par FinancesEventListenerService (FacturationModule)
    // pour éviter la dépendance circulaire ConsultationModule ↔ FacturationModule.
    // Le tarif est résolu automatiquement à partir du département sélectionné.
    try {
      this.eventEmitter?.emit('consultation.facturable', {
        consultationId: (savedConsultation as any).id,
        patientId,
        typeConsultation: 'CONSULTATION_GENERALE',
        medecinId: creatorMembership.id,
        userId,
        membershipId: creatorMembership.id,
        dateConsultation: new Date(),
        departmentId: scopedDepartmentId,
      });
      this.logger.log(
        `📤 Événement consultation.facturable émis pour #${(savedConsultation as any).id}`
      );
    } catch (billingErr: any) {
      this.logger.error(
        `Erreur émission événement facturation consultation #${(savedConsultation as any).id}: ${billingErr.message}`,
      );
    }

    return response;
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   * Performance: 20-80ms avec cache, 100-300ms sans cache
   */
  async findAllPaginated(
    userId: number,
    dto: GetConsultationsDto,
    membership?: StaffMembership,
  ): Promise<{
    message: string;
    data: ConsultationResponseDto[];
    nextCursor?: string;
    hasMore: boolean;
    limit: number;
  }> {
    // ✅ Cache key versionnée (invalidation fiable sans wildcard)
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `consultations:v${cacheVersion}:${userId}:${getDepartmentScopeCacheKey(membership)}:${dto.cursor || 'first'}:${dto.limit || 50}:${dto.search || ''}:${dto.patientId || ''}:${dto.medecinMembershipId || ''}:${dto.status || ''}:${dto.startDate || ''}:${dto.endDate || ''}:${dto.niveauUrgence || ''}:${dto.departmentId || ''}`;

    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for consultations list: ${cacheKey}`);
      return cached;
    }

    this.logger.log(
      `🔍 FETCHING consultations for userId: ${userId}, filters: ${JSON.stringify(dto)}`,
    );

    // ✅ OPTIMISATION SQL: QueryBuilder avec joins optimisés pour éviter N+1
    const queryBuilder = this.buildScopedConsultationQuery(userId, membership);

    // ✅ Filtres avec index
    if (dto.search) {
      queryBuilder.andWhere(
        '(consultation.motifEtPlaintes ILIKE :search OR consultation.histoireMaladie ILIKE :search)',
        { search: `%${dto.search}%` },
      );
    }

    if (dto.startDate) {
      queryBuilder.andWhere('consultation.createdAt >= :startDate', {
        startDate: new Date(dto.startDate),
      });
    }

    if (dto.endDate) {
      queryBuilder.andWhere('consultation.createdAt <= :endDate', {
        endDate: new Date(dto.endDate),
      });
    }

    if (dto.patientId) {
      queryBuilder.andWhere('consultation.patientId = :patientId', {
        patientId: dto.patientId,
      });
    }

    if (dto.medecinMembershipId) {
      // Utiliser directement le membership ID (UUID)
      queryBuilder.andWhere(
        'consultation.medecinMembershipId = :medecinMembershipId',
        {
          medecinMembershipId: dto.medecinMembershipId,
        },
      );
    }

    if (dto.niveauUrgence) {
      queryBuilder.andWhere('consultation.niveauUrgence = :niveauUrgence', {
        niveauUrgence: dto.niveauUrgence,
      });
    }

    if (dto.departmentId) {
      queryBuilder.andWhere('consultation.departmentId = :departmentId', {
        departmentId: dto.departmentId,
      });
    }

    if (dto.status) {
      queryBuilder.andWhere('consultation.status = :status', {
        status: dto.status,
      });
    }

    if (dto.isValidated !== undefined) {
      queryBuilder.andWhere('consultation.isValidated = :isValidated', {
        isValidated: dto.isValidated === 'true',
      });
    }

    // ✅ PAGINATION CURSOR-BASED (plus efficace que skip/take)
    // Limite max de 10000 pour permettre l'export de grandes listes
    // ⚠️ ATTENTION: Les grandes listes (>1000) peuvent être lentes - utilisez la pagination cursor-based si possible
    const limitValue =
      Number(dto.limit) > 0 ? Math.min(Number(dto.limit), 10000) : 50;
    const cursor = dto.cursor;

    const result: CursorPaginationResult<Consultation> =
      await this.cursorPaginationService.paginate(
        queryBuilder,
        cursor,
        limitValue,
        'id', // orderBy
        'DESC', // order
      );

    this.logger.log(`✅ FOUND ${result.data?.length || 0} consultations in DB`);

    // Transformation des données
    const transformedData = plainToInstance(
      ConsultationResponseDto,
      result.data,
      {
        excludeExtraneousValues: false,
      },
    );

    const response = {
      message: 'Paginated list of consultations',
      data: transformedData,
      nextCursor: result.nextCursor,
      hasMore: result.hasMore,
      limit: result.limit,
    };

    // ✅ Mettre en cache (TTL: 60 secondes)
    await this.cacheManager.set(cacheKey, response, 60 * 1000);

    return response;
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder + Cache Redis + Isolation tenant stricte
   */
  async findOne(id: number, userId: number, membership?: StaffMembership) {
    // ✅ Cache key versionnée (invalidation fiable)
    const cacheVersion = await this.getUserCacheVersion(userId);
    const cacheKey = `consultation:v${cacheVersion}:${id}:${userId}:${getDepartmentScopeCacheKey(membership)}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for consultation: ${cacheKey}`);
      return cached;
    }

    // ✅ QueryBuilder optimisé avec joins pour éviter N+1
    const queryBuilder = this.buildScopedConsultationQuery(
      userId,
      membership,
    ).andWhere('consultation.id = :id', { id });

    const consultation = await queryBuilder.getOne();

    if (!consultation) {
      throw new NotFoundException(
        'Consultation not found or does not belong to your structure',
      );
    }

    const response = {
      message: 'Consultation details',
      data: plainToInstance(ConsultationResponseDto, consultation, {
        excludeExtraneousValues: false,
      }),
    };

    // ✅ Mettre en cache (TTL: 300 secondes = 5 minutes)
    await this.cacheManager.set(cacheKey, response, 300 * 1000);

    return response;
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder + Vérification ownership stricte + Invalidation cache
   */
  async update(
    id: number,
    updateDto: UpdateConsultationDto,
    membership: StaffMembership,
    userId: number,
  ) {
    // ✅ QueryBuilder optimisé
    const queryBuilder = this.buildScopedConsultationQuery(
      userId,
      membership,
    ).andWhere('consultation.id = :id', { id });

    const consultation = await queryBuilder.getOne();

    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier que seul le créateur peut modifier
    if (!consultation.createdByMembershipId) {
      throw new BadRequestException(
        'Consultation invalide: créateur non défini',
      );
    }

    const creatorIdentityId =
      await this.resolveConsultationCreatorIdentityId(consultation);
    const requesterIdentityId =
      membership.identityId ?? membership.identity?.id ?? null;

    if (!creatorIdentityId) {
      throw new BadRequestException(
        'Consultation invalide: identité du créateur introuvable',
      );
    }

    if (!requesterIdentityId) {
      throw new ForbiddenException(
        'Identité du membre authentifié introuvable. Accès refusé.',
      );
    }

    const isCreator = creatorIdentityId === requesterIdentityId;

    if (!isCreator) {
      this.logger.warn(
        `Tentative de modification non autorisée: consultation ${id} par membership ${membership.id} (identity ${requesterIdentityId}) - créateur membership ${consultation.createdByMembershipId} (identity ${creatorIdentityId})`,
      );
      throw new ForbiddenException(
        "Seul l'utilisateur ayant créé cette consultation peut la modifier.",
      );
    }

    // ✅ LIMITE 3 MODIFICATIONS PAR CONSULTATION
    if ((consultation.updateCount ?? 0) >= 3) {
      throw new ForbiddenException(
        "Cette consultation a déjà atteint la limite de 3 modifications. Aucune modification supplémentaire n'est possible.",
      );
    }

    const previous = JSON.parse(JSON.stringify(consultation));

    // Mise à jour des champs - ✅ SÉCURISÉ: Update uniquement les champs scalaires
    // Éviter Object.assign() qui peut causer des conflits avec les relations chargées
    if (updateDto.motifEtPlaintes !== undefined)
      consultation.motifEtPlaintes = updateDto.motifEtPlaintes;
    if (updateDto.histoireMaladie !== undefined)
      consultation.histoireMaladie = updateDto.histoireMaladie;
    if (updateDto.antecedents !== undefined)
      consultation.antecedents = updateDto.antecedents;
    if (updateDto.complementAnamnese !== undefined)
      consultation.complementAnamnese = updateDto.complementAnamnese;
    if (updateDto.etatGeneral !== undefined)
      consultation.etatGeneral = updateDto.etatGeneral;
    if (updateDto.signesVitaux !== undefined)
      consultation.signesVitaux = updateDto.signesVitaux;
    if (updateDto.teteEtCou !== undefined)
      consultation.teteEtCou = updateDto.teteEtCou;
    if (updateDto.thorax !== undefined) consultation.thorax = updateDto.thorax;
    if (updateDto.abdomen !== undefined)
      consultation.abdomen = updateDto.abdomen;
    if (updateDto.membreSuperieur !== undefined)
      consultation.membreSuperieur = updateDto.membreSuperieur;
    if (updateDto.membreInferieur !== undefined)
      consultation.membreInferieur = updateDto.membreInferieur;
    if (updateDto.autresParticularites !== undefined)
      consultation.autresParticularites = updateDto.autresParticularites;
    if (updateDto.scoresCliniques !== undefined)
      consultation.scoresCliniques = updateDto.scoresCliniques;
    if (updateDto.examenNeurologiqueComplet !== undefined)
      consultation.examenNeurologiqueComplet =
        updateDto.examenNeurologiqueComplet;
    if (updateDto.examenPsychiatrique !== undefined)
      consultation.examenPsychiatrique = updateDto.examenPsychiatrique;
    if (updateDto.niveauUrgence !== undefined)
      consultation.niveauUrgence = updateDto.niveauUrgence;
    if (updateDto.isValidated !== undefined)
      consultation.isValidated = updateDto.isValidated;
    if (updateDto.priseEnCharge !== undefined)
      consultation.priseEnCharge = updateDto.priseEnCharge;
    if (updateDto.tempsConsultation !== undefined)
      consultation.tempsConsultation = updateDto.tempsConsultation;
    if (updateDto.hypotheseDiagnostique !== undefined)
      consultation.hypotheseDiagnostique = updateDto.hypotheseDiagnostique;
    if (updateDto.analyseIA !== undefined)
      consultation.analyseIA = updateDto.analyseIA;
    if (updateDto.suiviConsultation !== undefined)
      consultation.suiviConsultation = updateDto.suiviConsultation;
    if (updateDto.status !== undefined) consultation.status = updateDto.status;
    if (updateDto.hospitalizationDepartmentId !== undefined)
      consultation.hospitalizationDepartmentId =
        updateDto.hospitalizationDepartmentId;

    consultation.updatedAt = new Date();
    consultation.updateCount = (consultation.updateCount ?? 0) + 1;

    try {
      const updatedConsultation =
        await this.consultationRepo.save(consultation);

      // ✅ Indépendants (tables distinctes, sans manager partagé, erreurs
      // capturées en interne) → parallélisation sans changer le résultat.
      await Promise.all([
        this.syncClinicalDiagnoses({
          userId,
          patientId: consultation.patientId as number,
          encounterId: updatedConsultation.id,
          departmentId: consultation.departmentId ?? null,
          practitionerMembershipId: consultation.medecinMembershipId ?? null,
          diagnosedAt: consultation.createdAt ?? updatedConsultation.updatedAt,
          diagnoses: updateDto.diagnoses,
        }),
        this.syncClinicalComplaints({
          userId,
          patientId: consultation.patientId as number,
          encounterId: updatedConsultation.id,
          membershipId: consultation.medecinMembershipId ?? null,
          plaintes: updateDto.plaintes,
        }),
      ]);

      await this.bumpUserCacheVersion(userId);
      await this.dashboardCacheService.invalidateDashboardCache(userId);

      const response = {
        message: 'Consultation successfully updated',
        data: plainToInstance(ConsultationResponseDto, updatedConsultation, {
          excludeExtraneousValues: false, // Désactivé pour inclure tous les champs
        }),
      };

      try {
        await this.auditService.logAsync({
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.CONSULTATION,
          resourceId: updatedConsultation.id,
          membershipId: membership.id, // ✅ Utiliser membership ID
          userId,
          endpoint: `/api/consultations/${id}`,
          httpMethod: 'PUT',
          oldValues: previous,
          newValues: updatedConsultation,
          metadata: {
            message: 'Consultation mise à jour',
          },
        });
      } catch (auditError) {
        this.logger.error(
          `Audit logging failed for consultation ${id}, but update succeeded`,
          auditError instanceof Error ? auditError.stack : auditError,
        );
        // Don't fail the request if audit logging fails
      }

      this.clinicalContextShadowWriteService?.scheduleConsultationShadowWrite(
        updatedConsultation as Consultation,
      );

      return response;
    } catch (saveError) {
      this.logger.error(
        `Failed to save consultation ${id} with updateCount increment`,
        {
          updateCount: consultation.updateCount,
          error:
            saveError instanceof Error ? saveError.message : String(saveError),
          stack: saveError instanceof Error ? saveError.stack : undefined,
        },
      );
      throw saveError;
    }
  }

  async remove(id: number, membership: StaffMembership, userId: number) {
    if (!membership.hasAdminRoles()) {
      throw new ForbiddenException(
        'Seul un administrateur peut supprimer une consultation.',
      );
    }

    const consultation = await this.consultationRepo.findOne({
      where: { id, user: { id: userId } },
      relations: ['department'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }

    assertDepartmentAccess(
      membership,
      consultation.departmentId,
      `la consultation ${id}`,
    );

    await this.consultationRepo.remove(consultation);
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.CONSULTATION,
      resourceId: id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId,
      endpoint: `/api/consultations/${id}`,
      httpMethod: 'DELETE',
      oldValues: consultation,
      metadata: {
        message: 'Consultation supprimée',
      },
    });

    return { message: 'Consultation successfully deleted' };
  }

  async validerConsultation(
    id: number,
    membership: StaffMembership,
    userId: number,
    dto: any,
  ) {
    const consultation = await this.consultationRepo.findOne({
      where: { id, user: { id: userId } },
      relations: ['department'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }

    assertDepartmentAccess(
      membership,
      consultation.departmentId,
      `la consultation ${id}`,
    );

    const previous = JSON.parse(JSON.stringify(consultation));

    consultation.isValidated = true;
    consultation.dateValidation = new Date();

    if (dto.hypotheseDiagnostique) {
      consultation.hypotheseDiagnostique = dto.hypotheseDiagnostique;
    }

    if (dto.niveauUrgence) {
      consultation.niveauUrgence = dto.niveauUrgence;
    }

    if (dto.tempsConsultation) {
      consultation.tempsConsultation = dto.tempsConsultation;
    }

    const updatedConsultation = await this.consultationRepo.save(consultation);

    // ✅ Indépendants (tables distinctes, sans manager partagé) → parallèles.
    await Promise.all([
      this.syncClinicalDiagnoses({
        userId,
        patientId: consultation.patientId as number,
        encounterId: updatedConsultation.id,
        departmentId: consultation.departmentId ?? null,
        practitionerMembershipId: consultation.medecinMembershipId ?? null,
        diagnosedAt: consultation.createdAt ?? new Date(),
        diagnoses: dto.diagnoses,
      }),
      this.syncClinicalComplaints({
        userId,
        patientId: consultation.patientId as number,
        encounterId: updatedConsultation.id,
        membershipId: consultation.medecinMembershipId ?? null,
        plaintes: dto.plaintes,
      }),
    ]);

    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    const response = {
      message: 'Consultation successfully validated',
      data: plainToInstance(ConsultationResponseDto, updatedConsultation, {
        excludeExtraneousValues: true,
      }),
    };

    await this.auditService.logAsync({
      action: AuditAction.VALIDATE,
      resourceType: AuditResourceType.CONSULTATION,
      resourceId: updatedConsultation.id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId,
      endpoint: `/api/consultations/${id}/valider`,
      httpMethod: 'PATCH',
      oldValues: previous,
      newValues: updatedConsultation,
      metadata: {
        message: 'Consultation validée',
      },
    });

    // ✅ Événement de facturation automatique (Post-Consultation)
    // La facture a déjà été créée au statut BROUILLON lors de la création de la consultation.
    // L'événement est émis au cas où un listener externe aurait besoin de réagir à la validation.
    try {
      this.eventEmitter?.emit('consultation.facturable', {
        consultationId: updatedConsultation.id,
        patientId: (updatedConsultation as any).patientId || consultation.patientId,
        typeConsultation: (updatedConsultation as any).typeConsultation || 'CONSULTATION_GENERALE',
        medecinId: membership.id,
        userId,
        membershipId: membership.id,
        dateConsultation: new Date(),
        departmentId: consultation.departmentId,
      });
    } catch (eventErr: any) {
      this.logger.error(`Erreur emission evenement facturation consultation validée: ${eventErr.message}`);
    }

    // ✅ Notification: Consultation validée
    if (this.notificationService) {
      try {
        // Charger les détails du patient pour la notification
        const consultationWithPatient = await this.consultationRepo.findOne({
          where: { id },
          relations: ['patient', 'medecin'],
        });

        if (
          consultationWithPatient?.medecin &&
          consultationWithPatient.medecin.id !== membership.id
        ) {
          await this.notificationService.createNotification({
            membershipId: consultationWithPatient.medecin.id, // ✅ Utiliser membership ID
            type: NotificationType.CONSULTATION_VALIDATED,
            priority: NotificationPriority.LOW,
            title: 'Consultation validée',
            message: `Consultation pour ${consultationWithPatient.patient?.firstName} ${consultationWithPatient.patient?.lastName} validée`,
            data: {
              consultationId: id,
              patientId: consultationWithPatient.patient?.id,
            },
            link: `/consultations/${id}`,
          });
        }
      } catch (notifError) {
        this.logger.error(
          `Erreur notification consultation validée: ${notifError instanceof Error ? notifError.message : String(notifError)}`,
        );
      }
    }

    return response;
  }

  async getExamensByConsultationId(
    consultationId: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    const consultation = await this.consultationRepo.findOne({
      where: { id: consultationId, user: { id: userId } },
      relations: ['department'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }

    // ✅ SÉCURITÉ CRÉATEUR-ONLY: Vérifier que seul le créateur peut ajouter des examens
    // Note: Cette vérification est optionnelle selon les besoins métier
    // Si membershipId est fourni, vérifier que c'est le créateur
    if (membership && consultation.departmentId != null) {
      assertDepartmentAccess(
        membership,
        consultation.departmentId,
        `la consultation ${consultationId}`,
      );
    }

    if (
      membership &&
      consultation.createdByMembershipId &&
      consultation.createdByMembershipId !== membership.id
    ) {
      // Logique métier: permettre la lecture mais pas l'ajout d'examens
      // Cette vérification sera faite dans le service Examens lors de la création
    }

    const examens = await this.examenRepo.find({
      where: { consultationId },
      relations: ['patient', 'prescripteurMembership'],
      order: { createdAt: 'DESC' },
    });

    return {
      message: 'Examens liés à la consultation',
      data: (examens || []).map((examen) => normalizeExamResultats(examen)),
    };
  }

  async getOrdonnancesByConsultationId(
    consultationId: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    const consultation = await this.consultationRepo.findOne({
      where: { id: consultationId, user: { id: userId } },
      relations: ['ordonnances', 'department'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }

    if (membership && consultation.departmentId != null) {
      assertDepartmentAccess(
        membership,
        consultation.departmentId,
        `la consultation ${consultationId}`,
      );
    }

    if (
      Array.isArray((consultation as any).ordonnances) &&
      (consultation as any).ordonnances.length > 0
    ) {
      return {
        message: 'Ordonnances liées à la consultation',
        data: (consultation as any).ordonnances,
      };
    }

    const ordonnances = await this.ordonnanceRepo.find({
      where: {
        consultation: { id: consultationId },
        user: { id: userId } as any,
      },
    } as any);

    return {
      message: 'Ordonnances liées à la consultation',
      data: ordonnances || [],
    };
  }

  async exportCsv(
    userId: number,
    search?: string,
    startDate?: string,
    endDate?: string,
  ): Promise<Buffer> {
    const queryBuilder = this.consultationRepo
      .createQueryBuilder('consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .leftJoinAndSelect('consultation.medecin', 'medecin')
      .leftJoinAndSelect('medecin.identity', 'medecinIdentity')
      .where('consultation.userId = :userId', { userId });

    if (search) {
      queryBuilder.andWhere(
        '(consultation.motifEtPlaintes ILIKE :search OR consultation.histoireMaladie ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (startDate) {
      queryBuilder.andWhere('consultation.createdAt >= :startDate', {
        startDate: new Date(startDate),
      });
    }

    if (endDate) {
      queryBuilder.andWhere('consultation.createdAt <= :endDate', {
        endDate: new Date(endDate),
      });
    }

    const consultations = await queryBuilder.getMany();

    // Créer le CSV
    const csvHeaders = [
      'ID',
      'Patient',
      'Médecin',
      'Plaintes',
      'Histoire',
      'Date Création',
      'Validée',
    ];

    const csvRows = consultations.map((consultation) => [
      consultation.id,
      `${consultation.patient?.firstName} ${consultation.patient?.lastName}`,
      this.getMembershipDisplayName(consultation.medecin) ||
        'Médecin non renseigné',
      consultation.motifEtPlaintes || '',
      consultation.histoireMaladie || '',
      consultation.createdAt,
      consultation.isValidated ? 'Oui' : 'Non',
    ]);

    const csvContent = [csvHeaders, ...csvRows]
      .map((row) => row.map((field) => `"${field}"`).join(','))
      .join('\n');

    return Buffer.from(csvContent, 'utf-8');
  }

  async exportPdf(id: number, userId: number): Promise<Buffer> {
    const consultation = await this.consultationRepo.findOne({
      where: { id, user: { id: userId } },
      relations: ['patient', 'medecin', 'medecin.identity', 'user'],
    });

    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }

    // Pour l'instant, retourner un PDF simple
    // Dans un vrai système, vous utiliseriez une librairie comme puppeteer
    const pdfContent = `Consultation ${consultation.id}
Patient: ${consultation.patient?.firstName} ${consultation.patient?.lastName}
  Médecin: ${this.getMembershipDisplayName(consultation.medecin) || 'Médecin non renseigné'}
Motif et Plaintes: ${consultation.motifEtPlaintes || 'N/A'}
Histoire: ${consultation.histoireMaladie || 'N/A'}
Date: ${consultation.createdAt}`;

    return Buffer.from(pdfContent, 'utf-8');
  }

  private buildScopedConsultationQuery(
    userId: number,
    membership?: StaffMembership,
  ): SelectQueryBuilder<Consultation> {
    const queryBuilder = this.consultationRepo
      .createQueryBuilder('consultation')
      .leftJoinAndSelect('consultation.patient', 'patient')
      .leftJoinAndSelect('consultation.medecin', 'medecin')
      .leftJoinAndSelect('medecin.identity', 'medecinIdentity')
      .leftJoinAndSelect(
        'consultation.createdByMembership',
        'createdByMembership',
      )
      .leftJoinAndSelect('createdByMembership.identity', 'createdByIdentity')
      .leftJoinAndSelect('consultation.user', 'user')
      .where('consultation.userId = :userId', { userId });

    applyDepartmentScopeToQuery(queryBuilder, membership, [
      'consultation.departmentId',
    ]);

    return queryBuilder;
  }

  private getMembershipDisplayName(
    membership?: StaffMembership | null,
  ): string | null {
    const rawMembership = membership as any;
    const identity = rawMembership?.identity as any;
    const fullNameCandidates = [
      identity?.fullName,
      [identity?.prenom, identity?.nom]
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean)
        .join(' '),
      rawMembership?.fullName,
      [rawMembership?.prenom, rawMembership?.nom]
        .filter((value): value is string => typeof value === 'string')
        .map((value) => value.trim())
        .filter(Boolean)
        .join(' '),
    ];

    const fullName = fullNameCandidates.find(
      (value): value is string =>
        typeof value === 'string' && value.trim().length > 0,
    );

    if (fullName) {
      return fullName.trim();
    }

    if (
      typeof identity?.email === 'string' &&
      identity.email.trim().length > 0
    ) {
      return identity.email.trim();
    }

    if (
      typeof rawMembership?.matricule === 'string' &&
      rawMembership.matricule.trim().length > 0
    ) {
      return rawMembership.matricule.trim();
    }

    return null;
  }

  private async resolveConsultationCreatorIdentityId(
    consultation: Consultation,
  ): Promise<string | null> {
    const joinedIdentityId =
      consultation.createdByMembership?.identityId ??
      consultation.createdByMembership?.identity?.id ??
      null;

    if (joinedIdentityId) {
      return joinedIdentityId;
    }

    if (!consultation.createdByMembershipId) {
      return null;
    }

    const creatorMembership = await this.membershipRepo.findOne({
      where: { id: consultation.createdByMembershipId },
      relations: ['identity'],
    });

    return (
      creatorMembership?.identityId ?? creatorMembership?.identity?.id ?? null
    );
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const versionKey = `consultations:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);

    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const versionKey = `consultations:cache-version:${userId}`;
    const current = await this.getUserCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
