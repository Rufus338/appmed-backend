import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
  InternalServerErrorException,
  Inject,
  Optional,
  forwardRef,
  HttpException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, SelectQueryBuilder } from 'typeorm';
import { Patient } from './patient.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { CreatePatientVitalsDto } from './dto/create-patient-vitals.dto';
import { plainToInstance } from 'class-transformer';
import { PatientResponseDto } from './dto/patient-response.dto';
import { Staff, StaffRole } from '../staff/staff.entity';

import { Consultation } from '../consultation/consultation.entity';
import { Examen } from '../examens/examens.entity';
import { Ordonnance } from '../ordonnance/ordonnance.entity';
import { ActeChirurgical } from '../acte-chirurgical/acte-chirurgical.entity';
import { DossierMedical } from '../dossier-medical/dossier-medical.entity';
import { User } from '../user/user.entity';
import { TransferPatientDto } from './dto/transfer-patient.dto';
import { GetPatientsDto } from './dto/get-patients.dto';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';
import { CursorPaginationService } from '../common/pagination/cursor-pagination.service';
import { CursorPaginationResult } from '../common/pagination/cursor-pagination.dto';
import { PatientDomain } from './domain/patient.domain'; // ✅ MOYEN #11: Domain layer
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { DashboardCacheService } from '../dashboard/dashboard-cache.service';
import { QuotaService } from '../quota/services/quota.service';
import { QuotaModuleType } from '../quota/quota.types';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { ClinicalContextWebSocketGateway } from '../clinical-context/gateways/clinical-context-websocket.gateway';
import {
  applyDepartmentScopeToQuery,
  getDepartmentScopeCacheKey,
} from '../staff/utils/department-access.util';

@Injectable()
export class PatientService {
  private readonly logger = new Logger(PatientService.name);

  constructor(
    @InjectRepository(Patient) private patientRepo: Repository<Patient>,
    @InjectRepository(User) private userRepo: Repository<User>,
    @InjectRepository(Staff) private staffRepo: Repository<Staff>,
    private readonly cursorPaginationService: CursorPaginationService,
    @InjectRepository(Consultation)
    private consultationRepo: Repository<Consultation>,
    @InjectRepository(Examen) private examenRepo: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private ordonnanceRepo: Repository<Ordonnance>,
    @InjectRepository(ActeChirurgical)
    private acteChirurgicalRepo: Repository<ActeChirurgical>,
    @InjectRepository(DossierMedical)
    private dossierMedicalRepo: Repository<DossierMedical>,
    private readonly auditService: AuditService,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly dashboardCacheService: DashboardCacheService,
    private readonly quotaService: QuotaService,
    @Optional()
    @Inject(forwardRef(() => ClinicalContextWebSocketGateway))
    private readonly websocketGateway?: ClinicalContextWebSocketGateway,
  ) {}

  async create(createPatientDto: CreatePatientDto, staff: Staff) {
    // ✅ MOYEN #11: Utiliser domain logic pour validation et filtrage
    try {
      PatientDomain.validate(createPatientDto);
    } catch (error) {
      if (error instanceof HttpException) {
        throw error;
      }

      throw new BadRequestException(
        error instanceof Error ? error.message : 'Données patient invalides',
      );
    }

    const dto = PatientDomain.filterFieldsByRole(staff.role, createPatientDto);
    const tenantUserId = staff.user.id;
    const isOwner = !!(staff as any).isOwner;

    // EXECUTE WITH QUOTA — quota check + patient creation in ONE atomic transaction.
    // Guarantees: no quota consumed without patient created, no patient created without quota consumed.
    // ✅ OWNER BYPASS: Les propriétaires peuvent dépasser la limite, mais l'usage est maintenant enregistré.
    const savedPatient = await this.quotaService.executeWithQuota(
      tenantUserId,
      QuotaModuleType.PATIENTS,
      async (tx) => {
        const patientData: any = {
          ...dto,
          user: { id: tenantUserId },
        };

        // Enregistrer le créateur si ce n'est pas le propriétaire direct
        if (!isOwner) {
          patientData.createdByStaffId = staff.id;
        }

        const patient = tx.getRepository(Patient).create(patientData);
        const _saved = await tx.getRepository(Patient).save(patient);
        return Array.isArray(_saved) ? _saved[0] : _saved;
      },
      { bypassLimit: isOwner },
    );
    if (!savedPatient) {
      this.logger.error('Failed to save patient', {
        staffId: staff.id,
        userId: staff.user.id,
        patientData: createPatientDto,
      });
      throw new InternalServerErrorException(
        'Une erreur est survenue lors de la création du patient. Veuillez réessayer.',
      );
    }

    // Audit log pour la création (non-bloquant)
    try {
      await this.auditService.logAsync({
        action: AuditAction.CREATE,
        resourceType: AuditResourceType.PATIENT,
        resourceId: savedPatient.id,
        staffId: isOwner ? undefined : staff.id,
        userId: staff.user.id,
        endpoint: '/api/patients',
        httpMethod: 'POST',
        newValues: {
          id: savedPatient.id,
          firstName: savedPatient.firstName,
          lastName: savedPatient.lastName,
          dateOfBirth: savedPatient.dateOfBirth,
          gender: savedPatient.gender,
        },
        metadata: {
          message: 'Patient créé',
        },
      });
    } catch (auditErr) {
      this.logger.error(
        '[PatientService] Audit log failed for patient creation, ignoring',
        auditErr instanceof Error ? auditErr.message : String(auditErr),
      );
    }

    // ✅ Invalider le cache du dashboard et des statistiques après création (non-bloquant)
    const userId = tenantUserId;
    try {
      await this.invalidateDashboardCache(userId);
    } catch (cacheErr) {
      this.logger.warn(
        '[PatientService] Cache invalidation failed, ignoring',
        cacheErr instanceof Error ? cacheErr.message : String(cacheErr),
      );
    }

    return {
      message: 'Patient successfully created',
      data: plainToInstance(PatientResponseDto, savedPatient, {
        excludeExtraneousValues: true,
      }),
    };
  }

