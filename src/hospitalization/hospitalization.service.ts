import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Inject,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, EntityManager } from 'typeorm';
import {
  Hospitalization,
  HospitalizationStatus,
  DischargeType,
} from './hospitalization.entity';
import { HospitalizationFollowUp } from './hospitalization-followup.entity';
import { normalizeExamResultats } from '../examens/utils/normalize-resultats';
import { CreateHospitalizationDto } from './dto/create-hospitalization.dto';
import { Patient } from '../patient/patient.entity';
import {
  Consultation,
  ConsultationOutcome,
  NiveauUrgence,
} from '../consultation/consultation.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { HospitalizationGateway } from './hospitalization.gateway';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { NotificationService } from '../notification/notification.service';
import {
  NotificationType,
  NotificationPriority,
} from '../notification/notification.entity';
import { SubscriptionLimitsService } from '../subscription/subscription-limits.service';
import { In } from 'typeorm';
import {
  applyDepartmentScopeToQuery,
  assertDepartmentAccess,
  getAccessibleDepartmentIds,
  getDepartmentScopeCacheKey,
} from '../staff/utils/department-access.util';
import { QuotaService } from '../quota/services/quota.service';
import { QuotaModuleType } from '../quota/quota.types';
import { ClinicalDiagnosisService } from '../clinical-diagnosis/clinical-diagnosis.service';
import { DiagnosisInputDto } from '../clinical-diagnosis/dto/diagnosis-input.dto';
import {
  DiagnosisCertainty,
  DiagnosisEncounterType,
  DiagnosisRole,
  DiagnosisSourceType,
} from '../clinical-diagnosis/enums/clinical-diagnosis.enums';
import { FeatureFlagService } from '../common/services/feature-flag.service';

@Injectable()
export class HospitalizationService {
  private readonly logger = new Logger(HospitalizationService.name);

  constructor(
    @InjectRepository(Hospitalization)
    private hospitalizationRepository: Repository<Hospitalization>,
    @InjectRepository(HospitalizationFollowUp)
    private followUpRepository: Repository<HospitalizationFollowUp>,
    @InjectRepository(Patient)
    private patientRepository: Repository<Patient>,
    @InjectRepository(Consultation)
    private consultationRepository: Repository<Consultation>,
    @InjectRepository(StaffMembership)
    private membershipRepository: Repository<StaffMembership>,
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private eventEmitter: EventEmitter2,
    private auditService: AuditService,
    private readonly gateway: HospitalizationGateway,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly cursorPaginationService: CursorPaginationService,
    private readonly subscriptionLimitsService: SubscriptionLimitsService,
    private readonly dashboardCacheService: DashboardCacheService,
    private readonly quotaService: QuotaService,
    @Optional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
    @Optional()
    private readonly clinicalDiagnosisService?: ClinicalDiagnosisService,
    @Optional()
    private readonly featureFlags?: FeatureFlagService,
  ) {}

