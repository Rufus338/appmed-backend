import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Patient } from './patient.entity';
import { CreatePatientDto } from './dto/create-patient.dto';
import { UpdatePatientDto } from './dto/update-patient.dto';
import { GetPatientsDto } from './dto/get-patients.dto';
import { PaginationService } from '../common/services/pagination.service';
import { CacheService } from '../common/services/cache.service';
import { QueueService } from '../queue/queue.service';
import { PatientPolicy } from '../security/policies/patient.policy';
import { PolicyContext } from '../security/policies/base.policy';
import { User } from '../user/user.entity';
import { Staff } from '../staff/staff.entity';

@Injectable()
export class PatientServiceOptimized extends PaginationService<Patient> {
  constructor(
    @InjectRepository(Patient)
    protected readonly repository: Repository<Patient>,
    private readonly dataSource: DataSource,
    private readonly cacheService: CacheService,
    private readonly queueService: QueueService,
    private readonly patientPolicy: PatientPolicy,
    logger: Logger,
  ) {
    super(repository, logger, 'Patient', {
      defaultLimit: 20,
      maxLimit: 100,
      defaultSortField: 'createdAt',
    });
  }

  /**
   * Récupère la liste des patients avec pagination et cache
   */
  @CacheService.Cacheable({ ttl: 300, keyPrefix: 'patients:list' })
  async findAll(dto: GetPatientsDto, actor: User | Staff) {
    // Vérifier les permissions
    if (!(await this.canPerformAction(actor, 'read'))) {
      throw new BadRequestException('Insufficient permissions');
    }

    // Créer le query builder optimisé
    const qb = this.createOptimizedQueryBuilder('patient', [
      'id',
      'firstName',
      'lastName',
      'dateOfBirth',
      'gender',
      'phone',
      'isArchived',
      'createdAt',
    ]);

    // Appliquer les filtres
    this.applyFilters(qb, dto, actor);

    // Inclure les relations si demandées
    if (dto.includeConsultations) {
      qb.leftJoinAndSelect(
        'patient.consultations',
        'consultation',
        'consultation.isDeleted = false',
      ).addSelect([
        'consultation.id',
        'consultation.departement',
        'consultation.isValidated',
        'consultation.createdAt',
      ]);
    }

    // Pagination avec conversion du type de tri
    const paginationDto = {
      ...dto,
      sort: dto.sort as any, // Conversion temporaire pour la compatibilité
    };
    return this.paginate(qb, paginationDto, {
      searchFields: ['firstName', 'lastName', 'phone'],
    });
  }

  /**
   * Récupère un patient par ID avec cache
   */
  async findOne(id: number, actor: User | Staff): Promise<Patient> {
    const cacheKey = this.cacheService.generateKey('patient:detail', { id });

    return this.cacheService.getOrSet(
      cacheKey,
      async () => {
        const patient = await this.repository.findOne({
          where: { id },
          relations: ['consultations', 'dossiersMedicaux', 'ordonnances'],
        });

        if (!patient) {
          throw new NotFoundException(`Patient #${id} not found`);
        }

        // Vérifier les permissions
        if (!(await this.canPerformAction(actor, 'read', patient))) {
          throw new BadRequestException('Insufficient permissions');
        }

        return patient;
      },
      { ttl: 600 }, // 10 minutes
    );
  }