  /**
   * ✅ OPTIMISÉ: Pagination cursor-based + Cache Redis + QueryBuilder optimisé
   * Performance: 20-80ms avec cache, 100-300ms sans cache
   */
  async findAllPaginated(
    userId: number,
    page?: number,
    limit?: number,
    search?: string,
    sort: 'ASC' | 'DESC' = 'DESC',
    gender?: string,
    archived?: boolean,
    sex?: string,
    cursor?: string, // ✅ Nouveau paramètre cursor
  ) {
    // ✅ Cache key basé sur TOUS les paramètres (page, tri, sexe inclus) pour
    // éviter toute collision entre pages/filtres. Le userId garantit l'isolation
    // par structure.
    const cacheKey = `patients:${userId}:page:${page ?? 'none'}:cur:${cursor || 'first'}:lim:${limit || 50}:q:${search || ''}:g:${gender || ''}:sx:${sex || ''}:sort:${sort}:arch:${archived || false}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for patients list: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: projection des seules colonnes exposées par
    // PatientResponseDto. Le join `patient.user` et les JSON volumineux
    // (vitalsHistory/latestVitals) n'étaient pas utilisés par le DTO.
    const queryBuilder = this.patientRepo
      .createQueryBuilder('patient')
      .select([
        'patient.id',
        'patient.firstName',
        'patient.lastName',
        'patient.dateOfBirth',
        'patient.gender',
        'patient.phone',
        'patient.email',
        'patient.address',
        'patient.profession',
        'patient.bloodType',
        'patient.status',
        'patient.antecedentsMedicaux',
        'patient.antecedentsChirurgicaux',
        'patient.antecedentsFamiliaux',
        'patient.allergies',
        'patient.emergencyContactName',
        'patient.emergencyContactPhone',
        'patient.emergencyContactRelationship',
        'patient.notes',
        'patient.isArchived',
        'patient.userId',
        'patient.createdAt',
        'patient.updatedAt',
      ])
      .where('patient.userId = :userId', { userId });

    // ✅ Filtres avec index
    if (archived !== undefined) {
      queryBuilder.andWhere('patient.isArchived = :archived', { archived });
    } else {
      queryBuilder.andWhere('patient.isArchived = false');
    }

    if (gender || sex) {
      queryBuilder.andWhere('patient.gender = :gender', {
        gender: gender || sex,
      });
    }

    if (search) {
      queryBuilder.andWhere(
        '(patient.lastName ILIKE :search OR patient.firstName ILIKE :search OR patient.phone ILIKE :search OR patient.email ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    // ✅ PAGINATION CURSOR-BASED (plus efficace que skip/take)
    const limitValue = limit || 50;

    // Si cursor fourni, utiliser cursor-based, sinon utiliser page pour compatibilité
    let result: CursorPaginationResult<Patient>;

    if (cursor || !page) {
      // Pagination cursor-based
      result = await this.cursorPaginationService.paginate(
        queryBuilder,
        cursor,
        Math.min(limitValue, 100),
        'id',
        sort,
      );

      // ✅ Log de debug pour comprendre pourquoi les patients sont vides
      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(
          `[PatientService] findAllPaginated - userId: ${userId}, patients trouvés: ${result.data.length}, cursor: ${cursor || 'first'}`,
        );
        const first = result.data[0];
        if (first) {
          this.logger.debug(`[PatientService] Premier patient:`, {
            id: first.id,
            firstName: first.firstName,
            lastName: first.lastName,
            userId: (first as any).user?.id || (first as any).userId,
          });
        }
      }

      const transformedDataRaw = plainToInstance(
        PatientResponseDto,
        result.data,
        {
          excludeExtraneousValues: true,
        },
      );
      const transformedData = Array.isArray(transformedDataRaw)
        ? transformedDataRaw
        : [transformedDataRaw];

      // ✅ Log de debug pour voir si la transformation filtre des données
      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(
          `[PatientService] Après transformation - patients: ${transformedData.length}`,
        );
        const firstTransformed = transformedData[0];
        if (firstTransformed) {
          this.logger.debug(`[PatientService] Premier patient transformé:`, {
            id: firstTransformed.id,
            firstName: firstTransformed.firstName,
            lastName: firstTransformed.lastName,
            userId: firstTransformed.userId,
          });
        }
      }

      const response = {
        message: 'Paginated list of patients',
        data: transformedData,
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
        limit: result.limit,
      };

      // ✅ Mettre en cache (TTL: 60s)
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
      return response;
    } else {
      // Fallback pagination offset pour compatibilité (si page fourni)
      const offset = (page - 1) * limitValue;
      const patients = await queryBuilder
        .orderBy('patient.createdAt', sort)
        .skip(offset)
        .take(limitValue)
        .getMany();

      const total = await queryBuilder.getCount();

      const transformedDataRaw = plainToInstance(PatientResponseDto, patients, {
        excludeExtraneousValues: true,
      });
      const transformedData = Array.isArray(transformedDataRaw)
        ? transformedDataRaw
        : [transformedDataRaw];

      // ✅ Log de debug pour voir si la transformation filtre des données
      if (process.env.NODE_ENV === 'development') {
        this.logger.debug(
          `[PatientService] findAllPaginated (page) - userId: ${userId}, patients trouvés: ${patients.length}, après transformation: ${transformedData.length}`,
        );
      }

      const response = {
        message: 'Paginated list of patients',
        total,
        page,
        limit: limitValue,
        data: transformedData,
      };

      // ✅ Mettre en cache (TTL: 60s)
      await this.cacheManager.set(cacheKey, response, 60 * 1000);
      return response;
    }
  }

  /**
   * ✅ OPTIMISÉ: QueryBuilder + Cache Redis + Isolation tenant stricte
   */
  async findOne(id: number, staff: Staff, membership?: StaffMembership) {
    const userId = staff.user.id;
    const cacheVersion = await this.getPatientDetailCacheVersion(userId);

    // ✅ Cache key
    const cacheKey = `patient:v${cacheVersion}:${id}:${userId}:${getDepartmentScopeCacheKey(membership)}`;

    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for patient: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: charger uniquement les données réellement exposées
    // par le DTO pour éviter les relations médicales inutiles dans ce endpoint.
    const patient = await this.patientRepo
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.user', 'user')
      .where('patient.id = :id', { id })
      .andWhere('patient.userId = :userId', { userId })
      .andWhere('patient.isArchived = false')
      .getOne();

    if (!patient) {
      throw new NotFoundException(
        'Patient not found or does not belong to your structure',
      );
    }

    // ✅ Vérification stricte multi-tenancy (redondante mais sécurisée)
    if (patient.user.id !== userId) {
      this.logger.warn(
        `Tentative d'accès inter-tenant: staff ${staff.id} (tenant ${userId}) tente d'accéder au patient ${id} (tenant ${patient.user.id})`,
      );
      throw new ForbiddenException(
        'Access denied: Patient belongs to another structure',
      );
    }

    const response = {
      message: 'Patient details',
      data: plainToInstance(PatientResponseDto, patient, {
        excludeExtraneousValues: true,
      }),
    };

    // ✅ Mettre en cache (TTL: 300s = 5 minutes)
    await this.cacheManager.set(cacheKey, response, 300 * 1000);

    return response;
  }

  /**
   * Create/update patient vital signs
   * Called when nurse enters vitals in waiting queue or post-triage
   * Triggers clinical context update via WebSocket
   */
  async createVitals(id: number, vitalsDto: any, staff: Staff): Promise<any> {
    // ✅ Verify patient exists
    const patient = await this.patientRepo.findOne({
      where: { id },
      relations: ['user'],
    });

    if (!patient) {
      throw new NotFoundException(`Patient #${id} not found`);
    }

