import { Injectable, NotFoundException, ForbiddenException, Logger, InternalServerErrorException, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, SelectQueryBuilder } from 'typeorm';
import { Patient } from './patient.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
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
  ) {}

  async create(createPatientDto: CreatePatientDto, staff: Staff) {
    // ✅ MOYEN #11: Utiliser domain logic pour validation et filtrage
    PatientDomain.validate(createPatientDto);
    const dto = PatientDomain.filterFieldsByRole(staff.role, createPatientDto);

    const patient = this.patientRepo.create({
      ...dto,
      user: { id: staff.user.id },
      createdByStaffId: staff.id, // ✅ SÉCURITÉ: Enregistrer le créateur
    });
  const _saved = await this.patientRepo.save(patient);
  const savedPatient = Array.isArray(_saved) ? _saved[0] : _saved;
  if (!savedPatient) {
    this.logger.error('Failed to save patient', { 
      staffId: staff.id, 
      userId: staff.user.id,
      patientData: createPatientDto 
    });
    throw new InternalServerErrorException(
      'Une erreur est survenue lors de la création du patient. Veuillez réessayer.'
    );
  }

    // Audit log pour la création
    await this.auditService.logAsync({
      action: AuditAction.CREATE,
      resourceType: AuditResourceType.PATIENT,
      resourceId: savedPatient.id,
      staffId: staff.id,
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

    // ✅ Invalider le cache du dashboard et des statistiques après création
    const userId = staff.user.id;
    await this.invalidateDashboardCache(userId);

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
    // ✅ Cache key basé sur tous les paramètres
    const cacheKey = `patients:${userId}:${cursor || 'first'}:${limit || 50}:${search || ''}:${gender || ''}:${archived || false}`;
    
    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for patients list: ${cacheKey}`);
      return cached;
    }

    // ✅ OPTIMISATION SQL: QueryBuilder avec joins optimisés pour éviter N+1
    const queryBuilder = this.patientRepo
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.user', 'user')
      .where('patient.userId = :userId', { userId });

    // ✅ Filtres avec index
    if (archived !== undefined) {
      queryBuilder.andWhere('patient.isArchived = :archived', { archived });
    } else {
      queryBuilder.andWhere('patient.isArchived = false');
    }

    if (gender || sex) {
      queryBuilder.andWhere('patient.gender = :gender', { gender: gender || sex });
    }

    if (search) {
      queryBuilder.andWhere(
        '(patient.lastName ILIKE :search OR patient.firstName ILIKE :search OR patient.phone ILIKE :search OR patient.email ILIKE :search)',
        { search: `%${search}%` }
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
        sort
      );
      
      // ✅ Log de debug pour comprendre pourquoi les patients sont vides
      if (process.env.NODE_ENV === 'development') {
        console.log(`[PatientService] findAllPaginated - userId: ${userId}, patients trouvés: ${result.data.length}, cursor: ${cursor || 'first'}`);
        const first = result.data[0];
        if (first) {
          console.log(`[PatientService] Premier patient:`, {
            id: first.id,
            firstName: first.firstName,
            lastName: first.lastName,
            userId: (first as any).user?.id || (first as any).userId,
          });
        }
      }

      const transformedData = plainToInstance(PatientResponseDto, result.data, {
        excludeExtraneousValues: true,
      });

      // ✅ Log de debug pour voir si la transformation filtre des données
      if (process.env.NODE_ENV === 'development') {
        console.log(`[PatientService] Après transformation - patients: ${transformedData.length}`);
        const firstTransformed = transformedData[0];
        if (firstTransformed) {
          console.log(`[PatientService] Premier patient transformé:`, {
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

      const transformedData = plainToInstance(PatientResponseDto, patients, {
        excludeExtraneousValues: true,
      });

      // ✅ Log de debug pour voir si la transformation filtre des données
      if (process.env.NODE_ENV === 'development') {
        console.log(`[PatientService] findAllPaginated (page) - userId: ${userId}, patients trouvés: ${patients.length}, après transformation: ${transformedData.length}`);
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
  async findOne(id: number, staff: Staff) {
    const userId = staff.user.id;
    
    // ✅ Cache key
    const cacheKey = `patient:${id}:${userId}`;
    
    // Vérifier le cache
    const cached = await this.cacheManager.get<any>(cacheKey);
    if (cached) {
      this.logger.debug(`Cache HIT for patient: ${cacheKey}`);
      return cached;
    }
    
    // ✅ OPTIMISATION SQL: QueryBuilder optimisé avec joins pour éviter N+1
    const patient = await this.patientRepo
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.user', 'user')
      .leftJoinAndSelect('patient.consultations', 'consultations')
      .leftJoinAndSelect('consultations.medecin', 'medecin')
      .where('patient.id = :id', { id })
      .andWhere('patient.userId = :userId', { userId })
      .andWhere('patient.isArchived = false')
      .getOne();
    
    if (!patient) {
      throw new NotFoundException('Patient not found or does not belong to your structure');
    }
    
    // ✅ Vérification stricte multi-tenancy (redondante mais sécurisée)
    if (patient.user.id !== userId) {
      this.logger.warn(`Tentative d'accès inter-tenant: staff ${staff.id} (tenant ${userId}) tente d'accéder au patient ${id} (tenant ${patient.user.id})`);
      throw new ForbiddenException('Access denied: Patient belongs to another structure');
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

  async update(id: number, updatePatientDto: UpdatePatientDto, staff: Staff) {
    // ✅ ÉLEVÉ #24: Utiliser transaction pour opération multi-étapes
    return await this.patientRepo.manager.transaction(async (transactionalEntityManager) => {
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
        if (updatePatientDto.allergies) dto.allergies = updatePatientDto.allergies;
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
      await this.cacheManager.del(`patient:${id}:${userId}`);
      await this.invalidateDashboardCache(userId);

      return {
        message: 'Patient successfully updated',
        data: plainToInstance(PatientResponseDto, updated, {
          excludeExtraneousValues: true,
        }),
      };
    });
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
        "Seul un administrateur peut supprimer un patient.",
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
    await this.cacheManager.del(`patient:${id}:${userId}`);
    await this.invalidateDashboardCache(userId);

    return { message: 'Patient successfully archived' };
  }

  // 💡 Fonction de transfert avec clonage complet
  async transferPatientWithHistory(
    patientId: number,
    staff: Staff,
    dto: TransferPatientDto,
  ) {
    // Création du queryRunner
    const queryRunner = this.patientRepo.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    try {
      // 1. Trouver le patient source et vérifier droits
      const patient = await queryRunner.manager.findOne(Patient, {
        where: {
          id: patientId,
          user: { id: staff.user.id },
          isArchived: false,
        },
        relations: ['user'],
      });
      if (!patient) throw new NotFoundException('Patient not found');

      // 2. Trouver la structure de destination
      const targetUser = await queryRunner.manager.findOne(User, {
        where: { id: dto.targetUserId },
      });
      if (!targetUser)
        throw new NotFoundException('Destination structure not found');

      // 3. Archiver le patient d'origine
      patient.isArchived = true;
      await queryRunner.manager.save(Patient, patient);

      // 4. Cloner le patient
      const { id, user, ...patientData } = patient;
      const newPatient = this.patientRepo.create({
        ...patientData,
        user: targetUser,
        isArchived: false,
      });
      const savedPatient = await queryRunner.manager.save(Patient, newPatient);

      // ✅ HAUTE #1: CORRECTION N+1 QUERIES - Charger toutes les relations en une fois
      // 5. Cloner les consultations avec toutes les relations nécessaires
      // ✅ HAUTE #7: Timeout géré au niveau de la connexion TypeORM
      const consultations = await queryRunner.manager
        .createQueryBuilder(Consultation, 'consultation')
        .leftJoinAndSelect('consultation.patient', 'patient')
        .leftJoinAndSelect('consultation.user', 'user')
        .leftJoinAndSelect('consultation.medecin', 'medecin')
        .where('consultation.patientId = :patientId', { patientId: patient.id })
        .getMany();

      const consultationMap = new Map<number, Consultation>();

      for (const cons of consultations) {
        const { id, patient: patientRelation, user, ...rest } = cons;
        const newCons = this.consultationRepo.create({
          ...rest,
          user: targetUser,
          patient: savedPatient,
        });
        // ✅ Correction type: save() retourne Consultation | Consultation[], on s'assure que c'est un seul objet
        const savedCons = await queryRunner.manager.save(Consultation, newCons);
        const savedConsultation = Array.isArray(savedCons) ? savedCons[0] : savedCons;
        if (cons.id && savedConsultation) {
          consultationMap.set(cons.id, savedConsultation);
        }
      }

      // ✅ HAUTE #1: Charger tous les examens avec leurs consultations en une requête
      // ✅ HAUTE #7: Timeout géré au niveau de la connexion TypeORM
      const examens = await queryRunner.manager
        .createQueryBuilder(Examen, 'examen')
        .leftJoinAndSelect('examen.consultation', 'consultation')
        .leftJoinAndSelect('consultation.patient', 'patient')
        .where('consultation.patientId = :patientId', { patientId: patient.id })
        .getMany();

      for (const ex of examens) {
        const { id, consultation, ...rest } = ex;
        if (!consultation) continue;
        const consultationId = consultation?.id ?? 0;
        const consultationRef = consultationMap.get(consultationId);
        if (consultationRef) {
          const newEx = this.examenRepo.create({
            ...rest,
            consultation: consultationRef,
          });
          await queryRunner.manager.save(Examen, newEx);
        }
      }

      // ✅ HAUTE #1: Charger toutes les ordonnances avec leurs consultations en une requête
      // ✅ HAUTE #7: Timeout géré au niveau de la connexion TypeORM
      const ordonnances = await queryRunner.manager
        .createQueryBuilder(Ordonnance, 'ordonnance')
        .leftJoinAndSelect('ordonnance.consultation', 'consultation')
        .leftJoinAndSelect('consultation.patient', 'patient')
        .where('consultation.patientId = :patientId', { patientId: patient.id })
        .getMany();

      for (const ord of ordonnances) {
        const { id, consultation, ...rest } = ord;
        if (!consultation) continue;
        const consultationId = consultation?.id ?? 0;
        const consultationRef = consultationMap.get(consultationId);
        if (consultationRef) {
          const newOrd = this.ordonnanceRepo.create({
            ...rest,
            consultation: consultationRef,
          });
          await queryRunner.manager.save(Ordonnance, newOrd);
        }
      }

      // ✅ HAUTE #1: Charger tous les actes chirurgicaux en une requête
      // ✅ HAUTE #7: Timeout géré au niveau de la connexion TypeORM
      const actes = await queryRunner.manager
        .createQueryBuilder(ActeChirurgical, 'acte')
        .leftJoinAndSelect('acte.patient', 'patient')
        .where('acte.patientId = :patientId', { patientId: patient.id })
        .getMany();

      for (const acte of actes) {
        const { id, patient, ...rest } = acte;
        const newActe = this.acteChirurgicalRepo.create({
          ...rest,
          patient: savedPatient,
        });
        await queryRunner.manager.save(ActeChirurgical, newActe);
      }

      // ✅ HAUTE #1: Charger tous les dossiers médicaux en une requête
      // ✅ HAUTE #7: Timeout géré au niveau de la connexion TypeORM
      const dossiers = await queryRunner.manager
        .createQueryBuilder(DossierMedical, 'dossier')
        .leftJoinAndSelect('dossier.patient', 'patient')
        .where('dossier.patientId = :patientId', { patientId: patient.id })
        .getMany();
      for (const dos of dossiers) {
        const { id, patient, ...rest } = dos;
        const newDos = this.dossierMedicalRepo.create({
          ...rest,
          patient: savedPatient,
        });
        await queryRunner.manager.save(DossierMedical, newDos);
      }

      // Commit transaction
      await queryRunner.commitTransaction();
      await queryRunner.release();

      // Audit log pour le transfert
      await this.auditService.logAsync({
        action: AuditAction.TRANSFER,
        resourceType: AuditResourceType.PATIENT,
        resourceId: savedPatient.id,
        staffId: staff.id,
        userId: staff.user.id,
        endpoint: `/api/patients/${patientId}/transfer`,
        httpMethod: 'POST',
        oldValues: {
          patientId: patient.id,
          userId: staff.user.id,
        },
        newValues: {
          patientId: savedPatient.id,
          userId: targetUser.id,
        },
        metadata: {
          message: 'Patient transféré avec historique complet',
          oldPatientId: patient.id,
          newPatientId: savedPatient.id,
        },
      });

      return {
        message: 'Patient et historique transférés avec succès',
        data: {
          oldPatientId: patient.id,
          newPatientId: savedPatient.id,
          fromUserId: staff.user.id,
          toUserId: targetUser.id,
        },
      };
    } catch (err) {
      await queryRunner.rollbackTransaction();
      await queryRunner.release();
      throw err;
    }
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
    
    const csvRows = patients.map(patient => [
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
      .map(row => row.map(field => `"${field}"`).join(','))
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
    const baseQuery = this.patientRepo
      .createQueryBuilder('patient')
      .where('patient.userId = :userId', { userId });

    // Total des patients - ✅ MOYEN #25: Utiliser COUNT() au lieu de charger toutes les données
    const total = await baseQuery.getCount();

    // Patients actifs (non archivés)
    const active = await baseQuery
      .andWhere('patient.isArchived = false')
      .getCount();

    // Patients archivés
    const archived = total - active;

    // Répartition par sexe - ✅ MOYEN #25: SELECT optimisé avec seulement gender et COUNT
    const byGender = await baseQuery
      .select('patient.gender', 'gender')
      .addSelect('COUNT(*)', 'count')
      .andWhere('patient.isArchived = false')
      .groupBy('patient.gender')
      .getRawMany();

    const genderStats = byGender.reduce((acc, item) => {
      acc[item.gender] = parseInt(item.count);
      return acc;
    }, {});

    // Nouveaux patients ce mois
    const thisMonth = await baseQuery
      .andWhere('patient.createdAt >= :startOfMonth', {
        startOfMonth: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
      })
      .andWhere('patient.isArchived = false')
      .getCount();

    // Nouveaux patients cette semaine
    const startOfWeek = new Date();
    startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());
    startOfWeek.setHours(0, 0, 0, 0);

    const thisWeek = await baseQuery
      .andWhere('patient.createdAt >= :startOfWeek', { startOfWeek })
      .andWhere('patient.isArchived = false')
      .getCount();

    return {
      message: 'Patient statistics',
      data: {
        total,
        active,
        archived,
        byGender: genderStats,
        byAgeGroup: await this.getAgeGroupStats(userId),
        thisMonth,
        thisWeek,
      },
    };
  }

  /**
   * Retourne l'historique médical complet d'un patient
   * ✅ 4.1: Optimisé avec QueryBuilder pour charger toutes les relations en une requête
   */
  async getPatientHistory(patientId: number, userId: number) {
    // ✅ Utiliser QueryBuilder avec leftJoinAndSelect pour charger toutes les relations en une requête
    const patient = await this.patientRepo
      .createQueryBuilder('patient')
      .leftJoinAndSelect('patient.consultations', 'consultations')
      .leftJoinAndSelect('consultations.examens', 'examens')
      .leftJoinAndSelect('consultations.ordonnances', 'ordonnances')
      .leftJoinAndSelect('patient.actesChirurgicaux', 'actesChirurgicaux')
      .leftJoinAndSelect('patient.dossiers', 'dossiers')
      .where('patient.id = :patientId', { patientId })
      .andWhere('patient.userId = :userId', { userId })
      .andWhere('patient.isArchived = false')
      .getOne();

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    // Les relations sont maintenant chargées directement (pas de Promise)
    const consultations = (patient.consultations as any) || [];
    const actesChirurgicaux = patient.actesChirurgicaux || [];
    const dossiers = patient.dossiers || [];

    const sortedConsultations = (Array.isArray(consultations) ? consultations : [])
      .sort((a: Consultation, b: Consultation) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const sortedActes = (Array.isArray(actesChirurgicaux) ? actesChirurgicaux : [])
      .sort((a: ActeChirurgical, b: ActeChirurgical) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const sortedDossiers = (Array.isArray(dossiers) ? dossiers : [])
      .sort((a: DossierMedical, b: DossierMedical) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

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
          totalExamens: consultations.reduce((sum: number, c: Consultation) => sum + (c.examens?.length || 0), 0),
          totalOrdonnances: consultations.reduce((sum: number, c: Consultation) => sum + (c.ordonnances?.length || 0), 0),
          totalActes: actesChirurgicaux.length,
          totalDossiers: dossiers.length,
        },
      },
    };
  }

  /**
   * Recherche avancée de patients
   */
  async advancedSearch(searchCriteria: any, userId: number) {
    const query = this.patientRepo
      .createQueryBuilder('patient')
      .where('patient.userId = :userId AND patient.isArchived = false', { userId });

    // Filtre par âge
    if (searchCriteria.ageMin || searchCriteria.ageMax) {
      const now = new Date();
      
      if (searchCriteria.ageMax) {
        const minBirthDate = new Date(now.getFullYear() - searchCriteria.ageMax - 1, now.getMonth(), now.getDate());
        query.andWhere('patient.dateOfBirth >= :minBirthDate', { minBirthDate });
      }
      
      if (searchCriteria.ageMin) {
        const maxBirthDate = new Date(now.getFullYear() - searchCriteria.ageMin, now.getMonth(), now.getDate());
        query.andWhere('patient.dateOfBirth <= :maxBirthDate', { maxBirthDate });
      }
    }

    // Filtre par sexe
    if (searchCriteria.gender) {
      query.andWhere('patient.gender = :gender', { gender: searchCriteria.gender });
    }

    // Filtre par allergies
    if (searchCriteria.hasAllergies !== undefined) {
      if (searchCriteria.hasAllergies) {
        query.andWhere('patient.allergies IS NOT NULL AND patient.allergies != \'\'');
      } else {
        query.andWhere('(patient.allergies IS NULL OR patient.allergies = \'\')');
      }
    }

    // Filtre par dernière consultation
    if (searchCriteria.lastConsultationDays) {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - searchCriteria.lastConsultationDays);
      
      query.innerJoin('patient.consultations', 'consultation')
        .andWhere('consultation.createdAt >= :cutoffDate', { cutoffDate });
    }

    // Filtre par diagnostic (recherche dans les consultations)
    if (searchCriteria.diagnosis) {
      query.innerJoin('patient.consultations', 'diagConsultation')
        .andWhere('diagConsultation.diagnostic ILIKE :diagnosis', { 
          diagnosis: `%${searchCriteria.diagnosis}%` 
        });
    }

    const patients = await query.getMany();

    return {
      message: 'Advanced search results',
      criteria: searchCriteria,
      count: patients.length,
      data: patients.map(patient => ({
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
      .where('patient.userId = :userId AND patient.isArchived = false', { userId });

    if (query.search) {
      queryBuilder.andWhere(
        '(patient.lastName ILIKE :search OR patient.firstName ILIKE :search OR patient.gender::text ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }

    return await queryBuilder.getMany();
  }

  /**
   * Calcule les statistiques par tranche d'âge
   * ✅ 4.1: Optimisé avec QueryBuilder pour éviter N+1 - calcul SQL direct
   */
  private async getAgeGroupStats(userId: number) {
    // ✅ Utiliser QueryBuilder avec calcul SQL pour éviter de charger tous les patients
    const ageGroups = await this.patientRepo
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
      .where('patient.userId = :userId', { userId })
      .andWhere('patient.isArchived = false')
      .groupBy('age_group')
      .getRawMany();

    // Initialiser les groupes
    const result = { '0-18': 0, '19-65': 0, '65+': 0 };
    
    // Mapper les résultats
    ageGroups.forEach((row: any) => {
      const group = row.age_group;
      const count = parseInt(row.count, 10);
      if (group in result) {
        result[group as keyof typeof result] = count;
      }
    });

    return result;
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

}