  /**
   * Crée un nouveau patient avec validation
   */
  @CacheService.CacheEvict(['patients:list:*'])
  async create(dto: CreatePatientDto, actor: User | Staff): Promise<Patient> {
    // Vérifier les permissions
    if (!(await this.canPerformAction(actor, 'create'))) {
      throw new BadRequestException(
        'Insufficient permissions to create patient',
      );
    }

    // Transaction pour garantir l'intégrité
    return this.dataSource.transaction(async (manager) => {
      // Vérifier l'unicité
      const existing = await manager.findOne(Patient, {
        where: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          dateOfBirth: new Date(dto.dateOfBirth),
          user: { id: this.extractUserId(actor) },
        },
      });

      if (existing) {
        throw new BadRequestException(
          'Un patient avec ces informations existe déjà',
        );
      }

      // Créer le patient
      const patient = manager.create(Patient, {
        ...dto,
        dateOfBirth: new Date(dto.dateOfBirth),
        user: { id: this.extractUserId(actor) } as any,
      });

      const savedPatient = await manager.save(patient);

      // Envoyer une notification asynchrone
      await this.queueService.addNotificationJob({
        type: 'email',
        to: actor.email,
        subject: 'Nouveau patient créé',
        content: `Le patient ${savedPatient.firstName} ${savedPatient.lastName} a été créé avec succès.`,
      });

      this.logger.log(`Patient created: ${savedPatient.id} by ${actor.id}`);

      return savedPatient;
    });
  }

  /**
   * Met à jour un patient avec validation des champs
   */
  @CacheService.CacheEvict(['patients:list:*', 'patient:detail:*'])
  async update(
    id: number,
    dto: UpdatePatientDto,
    actor: User | Staff,
  ): Promise<Patient> {
    const patient = await this.findOne(id, actor);

    // Vérifier les permissions avec contexte
    if (
      !(await this.canPerformAction(actor, 'update', patient, {
        updateData: dto,
      }))
    ) {
      throw new BadRequestException(
        'Insufficient permissions to update these fields',
      );
    }

    // Mise à jour simple (la version n'existe pas dans l'entité Patient)
    const updateResult = await this.repository
      .createQueryBuilder()
      .update(Patient)
      .set(dto)
      .where('id = :id', { id })
      .returning('*')
      .execute();

    if (updateResult.affected === 0) {
      throw new BadRequestException('Patient was modified by another user');
    }

    this.logger.log(`Patient updated: ${id} by ${actor.id}`);

    return updateResult.raw[0];
  }

  /**
   * Transfert d'un patient avec historique complet
   */
  async transferPatient(
    patientId: number,
    toUserId: number,
    actor: Staff,
    message?: string,
  ): Promise<void> {
    const patient = await this.findOne(patientId, actor);

    // Vérifier les permissions
    if (!(await this.canPerformAction(actor, 'transfer', patient))) {
      throw new BadRequestException(
        'Insufficient permissions to transfer patient',
      );
    }

    // Ajouter le job de transfert dans la queue
    await this.queueService.addTransferJob({
      patientId,
      fromUserId: this.extractUserId(actor),
      toUserId,
      staffId: actor.id,
      message,
    });

    this.logger.log(
      `Patient transfer initiated: ${patientId} to user ${toUserId}`,
    );
  }

  /**
   * Export des patients de manière asynchrone
   */
  async exportPatients(
    type: 'pdf' | 'csv',
    filters: GetPatientsDto,
    actor: User | Staff,
  ): Promise<{ jobId: string }> {
    // Vérifier les permissions
    if (!(await this.canPerformAction(actor, 'export'))) {
      throw new BadRequestException(
        'Insufficient permissions to export patients',
      );
    }

    const job = await this.queueService.addExportJob({
      type,
      entity: 'patient',
      userId: this.extractUserId(actor),
      filters,
      email: actor.email,
    });

    return { jobId: job.id.toString() };
  }

  /**
   * Recherche avancée avec scoring de pertinence
   */
  async searchPatients(query: string, actor: User | Staff): Promise<Patient[]> {
    const cacheKey = this.cacheService.generateKey('patients:search', {
      query,
    });

    return this.cacheService.getOrSet(
      cacheKey,
      async () => {
        const qb = this.repository.createQueryBuilder('patient');

        // Recherche full-text avec scoring
        qb.addSelect(
          `
          CASE 
            WHEN LOWER(patient.firstName) = LOWER(:exactQuery) THEN 100
            WHEN LOWER(patient.lastName) = LOWER(:exactQuery) THEN 100
            WHEN LOWER(patient.firstName) LIKE LOWER(:startQuery) THEN 80
            WHEN LOWER(patient.lastName) LIKE LOWER(:startQuery) THEN 80
            WHEN LOWER(CONCAT(patient.firstName, ' ', patient.lastName)) LIKE LOWER(:fullQuery) THEN 60
            WHEN LOWER(patient.phone) LIKE :phoneQuery THEN 40
            ELSE 20
          END
          `,
          'relevance',
        )
          .leftJoin('patient.user', 'user')
          .where('user.id = :userId', { userId: this.extractUserId(actor) })
          .andWhere('patient.isArchived = false')
          .andWhere(
            `(
              LOWER(patient.firstName) LIKE LOWER(:query) OR
              LOWER(patient.lastName) LIKE LOWER(:query) OR
              LOWER(CONCAT(patient.firstName, ' ', patient.lastName)) LIKE LOWER(:query) OR
              patient.phone LIKE :phoneQuery
            )`,
          )
          .setParameters({
            exactQuery: query,
            startQuery: `${query}%`,
            fullQuery: `%${query}%`,
            query: `%${query}%`,
            phoneQuery: query.replace(/\D/g, '') + '%',
          })
          .orderBy('relevance', 'DESC')
          .addOrderBy('patient.lastName', 'ASC')
          .limit(20);

        return qb.getMany();
      },
      { ttl: 180 }, // 3 minutes
    );
  }

  /**
   * Statistiques des patients avec agrégation
   */
  async getPatientStats(actor: User | Staff): Promise<any> {
    const cacheKey = this.cacheService.generateKey('patients:stats', {
      userId: this.extractUserId(actor),
    });

    return this.cacheService.getOrSet(
      cacheKey,
      async () => {
        const stats = await this.repository
          .createQueryBuilder('patient')
          .select([
            'COUNT(*) as total',
            'COUNT(CASE WHEN patient.isArchived = true THEN 1 END) as archived',
            'COUNT(CASE WHEN patient.gender = :male THEN 1 END) as males',
            'COUNT(CASE WHEN patient.gender = :female THEN 1 END) as females',
            'AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, patient.dateOfBirth))) as avgAge',
          ])
          .leftJoin('patient.user', 'user')
          .where('user.id = :userId', { userId: this.extractUserId(actor) })
          .setParameters({ male: 'M', female: 'F' })
          .getRawOne();

        // Statistiques par tranche d'âge
        const ageGroups = await this.repository
          .createQueryBuilder('patient')
          .select([
            `CASE
              WHEN EXTRACT(YEAR FROM AGE(CURRENT_DATE, patient.dateOfBirth)) < 18 THEN '0-17'
              WHEN EXTRACT(YEAR FROM AGE(CURRENT_DATE, patient.dateOfBirth)) < 30 THEN '18-29'
              WHEN EXTRACT(YEAR FROM AGE(CURRENT_DATE, patient.dateOfBirth)) < 50 THEN '30-49'
              WHEN EXTRACT(YEAR FROM AGE(CURRENT_DATE, patient.dateOfBirth)) < 65 THEN '50-64'
              ELSE '65+'
            END as ageGroup`,
            'COUNT(*) as count',
          ])
          .leftJoin('patient.user', 'user')
          .where('user.id = :userId', { userId: this.extractUserId(actor) })
          .andWhere('patient.isArchived = false')
          .groupBy('ageGroup')
          .getRawMany();

        return {
          ...stats,
          ageGroups,
          lastUpdated: new Date(),
        };
      },
      { ttl: 3600 }, // 1 heure
    );
  }

  /**
   * Méthodes utilitaires privées
   */
  private applyFilters(
    qb: any,
    dto: GetPatientsDto,
    actor: User | Staff,
  ): void {
    qb.leftJoin('patient.user', 'user').where('user.id = :userId', {
      userId: this.extractUserId(actor),
    });

    if (!dto.includeArchived) {
      qb.andWhere('patient.isArchived = false');
    }

    if (dto.gender) {
      qb.andWhere('patient.gender = :gender', { gender: dto.gender });
    }

    if (dto.ageMin || dto.ageMax) {
      const currentDate = new Date();
      if (dto.ageMin) {
        const maxBirthDate = new Date(
          currentDate.getFullYear() - dto.ageMin,
          currentDate.getMonth(),
          currentDate.getDate(),
        );
        qb.andWhere('patient.dateOfBirth <= :maxBirthDate', { maxBirthDate });
      }
      if (dto.ageMax) {
        const minBirthDate = new Date(
          currentDate.getFullYear() - dto.ageMax - 1,
          currentDate.getMonth(),
          currentDate.getDate(),
        );
        qb.andWhere('patient.dateOfBirth >= :minBirthDate', { minBirthDate });
      }
    }
  }

  private async canPerformAction(
    actor: User | Staff,
    action: string,
    resource?: Patient,
    params?: any,
  ): Promise<boolean> {
    const context: PolicyContext = {
      actor,
      action,
      resource,
      params,
    };
    return this.patientPolicy.can(context);
  }

  private extractUserId(actor: User | Staff): number {
    return 'username' in actor ? actor.id : actor.user.id;
  }
}
