import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Inject,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Between } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import {
  Department,
  DepartmentType,
  DepartmentName,
} from './department.entity';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  Hospitalization,
  HospitalizationStatus,
} from '../hospitalization/hospitalization.entity';
import { Consultation } from './../consultation/consultation.entity';
import { WaitingQueue } from '../waiting-queue/waiting-queue.entity';

@Injectable()
export class DepartmentService {
  private readonly logger = new Logger(DepartmentService.name);

  constructor(
    @InjectRepository(Department)
    private departmentRepository: Repository<Department>,
    @InjectRepository(StaffMembership)
    private staffMembershipRepository: Repository<StaffMembership>,
    @InjectRepository(Hospitalization)
    private hospitalizationRepository: Repository<Hospitalization>,
    @InjectRepository(Consultation)
    private consultationRepository: Repository<Consultation>,
    @InjectRepository(WaitingQueue)
    private waitingQueueRepository: Repository<WaitingQueue>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  async create(
    createDepartmentDto: CreateDepartmentDto,
    actor: any,
  ): Promise<Department> {
    // Vérifier si le code est déjà utilisé
    const existingDepartment = await this.departmentRepository.findOne({
      where: { code: createDepartmentDto.code },
    });

    if (existingDepartment) {
      throw new ConflictException(
        `Un département avec le code ${createDepartmentDto.code} existe déjà`,
      );
    }

    const department = this.departmentRepository.create({
      name: createDepartmentDto.name,
      code: createDepartmentDto.code,
      type: createDepartmentDto.type || DepartmentType.BOTH,
      description: createDepartmentDto.description || '',
      capacity: createDepartmentDto.capacity || 0,
      isActive:
        createDepartmentDto.isActive !== undefined
          ? createDepartmentDto.isActive
          : true,
    });

    // Ajouter les memberships associés si spécifié
    if (
      createDepartmentDto.staffMembershipIds &&
      createDepartmentDto.staffMembershipIds.length > 0
    ) {
      const staffMemberships = await this.staffMembershipRepository.find({
        where: { id: In(createDepartmentDto.staffMembershipIds) },
      });

      if (
        staffMemberships.length !==
        createDepartmentDto.staffMembershipIds.length
      ) {
        throw new BadRequestException(
          "Certains membres du personnel spécifiés n'existent pas",
        );
      }

      department.staff = staffMemberships;
    }

    await this.departmentRepository.save(department);
    await this.invalidateDepartmentCache();
    this.logger.log(
      `Département créé: ${department.name} (${department.code})`,
    );

    return department;
  }

  async findAll(): Promise<Department[]> {
    const ck = 'departments:all';
    const cached = await this.cacheManager.get<Department[]>(ck);
    if (cached) return cached;
    const result = await this.departmentRepository.find({
      where: { isActive: true },
      order: { name: 'ASC' },
    });
    await this.cacheManager.set(ck, result, 300_000); // 5 min
    return result;
  }

  private async invalidateDepartmentCache(): Promise<void> {
    await this.cacheManager.del('departments:all');
    await this.cacheManager.del('departments:count');
  }

  /**
   * Compter le nombre total de départements
   */
  async count(): Promise<number> {
    const ck = 'departments:count';
    const cached = await this.cacheManager.get<number>(ck);
    if (typeof cached === 'number') return cached;
    const total = await this.departmentRepository.count();
    await this.cacheManager.set(ck, total, 300_000); // 5 min
    return total;
  }

  /**
   * Compter le nombre de départements actifs
   */
  async countActive(): Promise<number> {
    return this.departmentRepository.count({ where: { isActive: true } });
  }

  async findByType(type: DepartmentType): Promise<Department[]> {
    // ✅ `relations: ['staff']` retiré : aucun appelant (production ou front) ne
    // consomme `.staff` sur ce résultat ; le référentiel reste léger.
    // (findByType / findByCode n'ont pas d'appelant de production — pas de cache
    // artificiel ajouté tant qu'un usage réel n'existe pas.)
    return this.departmentRepository.find({
      where: [{ type }, { type: DepartmentType.BOTH }],
      order: { name: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Department> {
    const department = await this.departmentRepository.findOne({
      where: { id },
      relations: ['staff'],
    });

    if (!department) {
      throw new NotFoundException(`Département avec l'ID ${id} non trouvé`);
    }

    return department;
  }

  async findByCode(code: string): Promise<Department> {
    const department = await this.departmentRepository.findOne({
      where: { code },
      relations: ['staff'],
    });

    if (!department) {
      throw new NotFoundException(
        `Département avec le code ${code} non trouvé`,
      );
    }

    return department;
  }

  async update(
    id: number,
    updateDepartmentDto: Partial<CreateDepartmentDto>,
  ): Promise<Department> {
    const department = await this.findOne(id);

    // Vérifier si le nouveau code est déjà utilisé par un autre département
    if (
      updateDepartmentDto.code &&
      updateDepartmentDto.code !== department.code
    ) {
      const existingDepartment = await this.departmentRepository.findOne({
        where: { code: updateDepartmentDto.code },
      });

      if (existingDepartment) {
        throw new ConflictException(
          `Un département avec le code ${updateDepartmentDto.code} existe déjà`,
        );
      }
    }

    // Mettre à jour les propriétés
    Object.assign(department, updateDepartmentDto);

    // Mettre à jour les memberships associés si spécifié
    if (updateDepartmentDto.staffMembershipIds) {
      const staffMemberships = await this.staffMembershipRepository.find({
        where: { id: In(updateDepartmentDto.staffMembershipIds) },
      });

      if (
        staffMemberships.length !==
        updateDepartmentDto.staffMembershipIds.length
      ) {
        throw new BadRequestException(
          "Certains membres du personnel spécifiés n'existent pas",
        );
      }

      department.staff = staffMemberships;
    }

    await this.departmentRepository.save(department);
    await this.invalidateDepartmentCache();
    this.logger.log(
      `Département mis à jour: ${department.name} (${department.code})`,
    );

    return department;
  }

  async remove(id: number): Promise<void> {
    const department = await this.findOne(id);
    await this.departmentRepository.remove(department);
    await this.invalidateDepartmentCache();
    this.logger.log(
      `Département supprimé: ${department.name} (${department.code})`,
    );
  }

  async assignStaffToDepartment(
    departmentId: number,
    staffMembershipId: string,
  ): Promise<Department> {
    const department = await this.findOne(departmentId);
    const staff = await this.staffMembershipRepository.findOne({
      where: { id: staffMembershipId },
    });

    if (!staff) {
      throw new NotFoundException(
        `Membre du personnel avec l'ID ${staffMembershipId} non trouvé`,
      );
    }

    // Vérifier si le membre du personnel est déjà associé au département
    const isAlreadyAssigned = department.staff.some(
      (s) => s.id === staffMembershipId,
    );

    if (!isAlreadyAssigned) {
      department.staff.push(staff);
      await this.departmentRepository.save(department);
      await this.invalidateDepartmentCache();
      this.logger.log(
        `Personnel ${staff.id} assigné au département ${department.name}`,
      );
    }

    return department;
  }

  async removeStaffFromDepartment(
    departmentId: number,
    staffMembershipId: string,
  ): Promise<Department> {
    const department = await this.findOne(departmentId);

    department.staff = department.staff.filter(
      (s) => s.id !== staffMembershipId,
    );
    await this.departmentRepository.save(department);
    await this.invalidateDepartmentCache();
    this.logger.log(
      `Personnel ${staffMembershipId} retiré du département ${department.name}`,
    );

    return department;
  }

  /**
   * Obtenir les statistiques d'hospitalisation par département
   */
  async getHospitalizationStatsByDepartment(
    actor: any,
    startDate?: string,
    endDate?: string,
  ) {
    const dateFilter: any = {};

    if (startDate && endDate) {
      dateFilter.admissionDate = Between(
        new Date(startDate),
        new Date(endDate),
      );
    }

    const stats = await this.hospitalizationRepository
      .createQueryBuilder('h')
      .leftJoin('h.department', 'd')
      .select('d.id', 'departmentId')
      .addSelect('d.name', 'departmentName')
      .addSelect('d.code', 'departmentCode')
      .addSelect('COUNT(*)', 'totalHospitalizations')
      .addSelect(
        'SUM(CASE WHEN h.status = :admitted THEN 1 ELSE 0 END)',
        'admitted',
      )
      .addSelect(
        'SUM(CASE WHEN h.status = :inTreatment THEN 1 ELSE 0 END)',
        'inTreatment',
      )
      .addSelect(
        'SUM(CASE WHEN h.status = :pendingDischarge THEN 1 ELSE 0 END)',
        'pendingDischarge',
      )
      .addSelect(
        'SUM(CASE WHEN h.status = :discharged THEN 1 ELSE 0 END)',
        'discharged',
      )
      .addSelect(
        'SUM(CASE WHEN h.status = :transferred THEN 1 ELSE 0 END)',
        'transferred',
      )
      .where(dateFilter)
      .setParameters({
        admitted: HospitalizationStatus.ADMITTED,
        inTreatment: HospitalizationStatus.IN_TREATMENT,
        pendingDischarge: HospitalizationStatus.PENDING_DISCHARGE,
        discharged: HospitalizationStatus.DISCHARGED,
        transferred: HospitalizationStatus.TRANSFERRED,
      })
      .groupBy('d.id, d.name, d.code')
      .orderBy('totalHospitalizations', 'DESC')
      .getRawMany();

    const totalStats = await this.hospitalizationRepository
      .createQueryBuilder('h')
      .select('COUNT(*)', 'totalHospitalizations')
      .addSelect(
        'SUM(CASE WHEN h.status IN (:...activeStatuses) THEN 1 ELSE 0 END)',
        'activeHospitalizations',
      )
      .addSelect(
        'SUM(CASE WHEN h.status = :discharged THEN 1 ELSE 0 END)',
        'dischargedHospitalizations',
      )
      .where(dateFilter)
      .setParameters({
        activeStatuses: [
          HospitalizationStatus.ADMITTED,
          HospitalizationStatus.IN_TREATMENT,
          HospitalizationStatus.PENDING_DISCHARGE,
        ],
        discharged: HospitalizationStatus.DISCHARGED,
      })
      .getRawOne();

    return {
      message: "Statistiques d'hospitalisation par département",
      period: {
        startDate: startDate || 'Toutes les dates',
        endDate: endDate || 'Toutes les dates',
      },
      summary: {
        totalDepartments: stats.length,
        totalHospitalizations: totalStats?.totalHospitalizations || 0,
        activeHospitalizations: totalStats?.activeHospitalizations || 0,
        dischargedHospitalizations: totalStats?.dischargedHospitalizations || 0,
      },
      data: stats.map((stat) => ({
        departmentId: stat.departmentId,
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        totalHospitalizations: stat.totalHospitalizations,
        admitted: stat.admitted,
        inTreatment: stat.inTreatment,
        pendingDischarge: stat.pendingDischarge,
        discharged: stat.discharged,
        transferred: stat.transferred,
      })),
    };
  }

  /**
   * Obtenir les statistiques de consultations par département
   */
  async getConsultationStatsByDepartment(
    actor: any,
    startDate?: string,
    endDate?: string,
  ) {
    const dateFilter: any = {};

    if (startDate && endDate) {
      dateFilter.createdAt = Between(new Date(startDate), new Date(endDate));
    }

    const stats = await this.consultationRepository
      .createQueryBuilder('c')
      .leftJoin('c.medecin', 'm')
      .leftJoin('m.departments', 'd')
      .select('d.id', 'departmentId')
      .addSelect('d.name', 'departmentName')
      .addSelect('d.code', 'departmentCode')
      .addSelect('COUNT(*)', 'totalConsultations')
      .addSelect(
        'SUM(CASE WHEN c.status = :registered THEN 1 ELSE 0 END)',
        'registered',
      )
      .addSelect(
        'SUM(CASE WHEN c.status = :inProgress THEN 1 ELSE 0 END)',
        'inProgress',
      )
      .addSelect(
        'SUM(CASE WHEN c.status = :completed THEN 1 ELSE 0 END)',
        'completed',
      )
      .addSelect(
        'SUM(CASE WHEN c.status = :cancelled THEN 1 ELSE 0 END)',
        'cancelled',
      )
      .where(dateFilter)
      .setParameters({
        registered: 'REGISTERED',
        inProgress: 'IN_PROGRESS',
        completed: 'COMPLETED',
        cancelled: 'CANCELLED',
      })
      .groupBy('d.id, d.name, d.code')
      .orderBy('totalConsultations', 'DESC')
      .getRawMany();

    return {
      message: 'Statistiques de consultations par département',
      period: {
        startDate: startDate || 'Toutes les dates',
        endDate: endDate || 'Toutes les dates',
      },
      data: stats.map((stat) => ({
        departmentId: stat.departmentId,
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        totalConsultations: stat.totalConsultations,
        registered: stat.registered,
        inProgress: stat.inProgress,
        completed: stat.completed,
        cancelled: stat.cancelled,
      })),
    };
  }

  /**
   * Obtenir les statistiques de la file d'attente par département
   */
  async getWaitingQueueStatsByDepartment(actor: any) {
    const stats = await this.waitingQueueRepository
      .createQueryBuilder('wq')
      .leftJoin('wq.department', 'd')
      .select('d.id', 'departmentId')
      .addSelect('d.name', 'departmentName')
      .addSelect('d.code', 'departmentCode')
      .addSelect('COUNT(*)', 'totalPatients')
      .addSelect(
        'SUM(CASE WHEN wq.priority = :urgent THEN 1 ELSE 0 END)',
        'urgent',
      )
      .addSelect('SUM(CASE WHEN wq.priority = :high THEN 1 ELSE 0 END)', 'high')
      .addSelect(
        'SUM(CASE WHEN wq.priority = :normal THEN 1 ELSE 0 END)',
        'normal',
      )
      .addSelect('SUM(CASE WHEN wq.priority = :low THEN 1 ELSE 0 END)', 'low')
      .setParameters({
        urgent: 'URGENT',
        high: 'HIGH',
        normal: 'NORMAL',
        low: 'LOW',
      })
      .groupBy('d.id, d.name, d.code')
      .orderBy('totalPatients', 'DESC')
      .getRawMany();

    return {
      message: "Statistiques de la file d'attente par département",
      data: stats.map((stat) => ({
        departmentId: stat.departmentId,
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        totalPatients: stat.totalPatients,
        urgent: stat.urgent,
        high: stat.high,
        normal: stat.normal,
        low: stat.low,
      })),
    };
  }

  /**
   * Obtenir les consultations par département via les médecins
   */
  async getConsultationsByDepartment(
    departmentId: number,
    actor: any,
    startDate?: string,
    endDate?: string,
  ) {
    const department = await this.findOne(departmentId);

    const qb = this.consultationRepository
      .createQueryBuilder('c')
      .leftJoin('c.medecin', 'm')
      .leftJoin('m.department', 'd')
      .where('d.id = :departmentId', { departmentId });

    if (startDate && endDate) {
      qb.andWhere('c.createdAt BETWEEN :startDate AND :endDate', {
        startDate: new Date(startDate),
        endDate: new Date(endDate),
      });
    }

    // Parallel SQL aggregations — no in-memory iteration
    const [total, validated, byUrgency, byDoctor, consultations] =
      await Promise.all([
        qb.clone().getCount(),
        qb.clone().andWhere('c.isValidated = true').getCount(),
        qb
          .clone()
          .select('c.niveauUrgence', 'urgence')
          .addSelect('COUNT(*)', 'cnt')
          .groupBy('c.niveauUrgence')
          .getRawMany<{ urgence: string; cnt: string }>(),
        qb
          .clone()
          .select(
            "COALESCE(m.identity->>'fullName', m.identity->>'email', m.id::text)",
            'doctor',
          )
          .addSelect('COUNT(*)', 'cnt')
          .groupBy('doctor')
          .getRawMany<{ doctor: string; cnt: string }>(),
        qb
          .clone()
          .leftJoinAndSelect('c.patient', 'p')
          .leftJoinAndSelect('c.medecin', 'md')
          .orderBy('c.createdAt', 'DESC')
          .getMany(),
      ]);

    const parUrgence: Record<string, number> = {
      FAIBLE: 0,
      MODEREE: 0,
      ELEVEE: 0,
      CRITIQUE: 0,
    };
    byUrgency.forEach((r) => {
      if (r.urgence in parUrgence) parUrgence[r.urgence] = parseInt(r.cnt, 10);
    });

    const parMédecin: Record<string, number> = {};
    byDoctor.forEach((r) => {
      parMédecin[r.doctor ?? 'Médecin inconnu'] = parseInt(r.cnt, 10);
    });

    const stats = {
      total,
      parStatus: { VALIDEES: validated, NON_VALIDEES: total - validated },
      parUrgence,
      parMédecin,
    };

    return {
      message: `Consultations du département ${department.name}`,
      department: {
        id: department.id,
        name: department.name,
        code: department.code,
      },
      period: {
        startDate: startDate || 'Toutes les dates',
        endDate: endDate || 'Toutes les dates',
      },
      statistics: stats,
      consultations: consultations.map((c) => ({
        id: c.id,
        patient: c.patient
          ? `${c.patient.firstName} ${c.patient.lastName}`
          : 'Patient inconnu',
        medecin: c.medecin
          ? c.medecin.identity?.fullName ||
            c.medecin.identity?.email ||
            c.medecin.id
          : 'Médecin inconnu',
        date: c.createdAt,
        status: c.isValidated ? 'VALIDEE' : 'NON_VALIDEE',
        niveauUrgence: c.niveauUrgence,
        motif: c.motifEtPlaintes,
        plaintes: c.motifEtPlaintes,
      })),
    };
  }

  /**
   * Obtenir toutes les consultations par département (vue d'ensemble)
   */
  async getAllConsultationsByDepartment(
    actor: any,
    startDate?: string,
    endDate?: string,
  ) {
    const dateFilter: any = {};
    if (startDate && endDate) {
      dateFilter.createdAt = Between(new Date(startDate), new Date(endDate));
    }

    // Récupérer les statistiques par département
    const stats = await this.consultationRepository
      .createQueryBuilder('c')
      .leftJoin('c.medecin', 'm')
      .leftJoin('m.department', 'd')
      .select('d.id', 'departmentId')
      .addSelect('d.name', 'departmentName')
      .addSelect('d.code', 'departmentCode')
      .addSelect('COUNT(*)', 'totalConsultations')
      .addSelect(
        'SUM(CASE WHEN c.status = :registered THEN 1 ELSE 0 END)',
        'registered',
      )
      .addSelect(
        'SUM(CASE WHEN c.status = :inProgress THEN 1 ELSE 0 END)',
        'inProgress',
      )
      .addSelect(
        'SUM(CASE WHEN c.status = :completed THEN 1 ELSE 0 END)',
        'completed',
      )
      .addSelect(
        'SUM(CASE WHEN c.status = :cancelled THEN 1 ELSE 0 END)',
        'cancelled',
      )
      .addSelect(
        'SUM(CASE WHEN c.niveauUrgence = :faible THEN 1 ELSE 0 END)',
        'faible',
      )
      .addSelect(
        'SUM(CASE WHEN c.niveauUrgence = :moderee THEN 1 ELSE 0 END)',
        'moderee',
      )
      .addSelect(
        'SUM(CASE WHEN c.niveauUrgence = :elevee THEN 1 ELSE 0 END)',
        'elevee',
      )
      .addSelect(
        'SUM(CASE WHEN c.niveauUrgence = :critique THEN 1 ELSE 0 END)',
        'critique',
      )
      .where(dateFilter)
      .setParameters({
        registered: 'REGISTERED',
        inProgress: 'IN_PROGRESS',
        completed: 'COMPLETED',
        cancelled: 'CANCELLED',
        faible: 'FAIBLE',
        moderee: 'MODEREE',
        elevee: 'ELEVEE',
        critique: 'CRITIQUE',
      })
      .groupBy('d.id, d.name, d.code')
      .orderBy('totalConsultations', 'DESC')
      .getRawMany();

    return {
      message: 'Consultations par département',
      period: {
        startDate: startDate || 'Toutes les dates',
        endDate: endDate || 'Toutes les dates',
      },
      data: stats.map((stat) => ({
        departmentId: stat.departmentId,
        departmentName: stat.departmentName,
        departmentCode: stat.departmentCode,
        totalConsultations: parseInt(stat.totalConsultations),
        parStatus: {
          registered: parseInt(stat.registered),
          inProgress: parseInt(stat.inProgress),
          completed: parseInt(stat.completed),
          cancelled: parseInt(stat.cancelled),
        },
        parUrgence: {
          faible: parseInt(stat.faible),
          moderee: parseInt(stat.moderee),
          elevee: parseInt(stat.elevee),
          critique: parseInt(stat.critique),
        },
      })),
    };
  }

  /**
   * Obtenir les statistiques complètes d'un département
   */
  async getDepartmentStats(
    departmentId: number,
    actor: any,
    startDate?: string,
    endDate?: string,
  ) {
    const department = await this.findOne(departmentId);

    const dateFilter: any = {};
    if (startDate && endDate) {
      dateFilter.createdAt = Between(new Date(startDate), new Date(endDate));
    }

    // ✅ Les 3 agrégats sont indépendants : exécution parallèle pour diviser
    // le temps d'attente par ~3 (mêmes résultats, mêmes requêtes).
    const [hospitalizationStats, consultationStats, waitingQueueStats] =
      await Promise.all([
        // Statistiques d'hospitalisation
        this.hospitalizationRepository
          .createQueryBuilder('h')
          .select('COUNT(*)', 'totalHospitalizations')
          .addSelect(
            'SUM(CASE WHEN h.status IN (:...activeStatuses) THEN 1 ELSE 0 END)',
            'activeHospitalizations',
          )
          .where({ department: { id: departmentId }, ...dateFilter })
          .setParameters({
            activeStatuses: [
              HospitalizationStatus.ADMITTED,
              HospitalizationStatus.IN_TREATMENT,
              HospitalizationStatus.PENDING_DISCHARGE,
            ],
          })
          .getRawOne(),
        // Statistiques de consultations
        this.consultationRepository
          .createQueryBuilder('c')
          .leftJoin('c.medecin', 'm')
          .leftJoin('m.departments', 'd')
          .select('COUNT(*)', 'totalConsultations')
          .addSelect(
            'SUM(CASE WHEN c.status = :completed THEN 1 ELSE 0 END)',
            'completedConsultations',
          )
          .where({ ...dateFilter })
          .andWhere('d.id = :departmentId', { departmentId })
          .setParameters({
            completed: 'COMPLETED',
          })
          .getRawOne(),
        // Statistiques de la file d'attente
        this.waitingQueueRepository
          .createQueryBuilder('wq')
          .select('COUNT(*)', 'totalPatients')
          .addSelect(
            'SUM(CASE WHEN wq.priority = :urgent THEN 1 ELSE 0 END)',
            'urgentPatients',
          )
          .where({ department: { id: departmentId } })
          .setParameters({
            urgent: 'URGENT',
          })
          .getRawOne(),
      ]);

    return {
      message: `Statistiques complètes du département ${department.name}`,
      department: {
        id: department.id,
        name: department.name,
        code: department.code,
        type: department.type,
        capacity: department.capacity,
        staffCount: department.staff?.length || 0,
      },
      period: {
        startDate: startDate || 'Toutes les dates',
        endDate: endDate || 'Toutes les dates',
      },
      statistics: {
        hospitalization: {
          total: hospitalizationStats?.totalHospitalizations || 0,
          active: hospitalizationStats?.activeHospitalizations || 0,
        },
        consultation: {
          total: consultationStats?.totalConsultations || 0,
          completed: consultationStats?.completedConsultations || 0,
        },
        waitingQueue: {
          total: waitingQueueStats?.totalPatients || 0,
          urgent: waitingQueueStats?.urgentPatients || 0,
        },
      },
    };
  }
}
