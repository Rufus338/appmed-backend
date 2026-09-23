// 📁 src/schedule/periodic/services/periodic-schedule.service.ts
// Service pour la gestion des programmes hospitaliers périodiques

import { Logger } from '@nestjs/common';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  Between,
  In,
  MoreThanOrEqual,
  LessThanOrEqual,
  Not,
} from 'typeorm';

import { PeriodicSchedule } from '../entities/periodic-schedule.entity';
import { PeriodicDailyAssignment } from '../entities/periodic-daily-assignment.entity';
// ⚠️ ANCIENNES ENTITÉS (à supprimer après migration)
// import {
//   PeriodicStaffAssignment,
//   StaffCategory,
// } from '../entities/periodic-staff-assignment.entity';
// import {
//   PeriodicBlocStaffAssignment,
// } from '../entities/periodic-bloc-staff-assignment.entity';
// ✅ NOUVELLES ENTITÉS
import {
  ScheduleSlot,
  ScheduleSlotCode,
} from '../entities/schedule-slot.entity';
import { SlotStaffAssignment } from '../entities/slot-staff-assignment.entity';
import { BlocAssignment, BlocNumber } from '../entities/bloc-assignment.entity';
import { BlocStaffAssignment } from '../entities/bloc-staff-assignment.entity';
import {
  ScheduleType,
  ScheduleStatus,
} from '../../entities/schedule-enums.entity';
import { StaffMembership } from '../../../staff/entities/staff-membership.entity';
import { StaffRole } from '../../../staff/entities/membership-role.entity';
import { Department } from '../../../department/department.entity';
import { CreatePeriodicScheduleDto } from '../dto/create-periodic-schedule.dto';
import { AddDailyAssignmentDto } from '../dto/add-daily-assignment.dto';
import { ScheduleValidationService } from './schedule-validation.service';
import {
  RotationPattern,
  RotationPatternType,
  PatternSlot,
  PatternBloc,
} from '../entities/rotation-pattern.entity';
import { CreateRotationPatternDto } from '../dto/create-rotation-pattern.dto';
import {
  assertDepartmentAccess,
  getAccessibleDepartmentIds,
  resolveDepartmentForScopedWrite,
} from '../../../staff/utils/department-access.util';
import {
  SCHEDULE_CREATE_ROLES,
  SCHEDULE_UPDATE_ROLES,
} from '../../../staff/permissions/role-groups';
import { SubscriptionLimitsService } from '../../../subscription/subscription-limits.service';

@Injectable()
export class PeriodicScheduleService {
  constructor(
    @InjectRepository(PeriodicSchedule)
    private readonly periodicScheduleRepository: Repository<PeriodicSchedule>,

    @InjectRepository(PeriodicDailyAssignment)
    private readonly dailyAssignmentRepository: Repository<PeriodicDailyAssignment>,

    // ⚠️ ANCIENS REPOSITORIES (à supprimer après migration)
    // @InjectRepository(PeriodicStaffAssignment)
    // private readonly staffAssignmentRepository: Repository<PeriodicStaffAssignment>,
    // @InjectRepository(PeriodicBlocStaffAssignment)
    // private readonly blocStaffAssignmentRepository: Repository<PeriodicBlocStaffAssignment>,

    // ✅ NOUVEAUX REPOSITORIES
    @InjectRepository(ScheduleSlot)
    private readonly scheduleSlotRepository: Repository<ScheduleSlot>,

    @InjectRepository(SlotStaffAssignment)
    private readonly slotStaffAssignmentRepository: Repository<SlotStaffAssignment>,

    @InjectRepository(BlocAssignment)
    private readonly blocAssignmentRepository: Repository<BlocAssignment>,

    @InjectRepository(BlocStaffAssignment)
    private readonly blocStaffAssignmentRepository: Repository<BlocStaffAssignment>,

    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,

    @InjectRepository(Department)
    private readonly departmentRepository: Repository<Department>,

    @InjectRepository(RotationPattern)
    private readonly rotationPatternRepository: Repository<RotationPattern>,

    private readonly validationService: ScheduleValidationService,
    private readonly subscriptionLimitsService: SubscriptionLimitsService,
  ) {}

  // ========================================
  // CRÉATION DE PROGRAMMES
  // ========================================

  /**
   * Créer un nouveau programme périodique
   * ✅ VALIDATION: Rôles autorisés (ADMIN_HOPITAL, MEDECIN_DIRECTEUR, MEDECIN_CHEF_SERVICE, INFIRMIER_CHEF)
   */
  async create(
    dto: CreatePeriodicScheduleDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<PeriodicSchedule> {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_CREATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent créer des programmes',
      );
    }
    Logger.log(
      '[PeriodicScheduleService] create - userId:',
      userId,
      'membership.id:',
      membership.id,
    );

    // Valider les dates
    const startDate = new Date(dto.startDate);
    const endDate = new Date(dto.endDate);

    if (startDate >= endDate) {
      throw new BadRequestException(
        'La date de début doit être antérieure à la date de fin',
      );
    }

    const scopedDepartmentId = resolveDepartmentForScopedWrite(
      membership,
      dto.departmentId,
    );

    // Vérifier que le département existe
    const department = await this.departmentRepository.findOne({
      where: { id: scopedDepartmentId },
    });