    // ✅ Permission check: staff belongs to same structure
    if (patient.user.id !== staff.user.id) {
      throw new ForbiddenException(
        'Cannot create vitals for patient outside your structure',
      );
    }

    // ✅ Validate vitals data
    if (!vitalsDto || Object.keys(vitalsDto).length === 0) {
      throw new BadRequestException('At least one vital sign must be provided');
    }

    try {
      // ✅ Store vitals in patient entity (JSON field)
      // On average, vitals table would be separate, but for MVP we store as JSON
      const now = new Date();
      const recordedAt = now.toISOString();

      // Build vitals record with metadata
      const vitalsRecord = {
        ...vitalsDto,
        recordedAt,
        source: vitalsDto.source || 'WAITING_QUEUE_TRIAGE',
        recordedByStaffId: staff.id,
        recordedByName: `${staff.firstName} ${staff.lastName}`,
      };

      // ✅ Store vitals history (append to array)
      if (!patient.vitalsHistory) {
        patient.vitalsHistory = [];
      }
      (patient.vitalsHistory as any[]).push(vitalsRecord);

      // ✅ Update latest vitals (for quick access)
      patient.latestVitals = vitalsRecord;

      // ✅ Calculate IMC if weight and height present
      if (vitalsDto.anthropometrie?.poids && vitalsDto.anthropometrie?.taille) {
        const height = vitalsDto.anthropometrie.taille / 100; // cm to m
        const weight = vitalsDto.anthropometrie.poids;
        const imc = weight / (height * height);
        if (!vitalsDto.anthropometrie.imc) {
          vitalsDto.anthropometrie.imc = Math.round(imc * 100) / 100;
        }
      }

      // ✅ Save to database
      await this.patientRepo.save(patient);

      // ✅ Audit log (non-blocking)
      try {
        await this.auditService.logAsync({
          action: AuditAction.CREATE,
          resourceType: AuditResourceType.PATIENT_CLINICAL_FACT,
          resourceId: id.toString(),
          staffId: staff.id,
          userId: patient.user.id,
          endpoint: `/api/patients/${id}/vitals`,
          httpMethod: 'POST',
          newValues: {
            patientId: id,
            vitalsData: vitalsRecord,
          },
        });
      } catch (auditErr) {
        this.logger.warn(
          '[PatientService] Audit log failed for vitals (non-blocking)',
          auditErr instanceof Error ? auditErr.message : String(auditErr),
        );
      }

      // ✅ Invalidate clinical context cache
      // This will trigger WebSocket broadcast on next read
      const contextCacheKey = `clinical-context:patient:${id}:${patient.user.id}`;
      await this.cacheManager.del(contextCacheKey);

      // ✅ Broadcast clinical context update via WebSocket (guarded - optional gateway)
      if (this.websocketGateway) {
        try {
          this.websocketGateway.broadcastContextUpdate({
            patientId: id.toString(),
            tenantId: patient.user.id,
            type: 'VITALS',
            contextVersion: Date.now().toString(),
          } as any);
        } catch (wsError) {
          this.logger.warn(
            `WebSocket broadcast failed (non-critical): ${wsError instanceof Error ? wsError.message : String(wsError)}`,
          );
        }
      } else {
        this.logger.debug(
          '[PatientService] WebSocket gateway not available; skipping broadcast',
        );
      }

      // ✅ Response
      return {
        id: patient.id,
        patientId: patient.id,
        ...vitalsRecord,
        createdAt: recordedAt,
        success: true,
        message: 'Vital signs recorded successfully',
      };
    } catch (error) {
      this.logger.error(
        `Error creating vitals for patient ${id}:`,
        error instanceof Error ? error.message : String(error),
      );

      if (error instanceof HttpException) {
        throw error;
      }

      throw new InternalServerErrorException(
        'Failed to record vital signs. Please try again.',
      );
    }
  }

  async update(id: number, updatePatientDto: UpdatePatientDto, staff: Staff) {
    // ✅ ÉLEVÉ #24: Utiliser transaction pour opération multi-étapes
    return await this.patientRepo.manager.transaction(
      async (transactionalEntityManager: EntityManager) => {
        const patient = await transactionalEntityManager.findOne(Patient, {
          where: { id, user: { id: staff.user.id }, isArchived: false },
        });

        if (!patient) {
          throw new NotFoundException('Patient not found');
        }

        // Sauvegarder les anciennes valeurs pour l'audit
        const oldValues = {
          firstName: patient.firstName,
          lastName: patient.lastName,
          dateOfBirth: patient.dateOfBirth,
          gender: patient.gender,
          address: patient.address,
          phone: patient.phone,
          allergies: patient.allergies,
        };

        let dto: any = { ...updatePatientDto };
        if (staff.role === StaffRole.SECRETAIRE) {
          dto = {};
          if (updatePatientDto.address) dto.address = updatePatientDto.address;
          if (updatePatientDto.phone) dto.phone = updatePatientDto.phone;
          if (updatePatientDto.allergies)
            dto.allergies = updatePatientDto.allergies;
        }

        Object.assign(patient, dto);
        const updated = await transactionalEntityManager.save(patient);

        // ✅ Audit dans la transaction
        await this.auditService.logAsync({
          action: AuditAction.UPDATE,
          resourceType: AuditResourceType.PATIENT,
          resourceId: id,
          staffId: staff.id,
          userId: staff.user.id,
          endpoint: `/api/patients/${id}`,
          httpMethod: 'PATCH',
          oldValues,
          newValues: {
            firstName: updated.firstName,
            lastName: updated.lastName,
            dateOfBirth: updated.dateOfBirth,
            gender: updated.gender,
            address: updated.address,
            phone: updated.phone,
            allergies: updated.allergies,
          },
          metadata: {
            message: 'Patient mis à jour',
          },
        });

        // ✅ Invalider cache après modification
        const userId = staff.user.id;
        await this.bumpPatientDetailCacheVersion(userId);
        await this.invalidateDashboardCache(userId);

        return {
          message: 'Patient successfully updated',
          data: plainToInstance(PatientResponseDto, updated, {
            excludeExtraneousValues: true,
          }),
        };
      },
    );
  }

  async remove(id: number, staff: Staff) {
    // ✅ Migration-safe: privilégier la capacité métier (adapter membership)
    // et garder la compat legacy (anciens rôles admin).
    const canManageStaff =
      typeof (staff as any).canManageStaff === 'function'
        ? (staff as any).canManageStaff()
        : false;

    const hasLegacyAdminRole = [
      StaffRole.ADMIN_LOCAL,
      StaffRole.ADMIN_GLOBAL,
    ].includes(staff.role);

    if (!canManageStaff && !hasLegacyAdminRole) {
      throw new ForbiddenException(
        'Seul un administrateur peut supprimer un patient.',
      );
    }

    const userId = staff.user.id;
    const patient = await this.patientRepo.findOne({
      where: { id, user: { id: userId }, isArchived: false },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    // Audit log avant archivage
    await this.auditService.logAsync({
      action: AuditAction.DELETE,
      resourceType: AuditResourceType.PATIENT,
      resourceId: id,
      staffId: undefined,
      userId: userId,
      endpoint: `/api/patients/${id}`,
      httpMethod: 'DELETE',
      oldValues: {
        id: patient.id,
        firstName: patient.firstName,
        lastName: patient.lastName,
        isArchived: patient.isArchived,
      },
      metadata: {
        message: 'Patient archivé',
      },
    });

    patient.isArchived = true;
    await this.patientRepo.save(patient);

    // ✅ Invalider cache après archivage
    await this.bumpPatientDetailCacheVersion(userId);
    await this.invalidateDashboardCache(userId);

    return { message: 'Patient successfully archived' };
  }

  // 💡 Fonction de transfert avec clonage complet
  async transferPatientWithHistory(
    patientId: number,
    staff: Staff,
    dto: TransferPatientDto,
  ) {
    // EXECUTE WITH QUOTA — quota check + patient cloning in ONE atomic transaction.
    // The quota is checked against the TARGET tenant. All DB writes (archive source,
    // clone patient + history) use the same transaction manager, so any failure
    // rolls back both the resource creation AND the quota increment.
    if (!dto.targetUserId) {
      throw new BadRequestException(
        'targetUserId est requis pour le transfert',
      );
    }
    const targetUserId: number = dto.targetUserId;

    const result = await this.quotaService.executeWithQuota<{
      sourcePatient: Patient;
      savedPatient: Patient;
      targetUser: User;
    }>(targetUserId, QuotaModuleType.PATIENTS, async (tx) => {
      // 1. Trouver le patient source et vérifier droits (tenant strict)
      const sourcePatient = await tx.findOne(Patient, {
        where: {
          id: patientId,
          user: { id: staff.user.id },
          isArchived: false,
        },
        relations: ['user'],
      });
      if (!sourcePatient) throw new NotFoundException('Patient not found');

      // 2. Trouver la structure de destination (must be an active tenant user)
      const targetUser = await tx.findOne(User, {
        where: { id: targetUserId, isActive: true, isDeleted: false },
      });
      if (!targetUser)
        throw new NotFoundException(
          'Destination structure not found or inactive',
        );

      // 3. Archiver le patient d'origine
      sourcePatient.isArchived = true;
      await tx.save(Patient, sourcePatient);

      // 4. Cloner le patient vers le tenant cible
      const { id: _pid, user: _puser, ...patientData } = sourcePatient;
      const newPatient = tx.getRepository(Patient).create({
        ...patientData,
        user: targetUser,
        isArchived: false,
      });
      const savedPatient = await tx.save(Patient, newPatient);

      // 5. Cloner les consultations
      const consultations = await tx
        .createQueryBuilder(Consultation, 'consultation')
        .leftJoinAndSelect('consultation.patient', 'patient')
        .leftJoinAndSelect('consultation.user', 'user')
        .leftJoinAndSelect('consultation.medecin', 'medecin')
        .where('consultation.patientId = :patientId', {
          patientId: sourcePatient.id,
        })
        .getMany();

      const consultationMap = new Map<number, Consultation>();
      // ✅ PHASE 6 N+1 FIX: Construire toutes les consultations en mémoire puis sauvegarder en un seul appel batch
      const newConsultations = consultations.map((cons: Consultation) => {
        const { id: _cid, patient: _cp, user: _cu, ...rest } = cons;
        return tx.getRepository(Consultation).create({
          ...rest,
          user: targetUser,
          patient: savedPatient,
        });
      });
      const savedConsultations = newConsultations.length
        ? await tx.save(Consultation, newConsultations)
        : [];
      consultations.forEach((original: Consultation, idx: number) => {
        const saved = savedConsultations[idx];
        if (original.id && saved) {
          consultationMap.set(original.id, saved);
        }
      });

      // 6. Cloner les examens
      const examens = await tx
        .createQueryBuilder(Examen, 'examen')
        .leftJoinAndSelect('examen.consultation', 'consultation')
        .leftJoinAndSelect('consultation.patient', 'patient')
        .where('consultation.patientId = :patientId', {
          patientId: sourcePatient.id,
        })
        .getMany();
      // ✅ PHASE 6 N+1 FIX: Batch save examens
      const newExamens = examens
        .filter(
          (ex: Examen) =>
            ex.consultation && consultationMap.has(ex.consultation.id ?? 0),
        )
        .map((ex: Examen) => {
          const { id: _eid, consultation, ...rest } = ex;
          return tx.getRepository(Examen).create({
            ...rest,
            consultation: consultationMap.get(consultation!.id ?? 0),
          });
        });
      if (newExamens.length) await tx.save(Examen, newExamens);

      // 7. Cloner les ordonnances
      const ordonnances = await tx
        .createQueryBuilder(Ordonnance, 'ordonnance')
        .leftJoinAndSelect('ordonnance.consultation', 'consultation')
        .leftJoinAndSelect('consultation.patient', 'patient')
        .where('consultation.patientId = :patientId', {
          patientId: sourcePatient.id,
        })
        .getMany();
      // ✅ PHASE 6 N+1 FIX: Batch save ordonnances
      const newOrdonnances = ordonnances
        .filter(
          (ord: Ordonnance) =>
            ord.consultation && consultationMap.has(ord.consultation.id ?? 0),
        )
        .map((ord: Ordonnance) => {
          const { id: _oid, consultation, ...rest } = ord;
          return tx.getRepository(Ordonnance).create({
            ...rest,
            consultation: consultationMap.get(consultation!.id ?? 0),
          });
        });
      if (newOrdonnances.length) await tx.save(Ordonnance, newOrdonnances);

      // 8. Cloner les actes chirurgicaux
      const actes = await tx
        .createQueryBuilder(ActeChirurgical, 'acte')
        .leftJoinAndSelect('acte.patient', 'patient')
        .where('acte.patientId = :patientId', {
          patientId: sourcePatient.id,
        })
        .getMany();
      // ✅ PHASE 6 N+1 FIX: Batch save actes
      const newActes = actes.map((acte: ActeChirurgical) => {
        const { id: _acid, patient: _ap, ...rest } = acte;
        return tx
          .getRepository(ActeChirurgical)
          .create({ ...rest, patient: savedPatient });
      });
      if (newActes.length) await tx.save(ActeChirurgical, newActes);

      // 9. Cloner les dossiers médicaux
      const dossiers = await tx
        .createQueryBuilder(DossierMedical, 'dossier')
        .leftJoinAndSelect('dossier.patient', 'patient')
        .where('dossier.patientId = :patientId', {
          patientId: sourcePatient.id,
        })
        .getMany();
      // ✅ PHASE 6 N+1 FIX: Batch save dossiers
      const newDossiers = dossiers.map((dos: DossierMedical) => {
        const { id: _did, patient: _dp, ...rest } = dos;
        return tx
          .getRepository(DossierMedical)
          .create({ ...rest, patient: savedPatient });
      });
      if (newDossiers.length) await tx.save(DossierMedical, newDossiers);

      return { sourcePatient, savedPatient, targetUser };
    });
    const { sourcePatient, savedPatient, targetUser } = result;

    // Post-transaction: audit log (non-critical, outside the protected transaction)
    await this.auditService.logAsync({
      action: AuditAction.TRANSFER,
      resourceType: AuditResourceType.PATIENT,
      resourceId: savedPatient.id,
      staffId: staff.id,
      userId: staff.user.id,
      endpoint: `/api/patients/${patientId}/transfer`,
      httpMethod: 'POST',
      oldValues: { patientId: sourcePatient.id, userId: staff.user.id },
      newValues: { patientId: savedPatient.id, userId: targetUser.id },
      metadata: {
        message: 'Patient transféré avec historique complet',
        oldPatientId: sourcePatient.id,
        newPatientId: savedPatient.id,
      },
    });

    return {
      message: 'Patient et historique transférés avec succès',
      data: {
        oldPatientId: sourcePatient.id,
        newPatientId: savedPatient.id,
        fromUserId: staff.user.id,
        toUserId: targetUser.id,
      },
    };
  }
  async getPatientById(id: number): Promise<Patient> {
    const patient = await this.patientRepo.findOne({ where: { id } });
    if (!patient) throw new NotFoundException('Patient non trouvé');
    return patient;
  }

  // ✅ NOUVELLES MÉTHODES POUR LA COMPATIBILITÉ AVEC LE CONTROLLER FUSIONNÉ

  /**
   * Transfère un patient vers un autre utilisateur/structure
   */
  async transferPatient(
    patientId: number,
    transferDto: TransferPatientDto,
    userId: number,
  ) {
    // Réutiliser la logique existante de transferPatientWithHistory
    const staff = await this.getStaffByUserId(userId);
    return await this.transferPatientWithHistory(patientId, staff, transferDto);
  }

  /**
   * Exporte les patients en format CSV
   */
  async exportToCsv(query: GetPatientsDto, userId: number) {
    const patients = await this.getAllPatientsForExport(userId, query);

    // Générer le nom du fichier avec la date
    const timestamp = new Date().toISOString().split('T')[0];
    const filename = `patients_export_${timestamp}.csv`;

    // Créer le contenu CSV
    const csvHeaders = [
      'ID',
      'Nom',
      'Prénom',
      'Date de naissance',
      'Sexe',
      'Téléphone',
      'Adresse',
      'Allergies',
      'Date de création',
    ];

    const csvRows = patients.map((patient: Patient) => [
      patient.id,
      patient.lastName,
      patient.firstName,
      patient.dateOfBirth,
      patient.gender,
      patient.phone || '',
      patient.address || '',
      patient.allergies || '',
      patient.createdAt,
    ]);

    const csvContent = [csvHeaders, ...csvRows]
      .map((row) =>
        row
          .map(
            (field: string | number | Date | null | undefined) =>
              `"${field ?? ''}"`,
          )
          .join(','),
      )
      .join('\n');

    // Dans un vrai système, vous sauvegarderiez le fichier et retourneriez l'URL
    return {
      message: 'Export CSV generated successfully',
      filename,
      count: patients.length,
      content: csvContent, // En production, retourner l'URL du fichier
    };
  }

  /**
   * ✅ OPTIMISÉ: Retourne des statistiques sur les patients avec cache
   * Cache TTL: 5 minutes
   */
  async getStatistics(userId: number) {
    const cacheKey = `patient:stats:${userId}:${new Date().toISOString().split('T')[0]}`; // Par jour
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for patient statistics: ${cacheKey}`);
      return cached;
    }

    const stats = await this.calculateStatistics(userId);

    // ✅ Mettre en cache (TTL: 5 minutes)
    await this.cacheManager.set(cacheKey, stats, 5 * 60 * 1000);
    return stats;
  }

  /**
   * Calcule les statistiques (méthode privée pour cache)
   * ✅ MOYEN #25: SELECT optimisé - ne charge que les colonnes nécessaires
   */
  private async calculateStatistics(userId: number) {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfWeek = new Date(now);
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    // ✅ OPTIMISÉ: 5 requêtes SQL parallèles au lieu de 5 séquentielles
    const [total, active, byGender, thisMonth, thisWeek, byAgeGroup]: [
      number,
      number,
      Array<{ gender: string; count: string }>,
      number,
      number,
      Array<{ age_group: string; count: string }>,
    ] = await Promise.all([
      // Total
      this.patientRepo
        .createQueryBuilder('patient')
        .where('patient.userId = :userId', { userId })
        .getCount(),
      // Actifs
      this.patientRepo
        .createQueryBuilder('patient')
        .where('patient.userId = :userId AND patient.isArchived = false', {
          userId,
        })
        .getCount(),
      // Par sexe (SQL GROUP BY)
      this.patientRepo
        .createQueryBuilder('patient')
        .select('patient.gender', 'gender')
        .addSelect('COUNT(*)', 'count')
        .where('patient.userId = :userId AND patient.isArchived = false', {
          userId,
        })
        .groupBy('patient.gender')
        .getRawMany<{ gender: string; count: string }>(),
      // Ce mois
      this.patientRepo
        .createQueryBuilder('patient')
        .where(
          'patient.userId = :userId AND patient.isArchived = false AND patient.createdAt >= :startOfMonth',
          { userId, startOfMonth },
        )
        .getCount(),
      // Cette semaine
      this.patientRepo
        .createQueryBuilder('patient')
        .where(
          'patient.userId = :userId AND patient.isArchived = false AND patient.createdAt >= :startOfWeek',
          { userId, startOfWeek },
        )
        .getCount(),
      // Par tranche d'âge (SQL CASE)
      this.patientRepo
        .createQueryBuilder('patient')
        .select(
          `CASE 
              WHEN EXTRACT(YEAR FROM AGE(patient.dateOfBirth)) <= 18 THEN '0-18'
              WHEN EXTRACT(YEAR FROM AGE(patient.dateOfBirth)) <= 65 THEN '19-65'
              ELSE '65+'
            END`,
          'age_group',
        )
        .addSelect('COUNT(*)', 'count')
        .where('patient.userId = :userId AND patient.isArchived = false', {
          userId,
        })
        .groupBy('age_group')
        .getRawMany<{ age_group: string; count: string }>(),
    ]);

    const genderStats = byGender.reduce<Record<string, number>>((acc, row) => {
      acc[row.gender] = parseInt(row.count, 10);
      return acc;
    }, {});

    const ageGroupStats: Record<string, number> = {
      '0-18': 0,
      '19-65': 0,
      '65+': 0,
    };
    byAgeGroup.forEach((row) => {
      if (row.age_group in ageGroupStats)
        ageGroupStats[row.age_group] = parseInt(row.count, 10);
    });

    return {
      message: 'Patient statistics',
      data: {
        total,
        active,
        archived: total - active,
        byGender: genderStats,
        byAgeGroup: ageGroupStats,
        thisMonth,
        thisWeek,
      },
    };
  }

  /**
   * Retourne l'historique médical complet d'un patient
   * ✅ 4.1: Optimisé avec QueryBuilder pour charger toutes les relations en une requête
   */
  async getPatientHistory(
    patientId: number,
    userId: number,
    membership?: StaffMembership,
  ) {
    const patient = await this.patientRepo.findOne({
      where: {
        id: patientId,
        user: { id: userId },
        isArchived: false,
      },
    });

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    const consultationsQuery = this.consultationRepo
      .createQueryBuilder('consultation')
      .leftJoinAndSelect('consultation.examens', 'examens')
      .leftJoinAndSelect('consultation.ordonnances', 'ordonnances')
      .where('consultation.patientId = :patientId', { patientId })
      .andWhere('consultation.userId = :userId', { userId })
      .orderBy('consultation.createdAt', 'DESC');

    applyDepartmentScopeToQuery(consultationsQuery, membership, [
      'consultation.departmentId',
    ]);

    const [consultations, actesChirurgicaux, dossiers] = await Promise.all([
      consultationsQuery.getMany(),
      this.acteChirurgicalRepo.find({
        where: {
          patient: { id: patientId },
          user: { id: userId },
        },
        order: { createdAt: 'DESC' },
      }),
      this.dossierMedicalRepo.find({
        where: {
          patient: { id: patientId },
          user: { id: userId },
        },
        order: { createdAt: 'DESC' },
      }),
    ]);

    const sortedConsultations = Array.isArray(consultations)
      ? consultations
      : [];
    const sortedActes = Array.isArray(actesChirurgicaux)
      ? actesChirurgicaux
      : [];
    const sortedDossiers = Array.isArray(dossiers) ? dossiers : [];

    return {
      message: 'Patient medical history',
      data: {
        patient: {
          id: patient.id,
          firstName: patient.firstName,
          lastName: patient.lastName,
          dateOfBirth: patient.dateOfBirth,
          gender: patient.gender,
        },
        consultations: sortedConsultations,
        actesChirurgicaux: sortedActes,
        dossiers: sortedDossiers,
        summary: {
          totalConsultations: consultations.length,
          totalExamens: consultations.reduce(
            (sum: number, c: Consultation) => sum + (c.examens?.length || 0),
            0,
          ),
          totalOrdonnances: consultations.reduce(
            (sum: number, c: Consultation) =>
              sum + (c.ordonnances?.length || 0),
            0,
          ),
          totalActes: actesChirurgicaux.length,
          totalDossiers: dossiers.length,
        },
      },
    };
  }

  /**
   * Recherche avancée de patients
   */
  async advancedSearch(
    searchCriteria: any,
    userId: number,
    membership?: StaffMembership,
  ) {
    const query = this.patientRepo
      .createQueryBuilder('patient')
      // Projection : uniquement les colonnes réellement renvoyées (payload réduit).
      .select([
        'patient.id',
        'patient.firstName',
        'patient.lastName',
        'patient.dateOfBirth',
        'patient.gender',
        'patient.phone',
        'patient.address',
        'patient.allergies',
        'patient.createdAt',
      ])
      .where('patient.userId = :userId AND patient.isArchived = false', {
        userId,
      });

    let consultationFiltersJoined = false;
    const ensureConsultationFiltersJoin = () => {
      if (consultationFiltersJoined) {
        return;
      }

      query
        .innerJoin('patient.consultations', 'consultationFilters')
        .andWhere('consultationFilters.userId = :userId', { userId })
        .distinct(true);

      applyDepartmentScopeToQuery(query, membership, [
        'consultationFilters.departmentId',
      ]);

      consultationFiltersJoined = true;
    };

    // Filtre par âge
    if (searchCriteria.ageMin || searchCriteria.ageMax) {
      const now = new Date();

      if (searchCriteria.ageMax) {
        const minBirthDate = new Date(
          now.getFullYear() - searchCriteria.ageMax - 1,
          now.getMonth(),
          now.getDate(),
        );
        query.andWhere('patient.dateOfBirth >= :minBirthDate', {
          minBirthDate,
        });
      }

      if (searchCriteria.ageMin) {
        const maxBirthDate = new Date(
          now.getFullYear() - searchCriteria.ageMin,
          now.getMonth(),
          now.getDate(),
        );
        query.andWhere('patient.dateOfBirth <= :maxBirthDate', {
          maxBirthDate,
        });
      }
    }

    // Filtre par sexe
    if (searchCriteria.gender) {
      query.andWhere('patient.gender = :gender', {
        gender: searchCriteria.gender,
      });
    }

    // Filtre par allergies
    if (searchCriteria.hasAllergies !== undefined) {
      if (searchCriteria.hasAllergies) {
        query.andWhere(
          "patient.allergies IS NOT NULL AND patient.allergies != ''",
        );
      } else {
        query.andWhere("(patient.allergies IS NULL OR patient.allergies = '')");
      }
    }

    // Filtre par dernière consultation
    if (searchCriteria.lastConsultationDays) {
      const cutoffDate = new Date();
      cutoffDate.setDate(
        cutoffDate.getDate() - searchCriteria.lastConsultationDays,
      );

      ensureConsultationFiltersJoin();
      query.andWhere('consultationFilters.createdAt >= :cutoffDate', {
        cutoffDate,
      });
    }

    // Filtre par diagnostic (recherche dans les consultations)
    if (searchCriteria.diagnosis) {
      ensureConsultationFiltersJoin();
      query.andWhere(
        'consultationFilters.hypotheseDiagnostique ILIKE :diagnosis',
        {
          diagnosis: `%${searchCriteria.diagnosis}%`,
        },
      );
    }

    // ✅ Respecter page/limit (le controller les whitelist déjà) au lieu de
    // charger l'intégralité des résultats. Plafond dur à 200 pour borner le payload.
    const page =
      Number(searchCriteria.page) > 0 ? Number(searchCriteria.page) : 1;
    const limitRaw = Number(searchCriteria.limit);
    const limit = limitRaw > 0 ? Math.min(limitRaw, 200) : 50;

    const [patients, total] = await query
      .orderBy('patient.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    return {
      message: 'Advanced search results',
      criteria: searchCriteria,
      count: total,
      total,
      page,
      limit,
      data: patients.map((patient: Patient) => ({
        id: patient.id,
        firstName: patient.firstName,
        lastName: patient.lastName,
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        phone: patient.phone,
        address: patient.address,
        allergies: patient.allergies,
        createdAt: patient.createdAt,
      })),
    };
  }

  // ✅ MÉTHODES UTILITAIRES PRIVÉES

  /**
   * Récupère tous les patients pour l'export
   */
  private async getAllPatientsForExport(userId: number, query: GetPatientsDto) {
    const queryBuilder = this.patientRepo
      .createQueryBuilder('patient')
      .where('patient.userId = :userId AND patient.isArchived = false', {
        userId,
      });

    if (query.search) {
      queryBuilder.andWhere(
        '(patient.lastName ILIKE :search OR patient.firstName ILIKE :search OR patient.gender::text ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    return await queryBuilder.getMany();
  }

  /**
   * Récupère un staff par son userId
   */
  private async getStaffByUserId(userId: number): Promise<Staff> {
    const staff = await this.staffRepo.findOne({
      where: { user: { id: userId } },
      relations: ['user'],
    });

    if (!staff) {
      throw new NotFoundException(`Staff not found for user ${userId}`);
    }

    return staff;
  }

  /**
   * ✅ Délègue l'invalidation du cache au service centralisé
   */
  private async invalidateDashboardCache(userId: number): Promise<void> {
    await this.dashboardCacheService.invalidateDashboardCache(userId);
  }

  private async getPatientDetailCacheVersion(userId: number): Promise<number> {
    const versionKey = `patients:detail-cache-version:${userId}`;
    const version = await this.cacheManager.get<number>(versionKey);

    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpPatientDetailCacheVersion(userId: number): Promise<void> {
    const versionKey = `patients:detail-cache-version:${userId}`;
    const currentVersion = await this.getPatientDetailCacheVersion(userId);
    await this.cacheManager.set(
      versionKey,
      currentVersion + 1,
      24 * 60 * 60 * 1000,
    );
  }
}