  /**
   * 🧠 Normalisation diagnostique optionnelle et non bloquante.
   * Derrière `CLINICAL_DIAGNOSIS_ENABLED` (off par défaut).
   */
  private async syncHospitalizationDiagnoses(params: {
    tenantId: number;
    patientId: number;
    encounterId: number;
    hospitalizationId: number;
    departmentId?: number | null;
    practitionerMembershipId?: string | null;
    diagnosedAt: Date;
    diagnoses?: DiagnosisInputDto[];
    defaultCertainty?: DiagnosisCertainty;
    manager?: EntityManager;
  }): Promise<void> {
    if (!this.featureFlags?.isEnabled('CLINICAL_DIAGNOSIS_ENABLED')) {
      return;
    }
    const diagnoses = (params.diagnoses ?? []).map((diagnosis) => ({
      ...diagnosis,
      certainty: diagnosis.certainty ?? params.defaultCertainty,
    }));
    if (!this.clinicalDiagnosisService || diagnoses.length === 0) {
      return;
    }

    try {
      await this.clinicalDiagnosisService.replaceForEncounter({
        tenantId: params.tenantId,
        patientId: params.patientId,
        encounterType: DiagnosisEncounterType.HOSPITALIZATION,
        encounterId: params.encounterId,
        hospitalizationId: params.hospitalizationId,
        departmentId: params.departmentId ?? null,
        practitionerMembershipId: params.practitionerMembershipId ?? null,
        diagnosedAt: params.diagnosedAt,
        sourceType: DiagnosisSourceType.FORM_TEXT,
        diagnoses,
        manager: params.manager,
      });
    } catch (error) {
      this.logger.error(
        `Échec de la normalisation diagnostique (hospitalisation #${params.hospitalizationId}) : ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /**
   * Résout l'identifiant du propriétaire (utilisateur) à partir du payload JWT/staff ou d'un User.
   * ✅ CORRECTION: Pour un staff connecté, utiliser actor.userId (ID du User lié)
   * - Si le token est de type staff: actor.userId (l'ID du User lié au Staff)
   * - Si c'est un User direct: actor.id
   */
  private resolveOwnerUserId(actor: any): number {
    // Priorité 1: Si c'est un staff, utiliser userId (ID du User lié)
    if (actor?.userId) {
      return actor.userId;
    }
    // Priorité 2: Si c'est un User direct, utiliser id
    if (actor?.id) {
      return actor.id;
    }
    // Fallback: Essayer user.id
    return actor?.user?.id ?? 0;
  }

  async create(
    createHospitalizationDto: CreateHospitalizationDto,
    membership: StaffMembership,
    userId: number,
  ): Promise<Hospitalization> {
    try {
      // ✅ VÉRIFICATION LIMITE ABONNEMENT: Hospitalisations actives
      const activeHospitalizationsCount =
        await this.hospitalizationRepository.count({
          where: {
            user: { id: userId },
            status: In([
              HospitalizationStatus.ADMITTED,
              HospitalizationStatus.IN_TREATMENT,
              HospitalizationStatus.PENDING_DISCHARGE,
            ]),
          },
        });
      await this.subscriptionLimitsService.checkHospitalizationLimit(
        userId,
        activeHospitalizationsCount,
      );
      this.logger.log(
        `✅ Limite abonnement vérifiée: ${activeHospitalizationsCount} hospitalisations actives`,
      );

      const ownerUser = await this.userRepository.findOne({
        where: { id: userId },
      });
      if (!ownerUser) {
        throw new NotFoundException('Utilisateur propriétaire introuvable');
      }
      // Vérifier si le patient existe
      const patient = await this.patientRepository.findOne({
        where: { id: createHospitalizationDto.patientId, user: { id: userId } },
      });

      if (!patient) {
        throw new NotFoundException(
          `Patient avec l'ID ${createHospitalizationDto.patientId} non trouvé`,
        );
      }

      // ✅ CRITIQUE: Vérifier que le membership du médecin responsable existe ET appartient au même tenant
      const responsibleDoctorMembership =
        await this.membershipRepository.findOne({
          where: {
            id: createHospitalizationDto.responsibleDoctorMembershipId,
            structureId: membership.structureId, // ✅ Isolation tenant stricte
          },
          relations: ['roles'],
        });

      if (!responsibleDoctorMembership) {
        throw new NotFoundException(
          `Médecin membership avec l'ID ${createHospitalizationDto.responsibleDoctorMembershipId} non trouvé ou n'appartient pas à votre structure`,
        );
      }

      // ✅ Vérifier que le membership est actif
      if (!responsibleDoctorMembership.isCurrentlyActive()) {
        throw new BadRequestException(
          "Le membership du médecin responsable n'est pas actif",
        );
      }

      // ✅ Vérifier que le membership a un rôle médical
      if (!responsibleDoctorMembership.hasMedicalRoles()) {
        throw new BadRequestException(
          "Le membership sélectionné n'a pas de rôle médical",
        );
      }

      // Vérifier si le département existe
      const department = await this.departmentRepository.findOne({
        where: { id: createHospitalizationDto.departmentId },
      });

      if (!department) {
        throw new NotFoundException(
          `Département avec l'ID ${createHospitalizationDto.departmentId} non trouvé`,
        );
      }

      assertDepartmentAccess(
        membership,
        department.id,
        `le département ${department.id}`,
      );

      // Vérifier la consultation d'origine si spécifiée
      let originConsultation: Consultation | null = null;
      if (createHospitalizationDto.originConsultationId) {
        originConsultation = await this.consultationRepository.findOne({
          where: {
            id: createHospitalizationDto.originConsultationId,
            patient: { id: patient.id },
            user: { id: userId },
          },
        });

        if (!originConsultation) {
          throw new NotFoundException(
            `Consultation avec l'ID ${createHospitalizationDto.originConsultationId} non trouvée`,
          );
        }

        // Mettre à jour le résultat de la consultation
        originConsultation.outcome = ConsultationOutcome.TRANSFERT;
        await this.consultationRepository.save(originConsultation);
      }

      // Créer l'hospitalisation
      const hospitalizationData: any = {
        patient,
        user: ownerUser,
        responsibleDoctorMembership: { id: responsibleDoctorMembership.id },
        responsibleDoctorMembershipId: responsibleDoctorMembership.id,
        department,
        createdByMembershipId: membership.id, // ✅ SÉCURITÉ: Ownership
        admissionReason: createHospitalizationDto.admissionReason,
        admissionDate: createHospitalizationDto.admissionDate || new Date(),
        status: HospitalizationStatus.ADMITTED, // ✅ Toujours ADMITTED à la création
        roomType: createHospitalizationDto.roomType || 'STANDARD',
      };

      // Ajouter les propriétés optionnelles seulement si elles existent
      if (createHospitalizationDto.room !== undefined)
        hospitalizationData.room = createHospitalizationDto.room;
      if (createHospitalizationDto.bed !== undefined)
        hospitalizationData.bed = createHospitalizationDto.bed;
      if (createHospitalizationDto.medicalNotes !== undefined)
        hospitalizationData.medicalNotes =
          createHospitalizationDto.medicalNotes;
      if (createHospitalizationDto.treatmentPlan !== undefined)
        hospitalizationData.treatmentPlan =
          createHospitalizationDto.treatmentPlan;
      if ((createHospitalizationDto as any).transferDetails !== undefined)
        hospitalizationData.transferDetails = (createHospitalizationDto as any).transferDetails;

      // Ajouter originConsultation seulement si elle existe
      if (originConsultation) {
        hospitalizationData.originConsultation = originConsultation;
      }

      const isOwner = !!(membership as any).isOwner;

      // EXECUTE WITH QUOTA — quota check + hospitalization creation in ONE atomic transaction.
      const savedHospitalization = await this.quotaService.executeWithQuota(
        userId,
        QuotaModuleType.HOSPITALIZATIONS,
        async (tx) => {
          const hospitalization = tx
            .getRepository(Hospitalization)
            .create(hospitalizationData);
          const _saved = await tx
            .getRepository(Hospitalization)
            .save(hospitalization);
          const saved = (_saved instanceof Array
            ? _saved[0]
            : _saved) as unknown as Hospitalization;

          // Diagnostics d'admission (optionnels) dans la MÊME transaction.
          await this.syncHospitalizationDiagnoses({
            tenantId: userId,
            patientId: patient.id,
            encounterId: saved.id,
            hospitalizationId: saved.id,
            departmentId: department.id,
            practitionerMembershipId: responsibleDoctorMembership.id,
            diagnosedAt: saved.admissionDate ?? new Date(),
            diagnoses: createHospitalizationDto.admissionDiagnoses,
            defaultCertainty: DiagnosisCertainty.SUSPECTED,
            manager: tx,
          });

          return saved;
        },
        { bypassLimit: isOwner },
      );
      this.logger.log(
        `Patient ${patient.id} hospitalisé dans le département ${department.name}`,
      );

      // Enregistrer l'action dans l'audit
      await this.auditService.logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.HOSPITALIZATION,
        resourceId: savedHospitalization.id,
        membershipId: responsibleDoctorMembership.id, // ✅ Utiliser membership ID
        userId: userId,
        endpoint: '/api/hospitalizations',
        httpMethod: 'POST',
        newValues: {
          id: savedHospitalization.id,
          patientId: patient.id,
          departmentId: department.id,
          responsibleDoctorMembershipId: responsibleDoctorMembership.id,
        },
        metadata: {
          message: 'Hospitalisation créée',
          patientId: patient.id,
          departmentId: department.id,
        },
      });

      // Émettre un événement pour les WebSockets
      this.eventEmitter.emit('patient.hospitalized', {
        hospitalizationId: savedHospitalization.id,
        patientId: patient.id,
        departmentId: department.id,
        departmentName: department.name,
        doctorMembershipId: responsibleDoctorMembership.id,
      });

      // Evenement de facturation admission (v6.0 — enrichi avec roomType)
      const roomType = savedHospitalization.roomType || 'STANDARD';
      this.eventEmitter.emit('hospitalisation.facturable', {
        hospitalizationId: savedHospitalization.id,
        patientId: patient.id,
        typeAdmission: roomType, // v6.0: type de chambre = base du tarif
        roomType,
        codeChambre: `CHAMBRE_${roomType}`,
        userId,
        membershipId: membership.id,
        dateAdmission: new Date(),
      });

      // Notifier via WebSocket
      try {
        this.gateway.notifyStatsUpdate();
        this.gateway.notifyDepartmentUpdate(department.id, {
          action: 'hospitalized',
          id: savedHospitalization.id,
        });
        this.gateway.notifyHospitalizationUpdate(savedHospitalization.id, {
          action: 'created',
        });
      } catch {}

      // ✅ Notification: Nouvelle admission
      const notificationService = this.notificationService;
      if (notificationService) {
        try {
          const patientName = `${patient.firstName} ${patient.lastName}`;

          // Notifier le médecin responsable
          await notificationService.createNotification({
            membershipId: responsibleDoctorMembership.id, // ✅ Utiliser membership ID
            type: NotificationType.HOSPITALIZATION_ADMISSION,
            priority: NotificationPriority.HIGH,
            title: '🏥 Nouvelle admission',
            message: `Patient ${patientName} admis en ${department.name}`,
            data: {
              hospitalizationId: savedHospitalization.id,
              patientId: patient.id,
              departmentId: department.id,
              departmentName: department.name,
            },
            link: `/hospitalizations/${savedHospitalization.id}`,
          });

          // Notifier les infirmiers du département (via leurs memberships)
          const infirmierMemberships = await this.membershipRepository.find({
            where: {
              structureId: membership.structureId,
              status: 'ACTIVE' as any,
            },
            relations: ['roles'],
          });

          const infirmiers = infirmierMemberships.filter((m) =>
            m.hasNursingRoles(),
          );

          // ✅ PHASE 6 N+1 FIX: notifications infirmiers en parallèle (Promise.all)
          await Promise.all(
            infirmiers.map((infirmierMembership) =>
              notificationService.createNotification({
                membershipId: infirmierMembership.id,
                type: NotificationType.HOSPITALIZATION_ADMISSION,
                priority: NotificationPriority.MEDIUM,
                title: '🏥 Nouvelle admission',
                message: `Patient ${patientName} admis en ${department.name}`,
                data: {
                  hospitalizationId: savedHospitalization.id,
                  patientId: patient.id,
                },
                link: `/hospitalizations/${savedHospitalization.id}`,
              }),
            ),
          );
        } catch (notifError) {
          this.logger.error(
            `Erreur notification admission: ${notifError instanceof Error ? notifError.message : String(notifError)}`,
          );
        }
      }

      await this.bumpUserCacheVersion(userId);

      // ✅ Invalider le cache du dashboard après création
      await this.dashboardCacheService.invalidateDashboardCache(userId);

      return savedHospitalization;
    } catch (error: any) {
      if (
        error instanceof ForbiddenException ||
        error instanceof BadRequestException ||
        error instanceof NotFoundException
      ) {
        throw error;
      }
      throw new NotFoundException(
        `Erreur lors de la création de l'hospitalisation: ${error.message}`,
      );
    }
  }

  async findAll(
    actor: User,
    membership?: StaffMembership,
  ): Promise<Hospitalization[]> {
    const ownerUserId = this.resolveOwnerUserId(actor);
    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);
    const cacheVersion = await this.getUserCacheVersion(ownerUserId);
    const deptScope =
      accessibleDepartmentIds === null
        ? 'all'
        : accessibleDepartmentIds.join(',') || 'none';
    const cacheKey = `hospitalizations:v${cacheVersion}:all:${ownerUserId}:${getDepartmentScopeCacheKey(membership)}:${deptScope}`;
    const cached = await this.cacheManager.get<Hospitalization[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.hospitalizationRepository.find({
      where:
        accessibleDepartmentIds === null
          ? { user: { id: ownerUserId } }
          : {
              user: { id: ownerUserId },
              department: { id: In(accessibleDepartmentIds) },
            },
      relations: [
        'patient',
        'responsibleDoctorMembership',
        'responsibleDoctorMembership.identity',
        'originConsultation',
        'department',
      ],
      order: { admissionDate: 'DESC' },
    });

    await this.cacheManager.set(cacheKey, result, 60 * 1000);
    return result;
  }

  async findByDepartment(
    departmentId: number,
    actor: User,
    membership?: StaffMembership,
  ): Promise<Hospitalization[]> {
    const ownerUserId = this.resolveOwnerUserId(actor);
    if (membership) {
      assertDepartmentAccess(
        membership,
        departmentId,
        `le département ${departmentId}`,
      );
    }

    const cacheVersion = await this.getUserCacheVersion(ownerUserId);
    const cacheKey = `hospitalizations:v${cacheVersion}:department:${departmentId}:${ownerUserId}:${getDepartmentScopeCacheKey(membership)}`;
    const cached = await this.cacheManager.get<Hospitalization[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.hospitalizationRepository.find({
      where: {
        department: { id: departmentId },
        user: { id: ownerUserId },
      },
      relations: [
        'patient',
        'responsibleDoctorMembership',
        'responsibleDoctorMembership.identity',
        'department',
      ],
      order: { admissionDate: 'DESC' },
    });

    await this.cacheManager.set(cacheKey, result, 60 * 1000);
    return result;
  }

  async findActive(
    actor: User,
    membership?: StaffMembership,
  ): Promise<Hospitalization[]> {
    const ownerUserId = this.resolveOwnerUserId(actor);
    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);
    const cacheVersion = await this.getUserCacheVersion(ownerUserId);
    const deptScope =
      accessibleDepartmentIds === null
        ? 'all'
        : accessibleDepartmentIds.join(',') || 'none';
    const cacheKey = `hospitalizations:v${cacheVersion}:active:${ownerUserId}:${getDepartmentScopeCacheKey(membership)}:${deptScope}`;
    const cached = await this.cacheManager.get<Hospitalization[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const baseWhere =
      accessibleDepartmentIds === null
        ? { user: { id: ownerUserId } }
        : {
            user: { id: ownerUserId },
            department: { id: In(accessibleDepartmentIds) },
          };

    const result = await this.hospitalizationRepository.find({
      where: [
        { ...baseWhere, status: HospitalizationStatus.ADMITTED },
        { ...baseWhere, status: HospitalizationStatus.IN_TREATMENT },
        { ...baseWhere, status: HospitalizationStatus.PENDING_DISCHARGE },
      ],
      relations: [
        'patient',
        'responsibleDoctorMembership',
        'responsibleDoctorMembership.identity',
        'department',
      ],
      order: { admissionDate: 'DESC' },
    });

    await this.cacheManager.set(cacheKey, result, 60 * 1000);
    return result;
  }

  /**
   * ✅ OPTIMISÉ: Récupérer une hospitalisation par ID
   * - QueryBuilder optimisé avec leftJoinAndSelect
   * - Cache Redis (TTL: 300s)
   * - Isolation tenant stricte
   */
  async findOne(
    id: number,
    actor: User,
    membership?: StaffMembership,
  ): Promise<Hospitalization> {
    const ownerUserId = this.resolveOwnerUserId(actor);

    // ✅ Cache key versionnée (invalidation fiable)
    const cacheVersion = await this.getUserCacheVersion(ownerUserId);
    const cacheKey = `hospitalization:v${cacheVersion}:${id}:${ownerUserId}:${getDepartmentScopeCacheKey(membership)}`;
    const cached = await this.cacheManager.get<Hospitalization>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for hospitalization: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: QueryBuilder optimisé
    const queryBuilder = this.hospitalizationRepository
      .createQueryBuilder('h')
      .leftJoinAndSelect('h.patient', 'patient')
      .leftJoinAndSelect('patient.user', 'patientUser')
      .leftJoinAndSelect(
        'h.responsibleDoctorMembership',
        'responsibleDoctorMembership',
      )
      .leftJoinAndSelect(
        'responsibleDoctorMembership.identity',
        'responsibleDoctorIdentity',
      )
      .leftJoinAndSelect('h.originConsultation', 'originConsultation')
      .leftJoinAndSelect('h.department', 'department')
      .leftJoinAndSelect('h.user', 'user')
      .leftJoinAndSelect('h.examens', 'examens')
      .where('h.id = :id', { id })
      .andWhere('h.userId = :userId', { userId: ownerUserId });

    applyDepartmentScopeToQuery(queryBuilder, membership, ['h.departmentId']);

    const hospitalization = await queryBuilder.getOne();

    if (!hospitalization) {
      throw new NotFoundException(
        `Hospitalisation avec l'ID ${id} non trouvée ou accès refusé`,
      );
    }

    // ✅ Exposer les résultats des examens rattachés à l'hospitalisation
    if (Array.isArray(hospitalization.examens) && hospitalization.examens.length > 0) {
      hospitalization.examens = hospitalization.examens.map((examen) =>
        normalizeExamResultats(examen),
      );
    }

    // ✅ Mettre en cache (TTL: 300s = 5 minutes)
    await this.cacheManager.set(cacheKey, hospitalization, 300 * 1000);

    return hospitalization;
  }

  async findByPatient(
    patientId: number,
    actor: User,
    membership?: StaffMembership,
  ): Promise<Hospitalization[]> {
    const ownerUserId = this.resolveOwnerUserId(actor);
    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);
    const cacheVersion = await this.getUserCacheVersion(ownerUserId);
    const deptScope =
      accessibleDepartmentIds === null
        ? 'all'
        : accessibleDepartmentIds.join(',') || 'none';
    const cacheKey = `hospitalizations:v${cacheVersion}:patient:${patientId}:${ownerUserId}:${getDepartmentScopeCacheKey(membership)}:${deptScope}`;
    const cached = await this.cacheManager.get<Hospitalization[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const result = await this.hospitalizationRepository.find({
      where:
        accessibleDepartmentIds === null
          ? { patient: { id: patientId }, user: { id: ownerUserId } }
          : {
              patient: { id: patientId },
              user: { id: ownerUserId },
              department: { id: In(accessibleDepartmentIds) },
            },
      relations: [
        'responsibleDoctorMembership',
        'responsibleDoctorMembership.identity',
        'department',
      ],
      order: { admissionDate: 'DESC' },
    });

    await this.cacheManager.set(cacheKey, result, 60 * 1000);
    return result;
  }

  async updateStatus(
    id: number,
    status: HospitalizationStatus,
    notes: string,
    actor: User,
  ): Promise<Hospitalization> {
    const hospitalization = await this.findOne(id, actor);
    const oldStatus = hospitalization.status;

    // ✅ Règle métier: une hospitalisation terminée ne peut plus être modifiée via updateStatus.
    // La réouverture passe uniquement par l'action dédiée reopenHospitalization().
    if (
      HospitalizationService.isTerminalStatus(
        hospitalization.status,
        hospitalization.dischargeType,
      )
    ) {
      throw new ForbiddenException(
        "Cette hospitalisation est terminée et ne peut plus être modifiée. Utilisez l'action de réouverture dédiée si nécessaire.",
      );
    }

    hospitalization.status = status;
    if (notes) {
      hospitalization.medicalNotes = hospitalization.medicalNotes
        ? `${hospitalization.medicalNotes}\n\n${notes}`
        : notes;
    }

    await this.hospitalizationRepository.save(hospitalization);

    // ✅ Invalider cache après modification
    const ownerUserId = this.resolveOwnerUserId(actor);
    await this.bumpUserCacheVersion(ownerUserId);
    await this.dashboardCacheService.invalidateDashboardCache(ownerUserId);

    this.logger.log(
      `Statut de l'hospitalisation ${id} mis à jour: ${oldStatus} -> ${status}`,
    );

    // Émettre un événement pour les WebSockets
    this.eventEmitter.emit('hospitalization.status_updated', {
      hospitalizationId: hospitalization.id,
      patientId: hospitalization.patient.id,
      oldStatus,
      newStatus: status,
    });

    try {
      this.gateway.notifyHospitalizationUpdate(hospitalization.id, {
        action: 'status',
        oldStatus,
        newStatus: status,
      });
      this.gateway.notifyStatsUpdate();
      this.gateway.notifyDepartmentUpdate(hospitalization.department.id, {
        action: 'status',
      });
    } catch {}

    return hospitalization;
  }

  /**
   * Indique si un statut d'hospitalisation est terminal (non modifiable, jours arrêtés).
   * @param status Statut de l'hospitalisation
   * @param dischargeType Type de sortie (complète le statut pour Décès / Sortie forcée)
   */
  static isTerminalStatus(
    status: HospitalizationStatus,
    dischargeType?: DischargeType,
  ): boolean {
    // Statuts terminaux explicites
    if (
      status === HospitalizationStatus.DISCHARGED ||
      status === HospitalizationStatus.TRANSFERRED
    ) {
      return true;
    }
    // Décès / Sortie forcée enregistrés via dischargeType → l'hospitalisation est terminée
    if (
      dischargeType === DischargeType.DECEASED ||
      dischargeType === DischargeType.AGAINST_ADVICE
    ) {
      return true;
    }
    return false;
  }

  async dischargePatient(
    id: number,
    dischargeType: DischargeType,
    summary: string,
    actor: User,
    dischargeDate?: Date,
    diagnoses?: {
      finalDiagnoses?: DiagnosisInputDto[];
      causeOfDeath?: DiagnosisInputDto;
    },
  ): Promise<Hospitalization> {
    const hospitalization = await this.findOne(id, actor);

    // Vérifier si le patient peut être libéré
    if (
      HospitalizationService.isTerminalStatus(
        hospitalization.status,
        hospitalization.dischargeType,
      )
    ) {
      throw new BadRequestException(
        'Cette hospitalisation est déjà terminée (sortie, décès, transfert ou sortie forcée)',
      );
    }

    // ✅ Règle métier: une action de fin (sortie, décès, sortie forcée) arrête immédiatement
    // le comptage des jours. La date/heure réelle de fin est enregistrée ici.
    const actualDischargeDate =
      dischargeDate && !Number.isNaN(new Date(dischargeDate).getTime())
        ? new Date(dischargeDate)
        : new Date();

    // Mettre à jour les informations de sortie
    hospitalization.status = HospitalizationStatus.DISCHARGED;
    hospitalization.dischargeDate = actualDischargeDate;
    hospitalization.dischargeType = dischargeType;
    hospitalization.dischargeSummary = summary;

    await this.hospitalizationRepository.save(hospitalization);

    // ✅ Invalider cache après modification
    const ownerUserId = this.resolveOwnerUserId(actor);

    // Diagnostics de sortie / cause de décès (optionnels), non bloquants.
    const finalDiagnoses: DiagnosisInputDto[] = [
      ...(diagnoses?.finalDiagnoses ?? []),
    ];
    if (diagnoses?.causeOfDeath) {
      finalDiagnoses.push({
        ...diagnoses.causeOfDeath,
        role: DiagnosisRole.PRINCIPAL,
      });
    }
    await this.syncHospitalizationDiagnoses({
      tenantId: ownerUserId,
      patientId: hospitalization.patient.id,
      encounterId: hospitalization.id,
      hospitalizationId: hospitalization.id,
      departmentId: hospitalization.department?.id ?? null,
      practitionerMembershipId:
        hospitalization.responsibleDoctorMembership?.id ??
        hospitalization.responsibleDoctorMembershipId ??
        null,
      diagnosedAt: actualDischargeDate,
      diagnoses: finalDiagnoses,
      defaultCertainty: DiagnosisCertainty.CONFIRMED,
    });

    await this.bumpUserCacheVersion(ownerUserId);
    await this.dashboardCacheService.invalidateDashboardCache(ownerUserId);

    this.logger.log(
      `Patient ${hospitalization.patient.id} libéré de l'hospitalisation ${id}`,
    );

    // ✅ v6.0: Facturation des journées — utilise roomType (enum)
    // Règle métier : nombre de jours réellement passés dans la chambre × tarif journalier de la chambre.
    // La règle de comptage (Math.ceil) est celle déjà définie dans l'application.
    this.emitJourEtSortieFacturation(hospitalization, ownerUserId, actor.id as any);

    // Émettre un événement pour les WebSockets
    this.eventEmitter.emit('patient.discharged', {
      hospitalizationId: hospitalization.id,
      patientId: hospitalization.patient.id,
      dischargeType,
      dischargeSummary: summary,
    });

    try {
      this.gateway.notifyHospitalizationUpdate(hospitalization.id, {
        action: 'discharged',
      });
      this.gateway.notifyStatsUpdate();
      this.gateway.notifyDepartmentUpdate(hospitalization.department.id, {
        action: 'discharged',
      });
    } catch {}

    // ✅ Notification: Patient sorti
    const dischargeNotificationService = this.notificationService;
    if (dischargeNotificationService) {
      try {
        const patientName = `${hospitalization.patient.firstName} ${hospitalization.patient.lastName}`;

        // Notifier le médecin responsable
        if (hospitalization.responsibleDoctorMembership) {
          await dischargeNotificationService.createNotification({
            membershipId: hospitalization.responsibleDoctorMembership.id, // ✅ Utiliser membership ID
            type: NotificationType.HOSPITALIZATION_DISCHARGE,
            priority: NotificationPriority.MEDIUM,
            title: '✅ Sortie patient',
            message: `Patient ${patientName} sorti - ${dischargeType}`,
            data: {
              hospitalizationId: hospitalization.id,
              patientId: hospitalization.patient.id,
              dischargeType,
            },
            link: `/hospitalizations/${hospitalization.id}`,
          });
        }
      } catch (notifError) {
        this.logger.error(
          `Erreur notification sortie: ${notifError instanceof Error ? notifError.message : String(notifError)}`,
        );
      }
    }

    return hospitalization;
  }

  /**
   * Mise à jour complète d'une hospitalisation
   */
  async update(
    id: number,
    updateData: Partial<CreateHospitalizationDto>,
    membership: StaffMembership,
    userId: number,
  ): Promise<Hospitalization> {
    const hospitalization = await this.findOne(
      id,
      { id: userId } as User,
      membership,
    );
    this.logger.log(
      `🔄 Données reçues pour la mise à jour:`,
      JSON.stringify(updateData, null, 2),
    );
    this.logger.log(
      `📊 Statut actuel: ${hospitalization.status}, dischargeType: ${hospitalization.dischargeType}`,
    );

    // ✅ Vérifier si l'hospitalisation peut être modifiée (v6.0 — statut/décharge gérés par actions dédiées)
    // Bloquer les modifications si l'hospitalisation est dans un état final
    if (
      HospitalizationService.isTerminalStatus(
        hospitalization.status,
        hospitalization.dischargeType,
      )
    ) {
      this.logger.warn(
        `❌ Tentative de modification d'une hospitalisation terminée (${hospitalization.status}/${hospitalization.dischargeType}) (ID: ${id})`,
      );
      throw new ForbiddenException(
        'Cette hospitalisation ne peut plus être modifiée. Utilisez les actions dédiées (transfert, sortie, réouverture).',
      );
    }

    this.logger.log(
      `✅ Hospitalisation modifiable, traitement de la mise à jour...`,
    );

    // Sauvegarder les anciennes valeurs pour l'audit (avant les modifications)
    const oldValues = {
      status: hospitalization.status,
      roomType: hospitalization.roomType,
      room: hospitalization.room,
      bed: hospitalization.bed,
      medicalNotes: hospitalization.medicalNotes,
      treatmentPlan: hospitalization.treatmentPlan,
      transferDetails: hospitalization.transferDetails,
      departmentId: hospitalization.department?.id,
      responsibleDoctorMembershipId:
        hospitalization.responsibleDoctorMembership?.id,
      admissionReason: hospitalization.admissionReason,
      admissionDate: hospitalization.admissionDate,
      dischargeDate: hospitalization.dischargeDate,
    };

    // Mettre à jour les champs fournis
    if (updateData.admissionReason !== undefined) {
      hospitalization.admissionReason = updateData.admissionReason;
    }

    if (updateData.admissionDate !== undefined) {
      hospitalization.admissionDate = new Date(updateData.admissionDate);
    }

    // ✅ Statut n'est PAS modifiable via update() (actions dédiées uniquement)
    // Les champs de sortie (dischargeType, dischargeDate, dischargeSummary) sont
    // gérés par les endpoints d'action (discharge, transfer)

    if ((updateData as any).roomType !== undefined) {
      hospitalization.roomType = (updateData as any).roomType;
    }

    if (updateData.room !== undefined) {
      hospitalization.room = updateData.room;
    }

    if (updateData.bed !== undefined) {
      hospitalization.bed = updateData.bed;
    }

    if (updateData.medicalNotes !== undefined) {
      hospitalization.medicalNotes = updateData.medicalNotes;
    }

    if (updateData.treatmentPlan !== undefined) {
      hospitalization.treatmentPlan = updateData.treatmentPlan;
    }

    if ((updateData as any).transferDetails !== undefined) {
      hospitalization.transferDetails = (updateData as any).transferDetails;
    }

    // Mise à jour du département si fourni
    if (updateData.departmentId) {
      const department = await this.departmentRepository.findOne({
        where: { id: updateData.departmentId },
      });
      if (!department) {
        throw new NotFoundException(
          `Département avec l'ID ${updateData.departmentId} non trouvé`,
        );
      }
      assertDepartmentAccess(
        membership,
        department.id,
        `le département ${department.id}`,
      );
      hospitalization.department = department;
    }

    // Mise à jour du médecin responsable si fourni
    if (updateData.responsibleDoctorMembershipId) {
      // ✅ Utiliser directement le membership ID (UUID)
      const responsibleDoctorMembership =
        await this.membershipRepository.findOne({
          where: {
            id: updateData.responsibleDoctorMembershipId,
            structureId: membership.structureId, // ✅ Isolation tenant stricte
          },
          relations: ['roles'],
        });

      if (!responsibleDoctorMembership) {
        throw new NotFoundException(
          `Médecin membership avec l'ID ${updateData.responsibleDoctorMembershipId} non trouvé ou n'appartient pas à votre structure`,
        );
      }

      // ✅ Vérifier que le membership est actif et a un rôle médical
      if (!responsibleDoctorMembership.isCurrentlyActive()) {
        throw new BadRequestException(
          "Le membership du médecin responsable n'est pas actif",
        );
      }

      if (!responsibleDoctorMembership.hasMedicalRoles()) {
        throw new BadRequestException(
          "Le membership sélectionné n'a pas de rôle médical",
        );
      }

      this.logger.log(
        `✅ Médecin responsable trouvé: membershipId=${responsibleDoctorMembership.id}`,
      );
      hospitalization.responsibleDoctorMembership = responsibleDoctorMembership;
      hospitalization.responsibleDoctorMembershipId =
        responsibleDoctorMembership.id;
    }

    // Mise à jour de la consultation d'origine si fournie
    if (updateData.originConsultationId) {
      const originConsultation = await this.consultationRepository.findOne({
        where: { id: updateData.originConsultationId, user: { id: userId } },
      });

      if (!originConsultation) {
        throw new NotFoundException(
          `Consultation avec l'ID ${updateData.originConsultationId} non trouvée`,
        );
      }
      hospitalization.originConsultation = originConsultation;
    }

    // Sauvegarder les modifications
    this.logger.log(
      `💾 Sauvegarde de l'hospitalisation ${id} avec statut: ${hospitalization.status}`,
    );
    const updated = await this.hospitalizationRepository.save(hospitalization);
    this.logger.log(
      `✅ Hospitalisation ${id} sauvegardée avec statut: ${updated.status}`,
    );

    // Diagnostics d'admission mis à jour (optionnel), non bloquant.
    if (updateData.admissionDiagnoses !== undefined) {
      await this.syncHospitalizationDiagnoses({
        tenantId: userId,
        patientId: updated.patient?.id ?? (updated as any).patientId,
        encounterId: updated.id,
        hospitalizationId: updated.id,
        departmentId: updated.department?.id ?? null,
        practitionerMembershipId:
          updated.responsibleDoctorMembership?.id ??
          updated.responsibleDoctorMembershipId ??
          null,
        diagnosedAt: updated.admissionDate ?? new Date(),
        diagnoses: updateData.admissionDiagnoses,
        defaultCertainty: DiagnosisCertainty.SUSPECTED,
      });
    }

    // ✅ Invalider cache après modification
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);

    this.logger.log(`✅ Hospitalisation ${id} mise à jour avec succès`);

    // Audit log
    await this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.HOSPITALIZATION,
      resourceId: updated.id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      endpoint: `/api/hospitalizations/${id}`,
      httpMethod: 'PATCH',
      oldValues,
      newValues: {
        status: updated.status,
        roomType: updated.roomType,
        room: updated.room,
        bed: updated.bed,
        medicalNotes: updated.medicalNotes,
        treatmentPlan: updated.treatmentPlan,
        transferDetails: updated.transferDetails,
        departmentId: updated.department?.id,
        responsibleDoctorMembershipId: updated.responsibleDoctorMembership?.id,
      },
      metadata: {
        message: `Mise à jour de l'hospitalisation ${updated.id}`,
        hospitalizationId: updated.id,
      },
    });

    // Émettre un événement pour les WebSockets
    this.eventEmitter.emit('hospitalization.updated', {
      hospitalizationId: updated.id,
      patientId: updated.patient.id,
      updateData,
    });

    try {
      this.gateway.notifyHospitalizationUpdate(updated.id, {
        action: 'updated',
        updateData,
      });
      this.gateway.notifyStatsUpdate();
      this.gateway.notifyDepartmentUpdate(updated.department.id, {
        action: 'updated',
      });
    } catch {}

    // Recharger avec toutes les relations pour la réponse
    return this.findOne(id, { id: userId } as User, membership);
  }

  async getFollowUps(
    hospitalizationId: number,
    actor: User,
    membership?: StaffMembership,
  ): Promise<HospitalizationFollowUp[]> {
    const hospitalization = await this.findOne(
      hospitalizationId,
      actor,
      membership,
    );

    return this.followUpRepository.find({
      where: { hospitalization: { id: hospitalization.id } },
      relations: ['staffMembership'],
      order: { dateTime: 'DESC' },
    });
  }

  /**
   * Obtenir les statistiques d'hospitalisation par département
   */
  async getHospitalizationStatsByDepartment(
    actor: User,
    startDate?: string,
    endDate?: string,
  ) {
    const ownerUserId = this.resolveOwnerUserId(actor);
    const dateFilter: any = {};

    if (startDate && endDate) {
      dateFilter.admissionDate = {
        $gte: new Date(startDate),
        $lte: new Date(endDate),
      };
    }

    // Requête pour obtenir le nombre d'hospitalisations par département
    const stats = await this.hospitalizationRepository
      .createQueryBuilder('h')
      .select([
        'd.id as departmentId',
        'd.name as departmentName',
        'd.code as departmentCode',
        'COUNT(h.id) as totalHospitalizations',
        'COUNT(CASE WHEN h.status = :admitted THEN 1 END) as admitted',
        'COUNT(CASE WHEN h.status = :inTreatment THEN 1 END) as inTreatment',
        'COUNT(CASE WHEN h.status = :stable THEN 1 END) as stable',
        'COUNT(CASE WHEN h.status = :critical THEN 1 END) as critical',
        'COUNT(CASE WHEN h.status = :pendingDischarge THEN 1 END) as pendingDischarge',
        'COUNT(CASE WHEN h.status = :discharged THEN 1 END) as discharged',
        'COUNT(CASE WHEN h.status = :transferred THEN 1 END) as transferred',
      ])
      .leftJoin('h.department', 'd')
      .where('h.user.id = :userId', { userId: ownerUserId })
      .andWhere(
        startDate && endDate
          ? 'h.admissionDate BETWEEN :startDate AND :endDate'
          : '1=1',
        startDate && endDate
          ? { startDate: new Date(startDate), endDate: new Date(endDate) }
          : {},
      )
      .setParameter('admitted', HospitalizationStatus.ADMITTED)
      .setParameter('inTreatment', HospitalizationStatus.IN_TREATMENT)
      .setParameter('stable', 'NONEXISTENT_STABLE') // v6.0 rétrocompat: renvoie 0
      .setParameter('critical', 'NONEXISTENT_CRITICAL') // v6.0 rétrocompat: renvoie 0
      .setParameter('pendingDischarge', HospitalizationStatus.PENDING_DISCHARGE)
      .setParameter('discharged', HospitalizationStatus.DISCHARGED)
      .setParameter('transferred', HospitalizationStatus.TRANSFERRED)
      .groupBy('d.id, d.name, d.code')
      .orderBy('totalHospitalizations', 'DESC');

    applyDepartmentScopeToQuery(stats, actor as any, ['h.departmentId']);

    const departmentStats = await stats.getRawMany();

    // Calculer les statistiques globales
    const totalStatsQuery = this.hospitalizationRepository
      .createQueryBuilder('h')
      .select([
        'COUNT(h.id) as totalHospitalizations',
        'COUNT(CASE WHEN h.status IN (:...activeStatuses) THEN 1 END) as activeHospitalizations',
        'COUNT(CASE WHEN h.status = :discharged THEN 1 END) as dischargedHospitalizations',
      ])
      .where('h.user.id = :userId', { userId: ownerUserId })
      .andWhere(
        startDate && endDate
          ? 'h.admissionDate BETWEEN :startDate AND :endDate'
          : '1=1',
        startDate && endDate
          ? { startDate: new Date(startDate), endDate: new Date(endDate) }
          : {},
      )
      .setParameter('activeStatuses', [
        HospitalizationStatus.ADMITTED,
        HospitalizationStatus.IN_TREATMENT,
        HospitalizationStatus.PENDING_DISCHARGE,
      ])
      .setParameter('discharged', HospitalizationStatus.DISCHARGED);

    applyDepartmentScopeToQuery(totalStatsQuery, actor as any, [
      'h.departmentId',
    ]);

    const totalStats = await totalStatsQuery.getRawOne();

    return {
      period: {
        startDate: startDate || null,
        endDate: endDate || null,
      },
      summary: {
        totalDepartments: departmentStats.length,
        totalHospitalizations: parseInt(
          totalStats?.totalHospitalizations || '0',
        ),
        activeHospitalizations: parseInt(
          totalStats?.activeHospitalizations || '0',
        ),
        dischargedHospitalizations: parseInt(
          totalStats?.dischargedHospitalizations || '0',
        ),
      },
      byDepartment: departmentStats.map((stat) => ({
        departmentId: parseInt(stat.departmentId),
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        totalHospitalizations: parseInt(stat.totalHospitalizations),
        byStatus: {
          admitted: parseInt(stat.admitted),
          inTreatment: parseInt(stat.inTreatment),
          stable: parseInt(stat.stable),
          critical: parseInt(stat.critical),
          pendingDischarge: parseInt(stat.pendingDischarge),
          discharged: parseInt(stat.discharged),
          transferred: parseInt(stat.transferred),
        },
        activePatients:
          parseInt(stat.admitted) +
          parseInt(stat.inTreatment) +
          parseInt(stat.pendingDischarge),
      })),
    };
  }

  /**
   * Obtenir le nombre de patients actuellement hospitalisés par département
   */
  async getCurrentHospitalizedPatientsByDepartment(
    actor: User,
    membership?: StaffMembership,
  ) {
    // ✅ CORRECTION: le controller fournit { userId, structureId } (pas `id`).
    // `actor.id` était undefined ⇒ la requête ne filtrait sur aucun tenant et
    // renvoyait toujours un résultat vide. On aligne sur les autres méthodes
    // (resolveOwnerUserId) pour un tenant correct sans mélange inter-structures.
    const ownerUserId = this.resolveOwnerUserId(actor);

    // ✅ Cache versionnée (invalidée par bumpUserCacheVersion sur tout changement
    // de statut : admission, transfert, mise en attente, sortie, réouverture…).
    const cacheVersion = await this.getUserCacheVersion(ownerUserId);
    const cacheKey = `hospitalizations:v${cacheVersion}:dept-stats:${ownerUserId}:${getDepartmentScopeCacheKey(membership)}`;
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for hospitalization dept stats: ${cacheKey}`);
      return cached;
    }

    const activeStatuses = [
      HospitalizationStatus.ADMITTED,
      HospitalizationStatus.IN_TREATMENT,
      HospitalizationStatus.PENDING_DISCHARGE,
    ];

    const statsQuery = this.hospitalizationRepository
      .createQueryBuilder('h')
      .select([
        'd.id as departmentId',
        'd.name as departmentName',
        'd.code as departmentCode',
        'COUNT(h.id) as currentPatients',
      ])
      .leftJoin('h.department', 'd')
      .where('h.user.id = :userId', { userId: ownerUserId })
      .andWhere('h.status IN (:...activeStatuses)', { activeStatuses })
      .groupBy('d.id, d.name, d.code')
      .orderBy('currentPatients', 'DESC');

    applyDepartmentScopeToQuery(statsQuery, actor as any, ['h.departmentId']);

    const stats = await statsQuery.getRawMany();

    const result = {
      totalActivePatients: stats.reduce(
        (sum, stat) => sum + parseInt(stat.currentPatients),
        0,
      ),
      departments: stats.map((stat) => ({
        departmentId: parseInt(stat.departmentId),
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        currentPatients: parseInt(stat.currentPatients),
      })),
    };

    // TTL court : agrégat dashboard, la version garantit l'invalidation immédiate.
    await this.cacheManager.set(cacheKey, result, 30 * 1000);
    return result;
  }

  // ─────────────────────────────────────────────
  // v6.0: Actions de statut dédiées
  // ─────────────────────────────────────────────

  async setPendingDischarge(id: number, userId: number, membership?: StaffMembership): Promise<Hospitalization> {
    const h = await this.findOne(id, { id: userId } as User, membership);
    if (h.status !== HospitalizationStatus.IN_TREATMENT) {
      throw new BadRequestException('Seule une hospitalisation en traitement peut être mise en attente de sortie');
    }
    const oldStatus = h.status;
    h.status = HospitalizationStatus.PENDING_DISCHARGE;
    h.pendingDischargeDate = new Date();
    await this.hospitalizationRepository.save(h);
    await this.bumpUserCacheVersion(userId);
    this.logger.log(`Hospitalisation ${id}: ${oldStatus} → PENDING_DISCHARGE`);
    // Audit + WS
    this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.HOSPITALIZATION,
      resourceId: h.id,
      membershipId: membership?.id,
      userId,
      endpoint: `/hospitalizations/${id}/pending-discharge`,
      httpMethod: 'PATCH',
      oldValues: { status: oldStatus },
      newValues: { status: h.status, pendingDischargeDate: h.pendingDischargeDate },
      metadata: { message: 'Patient mis en attente de sortie' },
    });
    this.emitHospitalizationUpdate(h, 'pending_discharge');
    return h;
  }

  async transferPatient(id: number, userId: number, membership?: StaffMembership, transferDetails?: string, transferDate?: Date): Promise<Hospitalization> {
    const h = await this.findOne(id, { id: userId } as User, membership);
    const oldStatus = h.status;

    // ✅ Règle métier: un transfert est un statut de fin → l'hospitalisation est terminée
    if (HospitalizationService.isTerminalStatus(h.status, h.dischargeType)) {
      throw new BadRequestException(
        'Cette hospitalisation est déjà terminée (sortie, décès, transfert ou sortie forcée)',
      );
    }

    h.status = HospitalizationStatus.TRANSFERRED;
    // ✅ Arrêt immédiat du comptage des jours : la date de transfert devient la date de fin
    h.dischargeDate =
      transferDate && !Number.isNaN(new Date(transferDate).getTime())
        ? new Date(transferDate)
        : new Date();
    h.dischargeType = DischargeType.TRANSFER;
    if (transferDetails) h.transferDetails = transferDetails;
    await this.hospitalizationRepository.save(h);
    await this.bumpUserCacheVersion(userId);

    this.logger.log(
      `Hospitalisation ${id}: ${oldStatus} → TRANSFERRED (dischargeDate=${h.dischargeDate.toISOString()})`,
    );

    // ✅ Facturation immédiate du transfert (jours réellement effectués + clôture)
    this.logger.log(
      `Génération des factures journalières pour le transfert de l'hospitalisation #${id}`,
    );
    this.emitJourEtSortieFacturation(h, userId, membership?.id || '');

    // Émettre un événement pour les WebSockets
    this.eventEmitter.emit('patient.discharged', {
      hospitalizationId: h.id,
      patientId: h.patient?.id,
      dischargeType: DischargeType.TRANSFER,
      dischargeSummary: transferDetails || 'Transfert',
    });

    this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.HOSPITALIZATION,
      resourceId: h.id,
      membershipId: membership?.id,
      userId,
      endpoint: `/hospitalizations/${id}/transfer`,
      httpMethod: 'PATCH',
      oldValues: { status: oldStatus, dischargeDate: undefined },
      newValues: {
        status: h.status,
        transferDetails: h.transferDetails,
        dischargeDate: h.dischargeDate,
      },
      metadata: { message: 'Patient transféré' },
    });
    this.emitHospitalizationUpdate(h, 'transferred');
    return h;
  }

  async reopenHospitalization(id: number, userId: number, membership?: StaffMembership): Promise<Hospitalization> {
    const h = await this.findOne(id, { id: userId } as User, membership);

    // ✅ Réouverture autorisée pour : Sortie (DISCHARGED) et Transfert (TRANSFERRED).
    // ❌ Refusée pour un décès (le statut d'un patient décédé ne doit pas être réouvert).
    const isDischargedOrTransferred =
      h.status === HospitalizationStatus.DISCHARGED ||
      h.status === HospitalizationStatus.TRANSFERRED;
    if (!isDischargedOrTransferred) {
      throw new BadRequestException(
        'Seule une hospitalisation sortie ou transférée peut être rouverte',
      );
    }
    if (h.dischargeType === DischargeType.DECEASED) {
      throw new BadRequestException(
        "Une hospitalisation clôturée par un décès ne peut pas être rouverte",
      );
    }

    const oldStatus = h.status;
    h.status = HospitalizationStatus.IN_TREATMENT;
    h.dischargeDate = undefined as any;
    h.dischargeType = undefined as any;
    h.dischargeSummary = undefined;
    h.transferDetails = undefined as any;
    await this.hospitalizationRepository.save(h);
    await this.bumpUserCacheVersion(userId);
    this.logger.log(`Hospitalisation ${id}: ${oldStatus} → IN_TREATMENT (réouverture)`);
    this.auditService.logAsync({
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.HOSPITALIZATION,
      resourceId: h.id,
      membershipId: membership?.id,
      userId,
      endpoint: `/hospitalizations/${id}/reopen`,
      httpMethod: 'PATCH',
      oldValues: { status: oldStatus, dischargeDate: h.dischargeDate },
      newValues: { status: h.status },
      metadata: { message: 'Hospitalisation rouverte' },
    });
    this.emitHospitalizationUpdate(h, 'reopened');
    return h;
  }

  private emitHospitalizationUpdate(h: Hospitalization, action: string): void {
    this.eventEmitter.emit('hospitalization.status_updated', {
      hospitalizationId: h.id,
      patientId: h.patient?.id,
      newStatus: h.status,
    });
    try {
      this.gateway.notifyHospitalizationUpdate(h.id, { action });
      this.gateway.notifyStatsUpdate();
      this.gateway.notifyDepartmentUpdate(h.department?.id, { action });
    } catch {}
  }

  /**
   * Supprimer une hospitalisation
   * ✅ SÉCURITÉ: Seul ADMIN peut supprimer une hospitalisation
   */
  async delete(
    id: number,
    membership: StaffMembership,
    userId: number,
  ): Promise<{ message: string }> {
    // ✅ SÉCURITÉ: Seul ADMIN peut supprimer
    if (!membership.hasAdminRoles()) {
      throw new ForbiddenException(
        'Seul un administrateur peut supprimer une hospitalisation.',
      );
    }

    const hospitalization = await this.hospitalizationRepository.findOne({
      where: { id },
      relations: [
        'patient',
        'responsibleDoctorMembership',
        'department',
        'user',
      ],
    });

    if (!hospitalization) {
      throw new NotFoundException(
        `Hospitalisation avec l'ID ${id} non trouvée`,
      );
    }

    // ✅ SÉCURITÉ: Vérifier que l'hospitalisation appartient au tenant
    if (hospitalization.user.id !== userId) {
      throw new ForbiddenException(
        "Vous n'avez pas le droit de supprimer cette hospitalisation",
      );
    }

    assertDepartmentAccess(
      membership,
      hospitalization.department?.id,
      `l'hospitalisation ${id}`,
    );

    // Enregistrer l'audit avant suppression
    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.HOSPITALIZATION,
      resourceId: id,
      membershipId: membership.id, // ✅ Utiliser membership ID
      userId: userId,
      endpoint: `/api/hospitalizations/${id}`,
      httpMethod: 'DELETE',
      oldValues: {
        id: hospitalization.id,
        patientId: hospitalization.patient.id,
        departmentId: hospitalization.department.id,
      },
      metadata: {
        message: `Suppression de l'hospitalisation ${id}`,
        patientId: hospitalization.patient.id,
        departmentId: hospitalization.department.id,
      },
    });

    // Supprimer l'hospitalisation
    await this.hospitalizationRepository.remove(hospitalization);
    await this.bumpUserCacheVersion(userId);
    await this.dashboardCacheService.invalidateDashboardCache(userId);
    this.logger.log(
      `Hospitalisation ${id} supprimée par le membership ${membership.id}`,
    );

    // Notifier via WebSocket
    try {
      this.gateway.notifyStatsUpdate();
      this.gateway.notifyDepartmentUpdate(hospitalization.department.id, {
        action: 'deleted',
        id,
      });
    } catch {}

    return { message: 'Hospitalisation supprimée avec succès' };
  }

  /**
   * Vérifie si l'utilisateur a un accès administrateur
   */
  private hasAdminAccess(user: User): boolean {
    // Vérifier les rôles d'administration possibles
    const userAny = user as any;
    return (
      userAny.role === 'admin' ||
      userAny.role === 'ADMIN_LOCAL' ||
      userAny.role === 'ADMIN_GLOBAL' ||
      userAny.staffRole === 'ADMIN_LOCAL' ||
      userAny.staffRole === 'ADMIN_GLOBAL'
    );
  }

  /**
   * Liste des patients en état critique.
   *
   * ✅ v6.3 : seuls les patients RÉELLEMENT marqués urgents apparaissent.
   * Un patient n'est considéré critique/urgent que si sa consultation
   * d'origine a un niveau d'urgence ELEVEE ou CRITIQUE. Un patient dont
   * l'urgence n'est pas définie (ou absente) n'apparaît PAS, même si son
   * hospitalisation est en cours.
   */
  async getPatientsCritiques(userId: number, membership?: StaffMembership) {
    const queryBuilder = this.hospitalizationRepository
      .createQueryBuilder('h')
      .leftJoinAndSelect('h.patient', 'patient')
      .leftJoinAndSelect('h.responsibleDoctorMembership', 'doctorMembership')
      .leftJoinAndSelect('doctorMembership.identity', 'doctorIdentity')
      .leftJoinAndSelect('h.department', 'department')
      .leftJoinAndSelect('h.originConsultation', 'originConsultation')
      .leftJoin('h.user', 'user')
      .where('user.id = :userId', { userId })
      .andWhere('h.status IN (:...statuses)', {
        statuses: [HospitalizationStatus.IN_TREATMENT, HospitalizationStatus.PENDING_DISCHARGE],
      })
      // ✅ Seuls les patients marqués urgents (consultation d'origine ELEVEE/CRITIQUE)
      .andWhere('originConsultation.niveauUrgence IN (:...urgences)', {
        urgences: [NiveauUrgence.ELEVEE, NiveauUrgence.CRITIQUE],
      })
      .orderBy('h.admissionDate', 'DESC')
      .limit(20);

    applyDepartmentScopeToQuery(queryBuilder, membership, ['h.departmentId']);

    return await queryBuilder.getMany();
  }

  /**
   * Liste des sorties prévues aujourd'hui
   * Note: Utilise dischargeDate si disponible, sinon admissionDate comme fallback
   */
  async getSortiesPrevues(userId: number, membership?: StaffMembership) {
    const queryBuilder = this.hospitalizationRepository
      .createQueryBuilder('h')
      .leftJoinAndSelect('h.patient', 'patient')
      .leftJoinAndSelect('h.responsibleDoctorMembership', 'doctorMembership')
      .leftJoinAndSelect('doctorMembership.identity', 'doctorIdentity')
      .leftJoinAndSelect('h.department', 'department')
      .leftJoin('h.user', 'user')
      .where('user.id = :userId', { userId })
      .andWhere('h.status = :status', {
        status: HospitalizationStatus.PENDING_DISCHARGE,
      })
      .orderBy('h.dischargeDate', 'ASC', 'NULLS LAST') // Utiliser dischargeDate au lieu de expectedDischargeDate
      .limit(20);

    applyDepartmentScopeToQuery(queryBuilder, membership, ['h.departmentId']);

    return await queryBuilder.getMany();
  }

  /**
   * Règle de comptage des jours d'hospitalisation (source unique).
   * Identique au comportement historique : différence entre la date de fin réelle et l'admission,
   * arrondie au plafond (une journée entamée compte), minimum 1 jour.
   */
  static calculeNombreJoursHospitalisation(
    admissionDate: Date,
    dischargeDate?: Date | null,
  ): number {
    const admission = new Date(admissionDate);
    if (!dischargeDate) {
      // Hospitalisation encore active → comptage jusqu'à aujourd'hui
      return Math.max(1, Math.ceil((Date.now() - admission.getTime()) / (1000 * 60 * 60 * 24)));
    }
    const discharge = new Date(dischargeDate);
    return Math.max(1, Math.ceil((discharge.getTime() - admission.getTime()) / (1000 * 60 * 60 * 24)));
  }

  /**
   * Émet les événements de facturation pour une hospitalisation terminée :
   * 1. Un événement `hospitalisation.jour.facturable` par jour réellement effectué dans la chambre
   *    (le tarif journalier de la chambre est résolu par le listener → CHAMBRE_<type>).
   * 2. L'événement `hospitalisation.sortie` pour les frais de clôture.
   * Idempotence assurée côté facturation via billingAnchor JOUR_<n> / SORTIE.
   */
  private emitJourEtSortieFacturation(
    hospitalization: Hospitalization,
    userId: number,
    membershipId: string,
  ): void {
    const admissionDate = new Date(hospitalization.admissionDate);
    const dischargeDate = new Date(hospitalization.dischargeDate!);
    const msPerDay = 1000 * 60 * 60 * 24;
    const nombreJours = HospitalizationService.calculeNombreJoursHospitalisation(
      admissionDate,
      dischargeDate,
    );

    const typeChambre = hospitalization.roomType || 'STANDARD';

    this.logger.log(
      `Génération des factures journalières: ${nombreJours} jour(s) pour hospitalisation #${hospitalization.id} (chambre ${typeChambre})`,
    );

    // Émet un événement par journée (idempotent via billingAnchor dans le listener)
    for (let jour = 1; jour <= nombreJours; jour++) {
      this.eventEmitter.emit('hospitalisation.jour.facturable', {
        hospitalizationId: hospitalization.id,
        patientId: hospitalization.patient?.id,
        jourCount: jour,
        typeChambre,
        userId,
        membershipId,
        dateJour: new Date(admissionDate.getTime() + (jour - 1) * msPerDay),
      });
    }

    // ✅ Événement de facturation sortie hospitalisation (frais de clôture)
    this.eventEmitter.emit('hospitalisation.sortie', {
      hospitalizationId: hospitalization.id,
      patientId: hospitalization.patient?.id,
      userId,
      membershipId,
    });
  }

  /**
   * Statistiques des hospitalisations terminées : décès, sorties, transferts, sorties forcées.
   * Renvoie les vrais comptes + listes (patient, dates, chambre, jours, statut, type de sortie).
   */
  async getTerminatedHospitalizationsStats(
    userId: number,
    membership?: StaffMembership,
  ) {
    const queryBuilder = this.hospitalizationRepository
      .createQueryBuilder('h')
      .leftJoinAndSelect('h.patient', 'patient')
      .leftJoinAndSelect('h.responsibleDoctorMembership', 'doctorMembership')
      .leftJoinAndSelect('doctorMembership.identity', 'doctorIdentity')
      .leftJoinAndSelect('h.department', 'department')
      .leftJoin('h.user', 'user')
      .where('user.id = :userId', { userId })
      .andWhere('h.status IN (:...terminalStatuses)', {
        terminalStatuses: [
          HospitalizationStatus.DISCHARGED,
          HospitalizationStatus.TRANSFERRED,
        ],
      })
      .orderBy('h.dischargeDate', 'DESC');

    applyDepartmentScopeToQuery(queryBuilder, membership, ['h.departmentId']);

    const rows = await queryBuilder.getMany();

    const deces: any[] = [];
    const sorties: any[] = [];
    const sortiesForcees: any[] = [];
    const transferts: any[] = [];

    for (const h of rows) {
      const days = HospitalizationService.calculeNombreJoursHospitalisation(
        h.admissionDate,
        h.dischargeDate,
      );
      const item = {
        id: h.id,
        patientId: h.patient?.id,
        patientName: `${h.patient?.firstName || ''} ${h.patient?.lastName || ''}`.trim(),
        admissionDate: h.admissionDate,
        dischargeDate: h.dischargeDate || null,
        roomType: h.roomType || null,
        room: h.room || null,
        bed: h.bed || null,
        days,
        status: h.status,
        dischargeType: h.dischargeType || null,
        departmentId: h.department?.id,
        departmentName: h.department?.name,
        responsibleDoctorMembershipId: h.responsibleDoctorMembershipId,
        doctorName: h.responsibleDoctorMembership?.identity
          ? `${h.responsibleDoctorMembership.identity.prenom || ''} ${h.responsibleDoctorMembership.identity.nom || ''}`.trim()
          : null,
      };

      if (h.dischargeType === DischargeType.DECEASED) {
        deces.push(item);
      } else if (h.dischargeType === DischargeType.AGAINST_ADVICE) {
        sortiesForcees.push(item);
      } else if (h.status === HospitalizationStatus.TRANSFERRED) {
        transferts.push(item);
      } else {
        sorties.push(item);
      }
    }

    return {
      deces: { count: deces.length, items: deces },
      sorties: { count: sorties.length, items: sorties },
      transferts: { count: transferts.length, items: transferts },
      sortiesForcees: { count: sortiesForcees.length, items: sortiesForcees },
      totalTerminees: rows.length,
    };
  }

  private async getUserCacheVersion(userId: number): Promise<number> {
    const versionKey = `hospitalizations:cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpUserCacheVersion(userId: number): Promise<void> {
    const versionKey = `hospitalizations:cache-version:${userId}`;
    const current = await this.getUserCacheVersion(userId);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }
}