    if (!department) {
      throw new NotFoundException(
        `Département ${scopedDepartmentId} non trouvé`,
      );
    }

    // Note: Dans ce système, les départements ne sont pas isolés par tenant
    // L'isolation se fait au niveau des staff et des programmes créés

    // Permettre la création de programmes BLOC_OPERATOIRE pour tous les départements
    // La validation de hasSurgicalBlock a été supprimée pour plus de flexibilité

    // Créer le programme
    const schedule = this.periodicScheduleRepository.create({
      userId,
      periodType: dto.periodType,
      startDate,
      endDate,
      type: dto.type,
      departmentId: scopedDepartmentId,
      status: ScheduleStatus.DRAFT,
      notes: dto.notes,
      createdByMembershipId: membership.id,
    });

    const savedSchedule = await this.periodicScheduleRepository.save(schedule);
    Logger.log('[PeriodicScheduleService] create - Programme sauvegardé:', {
      id: savedSchedule.id,
      userId: savedSchedule.userId,
      status: savedSchedule.status,
      createdByMembershipId: savedSchedule.createdByMembershipId,
    });
    return savedSchedule;
  }

  // ========================================
  // LECTURE ET RECHERCHE
  // ========================================

  /**
   * Récupérer tous les programmes périodiques avec pagination
   * Exclut les programmes archivés
   */
  async findAll(
    userId: number,
    page: number = 1,
    limit: number = 10,
    membership?: StaffMembership,
  ) {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    Logger.log(
      '[PeriodicScheduleService] findAll - userId:',
      userId,
      'page:',
      page,
      'limit:',
      limit,
    );

    // Vérifier d'abord tous les programmes (sans filtre userId) pour debug
    const allSchedules = await this.periodicScheduleRepository.find({
      select: ['id', 'userId', 'status', 'startDate', 'createdByMembershipId'],
      take: 10,
    });
    Logger.log(
      '[PeriodicScheduleService] findAll - Tous les programmes (premiers 10):',
      allSchedules,
    );

    // Test 1 : Vérifier la requête avec seulement userId
    const testByUserId = await this.periodicScheduleRepository.findAndCount({
      where: { userId },
      take: 5,
    });
    Logger.log(
      '[PeriodicScheduleService] findAll - Test avec seulement userId:',
      {
        total: testByUserId[1],
        count: testByUserId[0].length,
        statuses: testByUserId[0].map((s) => ({ id: s.id, status: s.status })),
      },
    );

    // Test 2 : Vérifier la requête avec Not(ARCHIVED) seul
    const testByStatus = await this.periodicScheduleRepository.findAndCount({
      where: {
        status: Not(ScheduleStatus.ARCHIVED),
      },
      take: 5,
    });
    Logger.log(
      '[PeriodicScheduleService] findAll - Test avec seulement Not(ARCHIVED):',
      {
        total: testByStatus[1],
        count: testByStatus[0].length,
        statuses: testByStatus[0].map((s) => ({ id: s.id, status: s.status })),
      },
    );

    // Test 3 : Vérifier avec les deux conditions combinées (sans relations)
    const testCombined = await this.periodicScheduleRepository.findAndCount({
      where: {
        userId,
        status: Not(ScheduleStatus.ARCHIVED),
      },
      take: 5,
    });
    Logger.log(
      '[PeriodicScheduleService] findAll - Test combiné (sans relations):',
      {
        total: testCombined[1],
        count: testCombined[0].length,
        data: testCombined[0].map((s) => ({
          id: s.id,
          userId: s.userId,
          status: s.status,
        })),
      },
    );

    // Requête finale avec relations
    // ⚠️ FIX: Utiliser une approche différente car Not() peut avoir des problèmes avec TypeORM
    // Récupérer tous les statuts sauf ARCHIVED explicitement
    const allowedStatuses = [
      ScheduleStatus.DRAFT,
      ScheduleStatus.CONFIRMED,
      ScheduleStatus.ACTIVE,
      ScheduleStatus.COMPLETED,
      ScheduleStatus.CANCELLED,
    ];

    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

    const [data, total] = await this.periodicScheduleRepository.findAndCount({
      where:
        accessibleDepartmentIds === null
          ? {
              userId,
              status: In(allowedStatuses),
            }
          : {
              userId,
              status: In(allowedStatuses),
              departmentId: In(accessibleDepartmentIds),
            },
      relations: ['department', 'createdByMembership', 'dailyAssignments'],
      order: { startDate: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    Logger.log('[PeriodicScheduleService] findAll - Résultat filtré final:', {
      userId,
      total,
      dataCount: data.length,
      dataIds: data.map((s) => s.id),
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Récupérer tous les programmes archivés avec pagination
   */
  async findArchived(
    userId: number,
    page: number = 1,
    limit: number = 10,
    membership?: StaffMembership,
  ) {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

    const [data, total] = await this.periodicScheduleRepository.findAndCount({
      where:
        accessibleDepartmentIds === null
          ? {
              userId,
              status: ScheduleStatus.ARCHIVED,
            }
          : {
              userId,
              status: ScheduleStatus.ARCHIVED,
              departmentId: In(accessibleDepartmentIds),
            },
      relations: ['department', 'createdByMembership', 'dailyAssignments'],
      order: { endDate: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Récupérer un programme par ID avec toutes les relations
   */
  async findOne(
    id: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<PeriodicSchedule> {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

    const schedule = await this.periodicScheduleRepository.findOne({
      where:
        accessibleDepartmentIds === null
          ? { id, userId }
          : { id, userId, departmentId: In(accessibleDepartmentIds) },
      relations: [
        'department',
        'createdByMembership',
        'createdByMembership.identity',
        'dailyAssignments',
        'dailyAssignments.slots',
        'dailyAssignments.slots.supervisorMembership',
        'dailyAssignments.slots.supervisorMembership.identity',
        'dailyAssignments.slots.staffAssignments',
        'dailyAssignments.slots.staffAssignments.staffMembership',
        'dailyAssignments.slots.staffAssignments.staffMembership.identity',
        'dailyAssignments.blocAssignments',
        'dailyAssignments.blocAssignments.supervisorMembership',
        'dailyAssignments.blocAssignments.supervisorMembership.identity',
        'dailyAssignments.blocAssignments.staffAssignments',
        'dailyAssignments.blocAssignments.staffAssignments.staffMembership',
        'dailyAssignments.blocAssignments.staffAssignments.staffMembership.identity',
        'dailyAssignments.surgicalBlocks',
      ],
    });

    if (!schedule) {
      throw new NotFoundException(`Programme périodique ${id} non trouvé`);
    }

    return schedule;
  }

  /**
   * Récupérer les programmes ACTIFS pour aujourd'hui (vue filtrée)
   * ⚠️ Filtre de lecture uniquement - ne crée rien
   */
  async getTodaySchedule(
    userId: number,
    departmentId?: number,
    type?: ScheduleType,
    membership?: StaffMembership,
  ): Promise<PeriodicDailyAssignment[]> {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Récupérer tous les programmes ACTIFS/CONFIRMED/DRAFT qui couvrent aujourd'hui
    if (membership && departmentId) {
      assertDepartmentAccess(
        membership,
        departmentId,
        `le département ${departmentId}`,
      );
    }

    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

    const activeSchedules = await this.periodicScheduleRepository.find({
      where: {
        userId,
        status: In([
          ScheduleStatus.ACTIVE,
          ScheduleStatus.CONFIRMED,
          ScheduleStatus.DRAFT,
        ]),
        startDate: LessThanOrEqual(today),
        endDate: MoreThanOrEqual(today),
        ...(departmentId && { departmentId }),
        ...(!departmentId && accessibleDepartmentIds !== null
          ? { departmentId: In(accessibleDepartmentIds) }
          : {}),
        ...(type && { type }),
      },
      relations: ['department'],
    });

    if (activeSchedules.length === 0) {
      return [];
    }

    // Récupérer les dailyAssignments pour aujourd'hui de ces programmes
    const dailyAssignments = await this.dailyAssignmentRepository.find({
      where: {
        periodicScheduleId: In(activeSchedules.map((s) => s.id)),
        date: today,
      },
      relations: [
        'periodicSchedule',
        'periodicSchedule.department',
        'slots',
        'slots.supervisorMembership',
        'slots.supervisorMembership.identity',
        'slots.staffAssignments',
        'slots.staffAssignments.staffMembership',
        'slots.staffAssignments.staffMembership.identity',
        'blocAssignments',
        'blocAssignments.supervisorMembership',
        'blocAssignments.supervisorMembership.identity',
        'blocAssignments.staffAssignments',
        'blocAssignments.staffAssignments.staffMembership',
        'blocAssignments.staffAssignments.staffMembership.identity',
        'surgicalBlocks',
      ],
    });

    return dailyAssignments;
  }

  /**
   * Récupérer les programmes ACTIFS pour cette semaine (vue filtrée)
   * ⚠️ Filtre de lecture uniquement - ne crée rien
   */
  async getWeekSchedule(
    userId: number,
    weekStart: Date,
    departmentId?: number,
    type?: ScheduleType,
    membership?: StaffMembership,
  ): Promise<PeriodicDailyAssignment[]> {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);

    // Récupérer tous les programmes ACTIFS/CONFIRMED/DRAFT qui chevauchent cette semaine
    if (membership && departmentId) {
      assertDepartmentAccess(
        membership,
        departmentId,
        `le département ${departmentId}`,
      );
    }

    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

    const activeSchedules = await this.periodicScheduleRepository.find({
      where: {
        userId,
        status: In([
          ScheduleStatus.ACTIVE,
          ScheduleStatus.CONFIRMED,
          ScheduleStatus.DRAFT,
        ]),
        startDate: LessThanOrEqual(weekEnd),
        endDate: MoreThanOrEqual(weekStart),
        ...(departmentId && { departmentId }),
        ...(!departmentId && accessibleDepartmentIds !== null
          ? { departmentId: In(accessibleDepartmentIds) }
          : {}),
        ...(type && { type }),
      },
      relations: ['department'],
    });

    if (activeSchedules.length === 0) {
      return [];
    }

    // Récupérer les dailyAssignments dans la période de la semaine
    const dailyAssignments = await this.dailyAssignmentRepository.find({
      where: {
        periodicScheduleId: In(activeSchedules.map((s) => s.id)),
        date: Between(weekStart, weekEnd),
      },
      relations: [
        'periodicSchedule',
        'periodicSchedule.department',
        'slots',
        'slots.supervisorMembership',
        'slots.supervisorMembership.identity',
        'slots.staffAssignments',
        'slots.staffAssignments.staffMembership',
        'slots.staffAssignments.staffMembership.identity',
        'blocAssignments',
        'blocAssignments.supervisorMembership',
        'blocAssignments.supervisorMembership.identity',
        'blocAssignments.staffAssignments',
        'blocAssignments.staffAssignments.staffMembership',
        'blocAssignments.staffAssignments.staffMembership.identity',
        'surgicalBlocks',
      ],
      order: {
        date: 'ASC',
      },
    });

    return dailyAssignments;
  }

  /**
   * Récupérer les programmes ACTIFS pour ce mois (vue filtrée)
   * ⚠️ Filtre de lecture uniquement - ne crée rien
   */
  async getMonthSchedule(
    userId: number,
    monthStart: Date,
    departmentId?: number,
    type?: ScheduleType,
    membership?: StaffMembership,
  ): Promise<PeriodicDailyAssignment[]> {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    if (membership && departmentId) {
      assertDepartmentAccess(
        membership,
        departmentId,
        `le département ${departmentId}`,
      );
    }

    const accessibleDepartmentIds = getAccessibleDepartmentIds(membership);

    const monthEnd = new Date(monthStart);
    monthEnd.setMonth(monthEnd.getMonth() + 1);
    monthEnd.setDate(0); // Dernier jour du mois
    monthEnd.setHours(23, 59, 59, 999);

    Logger.log('[PeriodicScheduleService] getMonthSchedule appelé avec:', {
      userId,
      monthStart: monthStart.toISOString(),
      monthEnd: monthEnd.toISOString(),
      departmentId,
      type,
    });

    // Récupérer tous les programmes (DRAFT, CONFIRMED, ACTIVE) qui chevauchent ce mois
    const allowedStatuses = [
      ScheduleStatus.DRAFT,
      ScheduleStatus.CONFIRMED,
      ScheduleStatus.ACTIVE,
    ];

    const activeSchedules = await this.periodicScheduleRepository.find({
      where: {
        userId,
        status: In(allowedStatuses),
        startDate: LessThanOrEqual(monthEnd),
        endDate: MoreThanOrEqual(monthStart),
        ...(departmentId && { departmentId }),
        ...(!departmentId && accessibleDepartmentIds !== null
          ? { departmentId: In(accessibleDepartmentIds) }
          : {}),
        ...(type && { type }),
      },
      relations: ['department'],
    });

    Logger.log(
      '[PeriodicScheduleService] getMonthSchedule - Programmes trouvés:',
      activeSchedules.length,
    );

    if (activeSchedules.length === 0) {
      return [];
    }

    // Récupérer les dailyAssignments dans la période du mois
    const dailyAssignments = await this.dailyAssignmentRepository.find({
      where: {
        periodicScheduleId: In(activeSchedules.map((s) => s.id)),
        date: Between(monthStart, monthEnd),
      },
      relations: [
        'periodicSchedule',
        'periodicSchedule.department',
        'slots',
        'slots.supervisorMembership',
        'slots.supervisorMembership.identity',
        'slots.staffAssignments',
        'slots.staffAssignments.staffMembership',
        'slots.staffAssignments.staffMembership.identity',
        'blocAssignments',
        'blocAssignments.supervisorMembership',
        'blocAssignments.supervisorMembership.identity',
        'blocAssignments.staffAssignments',
        'blocAssignments.staffAssignments.staffMembership',
        'blocAssignments.staffAssignments.staffMembership.identity',
        'surgicalBlocks',
      ],
      order: {
        date: 'ASC',
      },
    });

    Logger.log(
      '[PeriodicScheduleService] getMonthSchedule - Assignations trouvées:',
      dailyAssignments.length,
    );
    const firstAssignment = dailyAssignments[0];
    if (firstAssignment) {
      Logger.log(
        '[PeriodicScheduleService] getMonthSchedule - Première assignation:',
        {
          id: firstAssignment.id,
          date: firstAssignment.date,
          scheduleId: firstAssignment.periodicScheduleId,
          hasSlots: !!firstAssignment.slots,
          slotsCount: firstAssignment.slots?.length || 0,
          hasBlocs: !!firstAssignment.blocAssignments,
          blocsCount: firstAssignment.blocAssignments?.length || 0,
        },
      );
    }

    return dailyAssignments;
  }

  /**
   * Récupérer les programmes avec filtres avancés (pour recherche)
   * ⚠️ Filtre de lecture uniquement
   */
  async findAllWithFilters(
    userId: number,
    options: {
      page?: number;
      limit?: number;
      startDate?: Date;
      endDate?: Date;
      departmentId?: number;
      type?: ScheduleType;
      status?: ScheduleStatus;
    } = {},
  ) {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const {
      page = 1,
      limit = 10,
      startDate,
      endDate,
      departmentId,
      type,
      status,
    } = options;

    const qb = this.periodicScheduleRepository
      .createQueryBuilder('schedule')
      .leftJoinAndSelect('schedule.department', 'department')
      .leftJoinAndSelect('schedule.createdByMembership', 'createdByMembership')
      .where('schedule.userId = :userId', { userId });

    if (startDate) {
      qb.andWhere('schedule.endDate >= :startDate', { startDate });
    }

    if (endDate) {
      qb.andWhere('schedule.startDate <= :endDate', { endDate });
    }

    if (departmentId) {
      qb.andWhere('schedule.departmentId = :departmentId', { departmentId });
    }

    if (type) {
      qb.andWhere('schedule.type = :type', { type });
    }

    if (status) {
      qb.andWhere('schedule.status = :status', { status });
    } else {
      qb.andWhere('schedule.status != :cancelled', {
        cancelled: ScheduleStatus.CANCELLED,
      });
    }

    qb.orderBy('schedule.startDate', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // ========================================
  // GESTION DES ASSIGNATIONS PAR JOUR
  // ========================================

  /**
   * Ajouter/modifier les assignations d'un jour
   * ✅ VALIDATIONS strictes selon le type de programme
   */
  async addDailyAssignment(
    scheduleId: number,
    dto: AddDailyAssignmentDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<PeriodicDailyAssignment> {
    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_UPDATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent modifier les assignations',
      );
    }

    // Récupérer le programme
    const schedule = await this.findOne(scheduleId, userId, membership);

    if (!schedule) {
      throw new NotFoundException(
        `Programme périodique ${scheduleId} non trouvé`,
      );
    }

    // ✅ SÉCURITÉ: Seul le créateur peut modifier son programme
    if (schedule.createdByMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les programmes que vous avez créés',
      );
    }

    // ✅ VALIDATION: Ne peut être modifié que si DRAFT
    if (!schedule.canBeModified()) {
      throw new BadRequestException(
        "Le programme ne peut être modifié qu'en statut DRAFT",
      );
    }

    // Valider que la date est dans la période
    const assignmentDate = new Date(dto.date);
    if (
      assignmentDate < schedule.startDate ||
      assignmentDate > schedule.endDate
    ) {
      throw new BadRequestException(
        'La date doit être dans la période du programme',
      );
    }

    // Vérifier si une assignation existe déjà pour ce jour
    let dailyAssignment = await this.dailyAssignmentRepository.findOne({
      where: {
        periodicScheduleId: scheduleId,
        date: assignmentDate,
      },
      relations: [
        'slots',
        'slots.staffAssignments',
        'blocAssignments',
        'blocAssignments.staffAssignments',
      ],
    });

    if (!dailyAssignment) {
      dailyAssignment = this.dailyAssignmentRepository.create({
        periodicScheduleId: scheduleId,
        date: assignmentDate,
      });
      await this.dailyAssignmentRepository.save(dailyAssignment);
    } else {
      // Supprimer les créneaux et blocs existants (cascade supprimera les assignations)
      await this.scheduleSlotRepository.delete({
        dailyAssignmentId: dailyAssignment.id,
      });
      await this.blocAssignmentRepository.delete({
        dailyAssignmentId: dailyAssignment.id,
      });
    }

    // ✅ VALIDATIONS STRICTES selon le type
    if (schedule.type === ScheduleType.PERMANENCE) {
      // PERMANENCE: Utiliser les créneaux (A, B, AB)
      if (!dto.slots || dto.slots.length === 0) {
        throw new BadRequestException(
          'Au moins un créneau horaire est requis pour une PERMANENCE',
        );
      }

      // Valider que chaque créneau a un superviseur
      for (const slotDto of dto.slots) {
        if (!slotDto.supervisorMembershipId) {
          throw new BadRequestException(
            'Chaque créneau doit avoir un médecin superviseur',
          );
        }

        // Valider que le superviseur appartient à la structure (tenant)
        await this.validateMembershipBelongsToStructure(
          slotDto.supervisorMembershipId,
          membership.structureId,
        );

        // Créer le créneau
        const slot = this.scheduleSlotRepository.create({
          dailyAssignmentId: dailyAssignment.id,
          code: slotDto.code,
          supervisorMembershipId: slotDto.supervisorMembershipId,
          notes: slotDto.notes,
        });
        const savedSlot = await this.scheduleSlotRepository.save(slot);

        // Créer les assignations de collaborateurs (optionnels)
        if (slotDto.collaborators && slotDto.collaborators.length > 0) {
          for (const collaborator of slotDto.collaborators) {
            await this.validateMembershipBelongsToStructure(
              collaborator.staffMembershipId,
              membership.structureId,
            );

            const staffAssignment = this.slotStaffAssignmentRepository.create({
              slotId: savedSlot.id,
              staffMembershipId: collaborator.staffMembershipId,
              notes: collaborator.notes,
            });
            await this.slotStaffAssignmentRepository.save(staffAssignment);
          }
        }
      }
    } else if (schedule.type === ScheduleType.BLOC_OPERATOIRE) {
      // BLOC_OPERATOIRE: Utiliser les blocs opératoires (Bloc 1, Bloc 2, etc.)
      if (!dto.blocs || dto.blocs.length === 0) {
        throw new BadRequestException(
          'Au moins un bloc opératoire est requis pour un BLOC_OPERATOIRE',
        );
      }

      // Valider que chaque bloc a un superviseur
      for (const blocDto of dto.blocs) {
        if (!blocDto.supervisorMembershipId) {
          throw new BadRequestException(
            'Chaque bloc opératoire doit avoir un médecin superviseur',
          );
        }

        // Valider que le superviseur appartient à la structure (tenant)
        await this.validateMembershipBelongsToStructure(
          blocDto.supervisorMembershipId,
          membership.structureId,
        );

        // ⚠️ VALIDATION MÉTIER CHU : Conflits avant création
        const collaboratorIds =
          blocDto.collaborators?.map((c) => c.staffMembershipId) || [];
        const validation = await this.validationService.validateBlocBeforeAdd(
          dailyAssignment.id,
          blocDto.blocNumber,
          blocDto.supervisorMembershipId,
          collaboratorIds,
        );

        if (!validation.isValid) {
          throw new BadRequestException(
            `Conflits détectés : ${validation.errors.join(', ')}`,
          );
        }

        // Créer le bloc opératoire
        const bloc = this.blocAssignmentRepository.create({
          dailyAssignmentId: dailyAssignment.id,
          blocNumber: blocDto.blocNumber,
          supervisorMembershipId: blocDto.supervisorMembershipId,
          notes: blocDto.notes,
        });
        const savedBloc = await this.blocAssignmentRepository.save(bloc);

        // Créer les assignations de collaborateurs (optionnels)
        if (blocDto.collaborators && blocDto.collaborators.length > 0) {
          for (const collaborator of blocDto.collaborators) {
            await this.validateMembershipBelongsToStructure(
              collaborator.staffMembershipId,
              membership.structureId,
            );

            const staffAssignment = this.blocStaffAssignmentRepository.create({
              blocAssignmentId: savedBloc.id,
              staffMembershipId: collaborator.staffMembershipId,
              scheduleRole: collaborator.scheduleRole,
              notes: collaborator.notes,
            });
            await this.blocStaffAssignmentRepository.save(staffAssignment);
          }
        }
      }

      // ⚠️ VALIDATION FINALE : Vérifier tous les conflits du jour après création
      const finalValidation = await this.validationService.validateDayConflicts(
        dailyAssignment.id,
        assignmentDate,
      );

      if (!finalValidation.isValid) {
        // Rollback : supprimer ce qui a été créé
        await this.blocAssignmentRepository.delete({
          dailyAssignmentId: dailyAssignment.id,
        });
        throw new BadRequestException(
          `Conflits détectés après création : ${finalValidation.errors.join(', ')}`,
        );
      }

      // Afficher les warnings si présents
      if (finalValidation.warnings.length > 0) {
        Logger.warn('Warnings de charge humaine :', finalValidation.warnings);
      }
    }

    // Retourner l'assignation avec toutes les relations
    return this.dailyAssignmentRepository.findOne({
      where: { id: dailyAssignment.id },
      relations: [
        'slots',
        'slots.supervisorMembership',
        'slots.staffAssignments',
        'slots.staffAssignments.staffMembership',
        'blocAssignments',
        'blocAssignments.supervisorMembership',
        'blocAssignments.staffAssignments',
        'blocAssignments.staffAssignments.staffMembership',
      ],
    }) as Promise<PeriodicDailyAssignment>;
  }

  // ========================================
  // GESTION DES STATUTS
  // ========================================

  /**
   * Confirmer un programme (DRAFT → CONFIRMED)
   */
  async confirm(
    id: number,
    userId: number,
    membership: StaffMembership,
  ): Promise<PeriodicSchedule> {
    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_UPDATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent confirmer un programme',
      );
    }

    const schedule = await this.findOne(id, userId, membership);

    // ✅ SÉCURITÉ: Seul le créateur peut modifier son programme
    if (schedule.createdByMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les programmes que vous avez créés',
      );
    }

    if (!schedule.canBeConfirmed()) {
      throw new BadRequestException('Ce programme ne peut pas être confirmé');
    }

    schedule.status = ScheduleStatus.CONFIRMED;
    // Note: Pas de confirmedByStaff dans l'entité pour l'instant, peut être ajouté si nécessaire

    return this.periodicScheduleRepository.save(schedule);
  }

  /**
   * Activer un programme (CONFIRMED → ACTIVE)
   */
  async activate(
    id: number,
    userId: number,
    membership: StaffMembership,
  ): Promise<PeriodicSchedule> {
    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_UPDATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent activer un programme',
      );
    }

    const schedule = await this.findOne(id, userId, membership);

    // ✅ SÉCURITÉ: Seul le créateur peut modifier son programme
    if (schedule.createdByMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les programmes que vous avez créés',
      );
    }

    if (!schedule.canBeActivated()) {
      throw new BadRequestException('Ce programme ne peut pas être activé');
    }

    schedule.status = ScheduleStatus.ACTIVE;

    return this.periodicScheduleRepository.save(schedule);
  }

  /**
   * Annuler un programme
   */
  async cancel(
    id: number,
    userId: number,
    membership: StaffMembership,
  ): Promise<PeriodicSchedule> {
    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_UPDATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent annuler un programme',
      );
    }

    const schedule = await this.findOne(id, userId, membership);

    // ✅ SÉCURITÉ: Seul le créateur peut modifier son programme
    if (schedule.createdByMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez modifier que les programmes que vous avez créés',
      );
    }

    if (!schedule.canBeCancelled()) {
      throw new BadRequestException('Ce programme ne peut pas être annulé');
    }

    schedule.status = ScheduleStatus.CANCELLED;

    return this.periodicScheduleRepository.save(schedule);
  }

  /**
   * Supprimer un programme
   * ⚠️ Interdit si CONFIRMED ou ACTIVE
   */
  async delete(
    id: number,
    userId: number,
    membership: StaffMembership,
  ): Promise<void> {
    const hasAdminRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => r.role === StaffRole.ADMIN_HOPITAL);
    if (!hasAdminRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs hospitaliers peuvent supprimer un programme',
      );
    }

    const schedule = await this.findOne(id, userId, membership);

    // ✅ SÉCURITÉ: Seul le créateur peut supprimer son programme
    if (schedule.createdByMembershipId !== membership.id) {
      throw new ForbiddenException(
        'Vous ne pouvez supprimer que les programmes que vous avez créés',
      );
    }

    // ✅ VALIDATION: Ne peut être supprimé que si DRAFT ou CANCELLED
    if (
      schedule.status === ScheduleStatus.CONFIRMED ||
      schedule.status === ScheduleStatus.ACTIVE
    ) {
      throw new BadRequestException(
        'Un programme confirmé ou actif ne peut pas être supprimé',
      );
    }

    await this.periodicScheduleRepository.remove(schedule);
  }

  // ========================================
  // MÉTHODES UTILITAIRES PRIVÉES
  // ========================================

  /**
   * Valider qu'un membership appartient à la même structure (tenant)
   */
  private async validateMembershipBelongsToStructure(
    staffMembershipId: string,
    structureId: string,
  ): Promise<void> {
    const m = await this.membershipRepository.findOne({
      where: { id: staffMembershipId, structureId },
    });

    if (!m) {
      throw new ForbiddenException(
        "Ce staff n'appartient pas à votre établissement",
      );
    }
  }

  // ========================================
  // GESTION DES ROULEMENTS (ROTATION PATTERNS)
  // ========================================

  /**
   * Créer un modèle de roulement
   */
  async createRotationPattern(
    dto: CreateRotationPatternDto,
    userId: number,
    membership: StaffMembership,
  ): Promise<RotationPattern> {
    await this.subscriptionLimitsService.requireScheduleAccess(userId);

    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_UPDATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent créer des modèles de roulement',
      );
    }

    // Si periodicScheduleId est fourni, valider qu'il existe et appartient au tenant
    if (dto.periodicScheduleId) {
      const schedule = await this.findOne(
        dto.periodicScheduleId,
        userId,
        membership,
      );
      if (!schedule) {
        throw new NotFoundException('Programme non trouvé');
      }
    }

    // ✅ Sécurité: valider toutes les références membership (anti cross-tenant)
    if (dto.slots) {
      for (const s of dto.slots) {
        await this.validateMembershipBelongsToStructure(
          s.supervisorMembershipId,
          membership.structureId,
        );
        if (s.collaboratorMembershipIds) {
          for (const cId of s.collaboratorMembershipIds) {
            await this.validateMembershipBelongsToStructure(
              cId,
              membership.structureId,
            );
          }
        }
      }
    }
    if (dto.blocs) {
      for (const b of dto.blocs) {
        await this.validateMembershipBelongsToStructure(
          b.supervisorMembershipId,
          membership.structureId,
        );
        if (b.collaborators) {
          for (const c of b.collaborators) {
            await this.validateMembershipBelongsToStructure(
              c.staffMembershipId,
              membership.structureId,
            );
          }
        }
      }
    }

    const pattern = this.rotationPatternRepository.create({
      periodicScheduleId: dto.periodicScheduleId,
      name: dto.name,
      patternType: dto.patternType,
      slots: dto.slots,
      blocs: dto.blocs,
      notes: dto.notes,
    });

    return this.rotationPatternRepository.save(pattern);
  }

  /**
   * Appliquer un modèle de roulement à un programme
   * Génère les assignations pour tous les jours de la période selon le pattern
   */
  async applyRotationPattern(
    scheduleId: number,
    patternId: number,
    userId: number,
    membership: StaffMembership,
  ): Promise<PeriodicDailyAssignment[]> {
    const hasAuthorizedRole =
      Array.isArray(membership.roles) &&
      membership.roles.some((r) => SCHEDULE_UPDATE_ROLES.includes(r.role));
    if (!hasAuthorizedRole) {
      throw new ForbiddenException(
        'Seuls les administrateurs, médecins directeurs, chefs de service et infirmiers chefs peuvent appliquer des modèles de roulement',
      );
    }

    // Récupérer le programme
    const schedule = await this.findOne(scheduleId, userId, membership);
    if (!schedule) {
      throw new NotFoundException('Programme non trouvé');
    }

    // Valider que le programme est en DRAFT
    if (schedule.status !== ScheduleStatus.DRAFT) {
      throw new BadRequestException(
        'Le programme doit être en brouillon pour appliquer un modèle de roulement',
      );
    }

    // Récupérer le pattern
    const pattern = await this.rotationPatternRepository.findOne({
      where: { id: patternId },
    });
    if (!pattern) {
      throw new NotFoundException('Modèle de roulement non trouvé');
    }

    // Générer les jours de la période
    const daysList: Date[] = [];
    const currentDate = new Date(schedule.startDate);
    const endDate = new Date(schedule.endDate);
    while (currentDate <= endDate) {
      daysList.push(new Date(currentDate));
      currentDate.setDate(currentDate.getDate() + 1);
    }

    const createdAssignments: PeriodicDailyAssignment[] = [];

    // Appliquer le pattern à chaque jour
    for (const day of daysList) {
      const dayOfWeek = day.getDay(); // 0 = Dimanche, 1 = Lundi, ..., 6 = Samedi

      // Vérifier si une assignation existe déjà pour ce jour
      let dailyAssignment = await this.dailyAssignmentRepository.findOne({
        where: {
          periodicScheduleId: scheduleId,
          date: day,
        },
      });

      if (!dailyAssignment) {
        dailyAssignment = this.dailyAssignmentRepository.create({
          periodicScheduleId: scheduleId,
          date: day,
        });
        await this.dailyAssignmentRepository.save(dailyAssignment);
      } else {
        // Supprimer les créneaux et blocs existants
        await this.scheduleSlotRepository.delete({
          dailyAssignmentId: dailyAssignment.id,
        });
        await this.blocAssignmentRepository.delete({
          dailyAssignmentId: dailyAssignment.id,
        });
      }

      // Appliquer les slots du pattern (pour PERMANENCE)
      if (pattern.slots && schedule.type === ScheduleType.PERMANENCE) {
        for (const patternSlot of pattern.slots) {
          if (patternSlot.dayOfWeek === dayOfWeek) {
            await this.validateMembershipBelongsToStructure(
              patternSlot.supervisorMembershipId,
              membership.structureId,
            );

            // Créer le créneau
            const slot = this.scheduleSlotRepository.create({
              dailyAssignmentId: dailyAssignment.id,
              code: patternSlot.slotCode,
              supervisorMembershipId: patternSlot.supervisorMembershipId,
            });
            const savedSlot = await this.scheduleSlotRepository.save(slot);

            // Créer les assignations de collaborateurs
            if (
              patternSlot.collaboratorMembershipIds &&
              patternSlot.collaboratorMembershipIds.length > 0
            ) {
              for (const collaboratorId of patternSlot.collaboratorMembershipIds) {
                await this.validateMembershipBelongsToStructure(
                  collaboratorId,
                  membership.structureId,
                );
                const staffAssignment =
                  this.slotStaffAssignmentRepository.create({
                    slotId: savedSlot.id,
                    staffMembershipId: collaboratorId,
                  });
                await this.slotStaffAssignmentRepository.save(staffAssignment);
              }
            }
          }
        }
      }

      // Appliquer les blocs du pattern (pour BLOC_OPERATOIRE)
      if (pattern.blocs && schedule.type === ScheduleType.BLOC_OPERATOIRE) {
        for (const patternBloc of pattern.blocs) {
          if (patternBloc.dayOfWeek === dayOfWeek) {
            await this.validateMembershipBelongsToStructure(
              patternBloc.supervisorMembershipId,
              membership.structureId,
            );

            // Créer le bloc
            const bloc = this.blocAssignmentRepository.create({
              dailyAssignmentId: dailyAssignment.id,
              blocNumber: patternBloc.blocNumber,
              supervisorMembershipId: patternBloc.supervisorMembershipId,
            });
            const savedBloc = await this.blocAssignmentRepository.save(bloc);

            // Créer les assignations de collaborateurs
            if (
              patternBloc.collaborators &&
              patternBloc.collaborators.length > 0
            ) {
              for (const collaborator of patternBloc.collaborators) {
                await this.validateMembershipBelongsToStructure(
                  collaborator.staffMembershipId,
                  membership.structureId,
                );
                const staffAssignment =
                  this.blocStaffAssignmentRepository.create({
                    blocAssignmentId: savedBloc.id,
                    staffMembershipId: collaborator.staffMembershipId,
                    scheduleRole: collaborator.scheduleRole,
                  });
                await this.blocStaffAssignmentRepository.save(staffAssignment);
              }
            }
          }
        }
      }

      // Recharger l'assignation avec toutes les relations
      const reloadedAssignment = await this.dailyAssignmentRepository.findOne({
        where: { id: dailyAssignment.id },
        relations: [
          'slots',
          'slots.supervisorMembership',
          'slots.staffAssignments',
          'slots.staffAssignments.staffMembership',
          'blocAssignments',
          'blocAssignments.supervisorMembership',
          'blocAssignments.staffAssignments',
          'blocAssignments.staffAssignments.staffMembership',
        ],
      });

      if (reloadedAssignment) {
        createdAssignments.push(reloadedAssignment);
      }
    }

    return createdAssignments;
  }

  /**
   * Récupérer les modèles de roulement d'un programme
   */
  async getRotationPatterns(
    scheduleId: number,
    userId: number,
    membership?: StaffMembership,
  ): Promise<RotationPattern[]> {
    // ✅ Sécurité tenant: le programme doit appartenir à userId
    const schedule = await this.findOne(scheduleId, userId, membership);
    if (!schedule) {
      throw new NotFoundException('Programme non trouvé');
    }
    return this.rotationPatternRepository.find({
      where: { periodicScheduleId: scheduleId },
      order: { createdAt: 'DESC' },
    });
  }
}
