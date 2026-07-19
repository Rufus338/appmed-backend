import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, MoreThan, Repository } from 'typeorm';
import { User, UserRole, ApprovalStatus } from '../../user/user.entity';
import { Identity } from '../../auth/entities/identity.entity';
import {
  StaffMembership,
  MembershipStatus,
} from '../../staff/entities/staff-membership.entity';
import { MembershipRole } from '../../staff/entities/membership-role.entity';
import { AuthAccount } from '../../auth/entities/auth-account.entity';
import {
  AuditLog,
  AuditAction,
  AuditResourceType,
} from '../../audit/audit.entity';
import { Consultation } from '../../consultation/consultation.entity';
import { Patient } from '../../patient/patient.entity';
import { Examen } from '../../examens/examens.entity';
import { Ordonnance } from '../../ordonnance/ordonnance.entity';
import { Hospitalization } from '../../hospitalization/hospitalization.entity';
import { ActeChirurgical } from '../../acte-chirurgical/acte-chirurgical.entity';
import { Facture } from '../../facturation/facture.entity';
import { Paiement } from '../../facturation/paiement.entity';
import {
  Subscription,
  PlanType,
  SubscriptionBillingCycle,
  SubscriptionModulesEnabled,
  SubscriptionPaymentProvider,
  SubscriptionStatus,
  getDefaultSubscriptionModulesEnabled,
  normalizeSubscriptionModulesEnabled,
} from '../../subscription/subscription.entity';
import { SubscriptionIaQuota } from '../../subscription/subscription-ia-quota.entity';
import {
  BusinessMetric,
  BusinessMetricEvent,
} from '../../subscription/business-metric.entity';
import {
  applyPlanConfig,
  ensureSubscriptionDefaults,
  getBillingDaysForCycle,
  normalizeBillingCycle,
  resolvePlanType,
  getPlanConfig,
} from '../../subscription/subscription-plan.config';
import {
  SubscriptionPlan,
  PlanName,
} from '../../subscription/subscription-plan.entity';
import { SubscriptionService } from '../../subscription/subscription.service';
import { QuotaService } from '../../quota/services/quota.service';
import { Inject, forwardRef, Optional as NestOptional } from '@nestjs/common';
import { NotificationService } from '../../notification/notification.service';
import {
  NotificationType,
  NotificationPriority,
} from '../../notification/notification.entity';
import { EmailService } from '../../email/email.service';
import { QuotaUsage } from '../../quota/entities/quota-usage.entity';
import { QuotaUsage as SubscriptionQuotaUsage } from '../../subscription/quota-usage.entity';
import { QuotaModuleType } from '../../quota/quota.types';
import { TrackingService } from '../../subscription/tracking.service';
import { QuotaExtensionService } from '../../subscription/services/quota-extension.service';

type OwnerQuery = {
  type?: 'all' | 'user' | 'staff';
  status?: 'all' | 'active' | 'blocked' | 'suspended';
  search?: string;
  page?: number;
  limit?: number;
};

type SubscriptionStatusInput =
  | 'active'
  | 'canceled'
  | 'past_due'
  | 'unpaid'
  | 'trialing'
  | 'incomplete'
  | 'incomplete_expired';

@Injectable()
export class OwnerControlService {
  private readonly logger = new Logger(OwnerControlService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(Identity)
    private readonly identityRepository: Repository<Identity>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(MembershipRole)
    private readonly roleRepository: Repository<MembershipRole>,
    @InjectRepository(AuthAccount)
    private readonly authAccountRepository: Repository<AuthAccount>,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(Consultation)
    private readonly consultationRepository: Repository<Consultation>,
    @InjectRepository(Patient)
    private readonly patientRepository: Repository<Patient>,
    @InjectRepository(Examen)
    private readonly examenRepository: Repository<Examen>,
    @InjectRepository(Ordonnance)
    private readonly ordonnanceRepository: Repository<Ordonnance>,
    @InjectRepository(Hospitalization)
    private readonly hospitalizationRepository: Repository<Hospitalization>,
    @InjectRepository(ActeChirurgical)
    private readonly acteChirurgicalRepository: Repository<ActeChirurgical>,
    @InjectRepository(Facture)
    private readonly factureRepository: Repository<Facture>,
    @InjectRepository(Paiement)
    private readonly paiementRepository: Repository<Paiement>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(SubscriptionIaQuota)
    private readonly subscriptionIaQuotaRepository: Repository<SubscriptionIaQuota>,
    @InjectRepository(QuotaUsage)
    private readonly quotaUsageRepository: Repository<QuotaUsage>,
    @InjectRepository(SubscriptionQuotaUsage)
    private readonly subscriptionQuotaUsageRepository: Repository<SubscriptionQuotaUsage>,
    @InjectRepository(BusinessMetric)
    private readonly businessMetricRepository: Repository<BusinessMetric>,
    @InjectRepository(SubscriptionPlan)
    private readonly subscriptionPlanRepository: Repository<SubscriptionPlan>,
    private readonly quotaService: QuotaService,
    private readonly trackingService: TrackingService,
    private readonly subscriptionService: SubscriptionService,
    private readonly quotaExtensionService: QuotaExtensionService,
    @NestOptional()
    @Inject(forwardRef(() => NotificationService))
    private readonly notificationService?: NotificationService,
    @NestOptional()
    @Inject(forwardRef(() => EmailService))
    private readonly emailService?: EmailService,
  ) {}

  assertOwnerAccess(user: any): void {
    const isUserToken = user?.type === 'user';
    const isAdminUserRole = String(user?.role || '').toLowerCase() === 'admin';

    if (!isUserToken || !isAdminUserRole) {
      throw new ForbiddenException(
        'Accès refusé: réservé au propriétaire global (compte user admin).',
      );
    }
  }

  async getOverview() {
    const now = new Date();
    const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const periodMonth = now.toISOString().slice(0, 7);

    const [
      totalUsers,
      activeUsers,
      blockedUsers,
      trialingUsers,
      totalIdentities,
      totalMemberships,
      activeMemberships,
      suspendedMemberships,
      totalRoles,
      lockedAuthAccounts,
      auditEvents24h,
      auditFailures24h,
      accessDenied24h,
      tenantUsers,
    ] = await Promise.all([
      this.userRepository.count(),
      this.userRepository.count({
        where: { isActive: true, isDeleted: false },
      }),
      this.userRepository.count({
        where: [{ isActive: false }, { isDeleted: true }],
      }),
      this.subscriptionRepository.count({
        where: { status: SubscriptionStatus.TRIALING },
      }),
      this.identityRepository.count(),
      this.membershipRepository.count(),
      this.membershipRepository.count({
        where: { status: MembershipStatus.ACTIVE },
      }),
      this.membershipRepository.count({
        where: { status: MembershipStatus.SUSPENDED },
      }),
      this.roleRepository.count(),
      this.authAccountRepository.count({
        where: { lockedUntil: MoreThan(now) },
      }),
      this.auditLogRepository.count({
        where: { createdAt: MoreThan(last24h) },
      }),
      this.auditLogRepository.count({
        where: { createdAt: MoreThan(last24h), success: false },
      }),
      this.auditLogRepository.count({
        where: {
          createdAt: MoreThan(last24h),
          action: AuditAction.ACCESS_DENIED,
        },
      }),
      this.userRepository.find({
        where: { role: UserRole.USER },
        select: ['id'],
      }),
    ]);

    const tenantUserIds = tenantUsers
      .map((user: User) => user.id)
      .filter((id: number | null | undefined): id is number =>
        Number.isFinite(id),
      );

    const overviewQuotaUsages = tenantUserIds.length
      ? await this.quotaUsageRepository.find({
          where: {
            userId: In(tenantUserIds),
            module: In([
              QuotaModuleType.STAFF,
              QuotaModuleType.PATIENTS,
              QuotaModuleType.CONSULTATIONS,
            ]),
            periodMonth,
          },
        })
      : [];

    const totalUsageByModule = overviewQuotaUsages.reduce(
      (
        acc: Record<
          | QuotaModuleType.STAFF
          | QuotaModuleType.PATIENTS
          | QuotaModuleType.CONSULTATIONS,
          number
        >,
        usage: QuotaUsage,
      ) => {
        const key = usage.module as keyof typeof acc;
        acc[key] = (acc[key] || 0) + Number(usage.usedCount || 0);
        return acc;
      },
      {
        [QuotaModuleType.STAFF]: 0,
        [QuotaModuleType.PATIENTS]: 0,
        [QuotaModuleType.CONSULTATIONS]: 0,
      } as Record<
        | QuotaModuleType.STAFF
        | QuotaModuleType.PATIENTS
        | QuotaModuleType.CONSULTATIONS,
        number
      >,
    );

    return {
      cards: {
        totalUsers,
        activeUsers,
        blockedUsers,
        trialing: trialingUsers,
        totalStaffIdentities: totalIdentities,
        totalMemberships,
        activeMemberships,
        suspendedMemberships,
        totalRoles,
        lockedAuthAccounts,
        auditEvents24h,
        auditFailures24h,
        accessDenied24h,
      },
      usage: {
        staff: this.buildLimitMetric(
          null,
          totalUsageByModule[QuotaModuleType.STAFF],
          80,
        ),
        patients: this.buildLimitMetric(
          null,
          totalUsageByModule[QuotaModuleType.PATIENTS],
          80,
        ),
        consultations: this.buildLimitMetric(
          null,
          totalUsageByModule[QuotaModuleType.CONSULTATIONS],
          80,
        ),
      },
      generatedAt: now.toISOString(),
    };
  }

  async listAccounts(query: OwnerQuery) {
    const page = Math.max(Number(query.page || 1), 1);
    const limit = Math.min(Math.max(Number(query.limit || 25), 1), 100);
    const type = query.type || 'all';

    const userAccounts =
      type === 'all' || type === 'user'
        ? await this.listUserAccounts(query)
        : [];
    const staffAccounts =
      type === 'all' || type === 'staff'
        ? await this.listStaffAccounts(query)
        : [];

    const merged = [...userAccounts, ...staffAccounts].sort((a, b) => {
      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();
      return bTime - aTime;
    });

    const total = merged.length;
    const start = (page - 1) * limit;

    return {
      items: merged.slice(start, start + limit),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getActivity(params: {
    from?: string;
    to?: string;
    limit?: number;
    success?: string;
  }) {
    const now = new Date();
    const fromDate = params.from
      ? new Date(params.from)
      : new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const toDate = params.to ? new Date(params.to) : now;
    const limit = Math.min(Math.max(Number(params.limit || 100), 1), 300);

    const where: any = {
      createdAt: Between(fromDate, toDate),
    };

    if (params.success === 'true') where.success = true;
    if (params.success === 'false') where.success = false;

    const logs = await this.auditLogRepository.find({
      where,
      order: { createdAt: 'DESC' },
      take: limit,
    });

    return {
      items: logs.map((log: AuditLog) => ({
        id: log.id,
        createdAt: log.createdAt,
        actorType: log.membershipId ? 'staff' : log.userId ? 'user' : 'system',
        actorId: log.membershipId || log.userId || null,
        action: log.action,
        resourceType: log.resourceType,
        endpoint: log.endpoint,
        httpMethod: log.httpMethod,
        success: log.success,
        errorMessage: log.errorMessage,
        ipAddress: log.ipAddress,
        responseTime: log.responseTime,
      })),
      total: logs.length,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
    };
  }

  async getBlockers() {
    const now = new Date();

    const [
      blockedUsers,
      lockedAuthAccounts,
      suspendedMemberships,
      failedAudits,
    ] = await Promise.all([
      this.userRepository.find({
        where: [{ isActive: false }, { isDeleted: true }],
        order: { updatedAt: 'DESC' },
        take: 100,
      }),
      this.authAccountRepository.find({
        where: { lockedUntil: MoreThan(now) },
        relations: ['identity'],
        order: { lockedUntil: 'DESC' },
        take: 100,
      }),
      this.membershipRepository.find({
        where: { status: MembershipStatus.SUSPENDED },
        relations: ['identity', 'roles'],
        order: { updatedAt: 'DESC' },
        take: 100,
      }),
      this.auditLogRepository.find({
        where: {
          success: false,
          createdAt: MoreThan(new Date(now.getTime() - 24 * 60 * 60 * 1000)),
        },
        order: { createdAt: 'DESC' },
        take: 100,
      }),
    ]);

    return {
      summary: {
        blockedUsers: blockedUsers.length,
        lockedAuthAccounts: lockedAuthAccounts.length,
        suspendedMemberships: suspendedMemberships.length,
        failedAudits24h: failedAudits.length,
      },
      blockedUsers: blockedUsers.map((u: User) => ({
        id: u.id,
        publicId: u.publicId,
        email: u.email,
        username: u.username,
        legalName: u.legalName,
        isActive: u.isActive,
        isDeleted: u.isDeleted,
        updatedAt: u.updatedAt,
      })),
      lockedAuthAccounts: lockedAuthAccounts.map((a: any) => ({
        id: a.id,
        email: a.email,
        lockedUntil: a.lockedUntil,
        failedAttempts: a.failedAttempts,
        identityId: a.identityId,
        fullName: a.identity?.fullName,
      })),
      suspendedMemberships: suspendedMemberships.map((m: any) => ({
        id: m.id,
        identityId: m.identityId,
        fullName: m.identity?.fullName,
        structureId: m.structureId,
        status: m.status,
        departmentId: m.departmentId,
        roles: (m.roles || []).map((r: MembershipRole) => r.role),
        terminationReason: m.terminationReason,
        updatedAt: m.updatedAt,
      })),
      failedAudits: failedAudits.map((a: AuditLog) => ({
        id: a.id,
        createdAt: a.createdAt,
        action: a.action,
        endpoint: a.endpoint,
        errorMessage: a.errorMessage,
        membershipId: a.membershipId,
        userId: a.userId,
      })),
    };
  }

  /**
   * ✅ NOUVELLE MÉTHODE: Afficher toutes les structures avec leurs données
   */
  async getStructures(params: {
    status?: 'all' | 'active' | 'deleted' | 'pending_approval' | 'approved' | 'rejected';
    search?: string;
    page?: number;
    limit?: number;
    includeAdmins?: boolean;
  }) {
    const page = Math.max(Number(params.page || 1), 1);
    const limit = Math.min(Math.max(Number(params.limit || 50), 1), 200);
    const status = params.status || 'all';
    const search = params.search || '';

    // Par défaut on expose les structures (tenants), mais la page Utilisateurs
    // peut demander explicitement d'inclure aussi les comptes admin/user owner.
    let query = this.userRepository.createQueryBuilder('u').where('1 = 1');

    if (!params.includeAdmins) {
      query = query.andWhere('u.role = :role', { role: UserRole.USER });
    }

    // Filtrer par statut
    if (status === 'active') {
      query = query.andWhere(
        'u.isDeleted = :isDeleted AND u.isActive = :isActive',
        {
          isDeleted: false,
          isActive: true,
        },
      );
    } else if (status === 'deleted') {
      query = query.andWhere('u.isDeleted = :isDeleted', { isDeleted: true });
    } else if (status === 'pending_approval') {
      query = query.andWhere('u.approvalStatus = :approvalStatus', { approvalStatus: ApprovalStatus.PENDING_APPROVAL });
    } else if (status === 'approved') {
      query = query.andWhere('u.approvalStatus = :approvalStatus', { approvalStatus: ApprovalStatus.APPROVED });
    } else if (status === 'rejected') {
      query = query.andWhere('u.approvalStatus = :approvalStatus', { approvalStatus: ApprovalStatus.REJECTED });
    }

    // Filtrer par recherche
    if (search) {
      query = query.andWhere(
        '(u.legalName ILIKE :search OR u.name ILIKE :search OR u.email ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    // Compter le total
    const total = await query.getCount();

    // Paginer
    const structures = await query
      .orderBy('u.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    const structureIds: number[] = structures
      .map((structure: User) => structure.id)
      .filter((id: number | null | undefined): id is number =>
        Number.isFinite(id),
      );
    const subscriptions = structureIds.length
      ? await this.subscriptionRepository.find({
          where: { userId: In(structureIds) },
          order: { updatedAt: 'DESC' },
        })
      : [];
    const subscriptionByUserId = new Map<number, Subscription>();
    for (const subscription of subscriptions) {
      if (!subscriptionByUserId.has(subscription.userId)) {
        ensureSubscriptionDefaults(subscription);
        subscriptionByUserId.set(subscription.userId, subscription);
      }
    }

    const normalizedSubscriptionEntries = await Promise.all(
      structures.map(async (structure: User) => {
        const existingSubscription =
          subscriptionByUserId.get(structure.id) || null;

        if (existingSubscription) {
          return [
            structure.id,
            await this.subscriptionService.getNormalizedSubscriptionForUser(
              structure.id,
              existingSubscription,
            ),
          ] as const;
        }

        if (!params.includeAdmins || structure.role === UserRole.USER) {
          return [
            structure.id,
            await this.subscriptionService.getNormalizedSubscriptionForUser(
              structure.id,
              null,
            ),
          ] as const;
        }

        return [structure.id, null] as const;
      }),
    );
    const normalizedSubscriptionByUserId = new Map<number, Subscription | null>(
      normalizedSubscriptionEntries,
    );

    const now = new Date();
    const periodMonth = now.toISOString().slice(0, 7);
    const fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
    const toDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    toDate.setMilliseconds(-1);
    const structurePublicIds = structures
      .map((structure: User) => structure.publicId)
      .filter((value: string | null | undefined): value is string =>
        Boolean(value),
      );

    const [
      activeStaffByStructure,
      patientsByStructure,
      consultationsByStructure,
      activeHospitalizationsByStructure,
      surgeriesByStructure,
      ordonnancesByStructure,
      examensByStructure,
      quotaUsages,
    ] = structureIds.length
      ? await Promise.all([
          this.getActiveStaffCountByStructure(structurePublicIds),
          this.getGroupedCountByPropNoDate(
            this.patientRepository,
            'p',
            'user',
            structureIds,
          ),
          this.getGroupedCountByProp(
            this.consultationRepository,
            'c',
            'userId',
            'createdAt',
            fromDate,
            toDate,
            structureIds,
          ),
          this.getActiveHospitalizationCountByStructure(structureIds),
          this.getGroupedCountByProp(
            this.acteChirurgicalRepository,
            'a',
            'user',
            'createdAt',
            fromDate,
            toDate,
            structureIds,
          ),
          this.getGroupedCountByProp(
            this.ordonnanceRepository,
            'o',
            'userId',
            'createdAt',
            fromDate,
            toDate,
            structureIds,
          ),
          this.getGroupedCountByProp(
            this.examenRepository,
            'e',
            'userId',
            'createdAt',
            fromDate,
            toDate,
            structureIds,
          ),
          this.quotaUsageRepository.find({
            where: {
              userId: In(structureIds),
              module: In([
                QuotaModuleType.STAFF,
                QuotaModuleType.PATIENTS,
                QuotaModuleType.CONSULTATIONS,
                QuotaModuleType.HOSPITALIZATIONS,
                QuotaModuleType.IA_CONSULTATIONS,
                QuotaModuleType.IA_FOLLOWUPS,
              ]),
              periodMonth,
            },
          }),
        ])
      : [
          new Map(),
          new Map(),
          new Map(),
          new Map(),
          new Map(),
          new Map(),
          new Map(),
          [] as QuotaUsage[],
        ];

    const quotaUsageIndex = this.buildQuotaUsageIndex(quotaUsages);

    // Charger les données agrégées pour chaque structure
    const items = await Promise.all(
      structures.map(async (structure: User) => {
        const subscription =
          normalizedSubscriptionByUserId.get(structure.id) || null;
        const key = String(structure.id);

        const patientsQuotaUsed = this.getQuotaUsageCount(
          quotaUsageIndex,
          structure.id,
          QuotaModuleType.PATIENTS,
        );
        const staffQuotaUsed = this.getQuotaUsageCount(
          quotaUsageIndex,
          structure.id,
          QuotaModuleType.STAFF,
        );
        const consultationsQuotaUsed = this.getQuotaUsageCount(
          quotaUsageIndex,
          structure.id,
          QuotaModuleType.CONSULTATIONS,
        );
        const hospitalizationsQuotaUsed = this.getQuotaUsageCount(
          quotaUsageIndex,
          structure.id,
          QuotaModuleType.HOSPITALIZATIONS,
        );
        const iaConsultationsUsed = this.getQuotaUsageCount(
          quotaUsageIndex,
          structure.id,
          QuotaModuleType.IA_CONSULTATIONS,
        );
        const iaFollowupsUsed = this.getQuotaUsageCount(
          quotaUsageIndex,
          structure.id,
          QuotaModuleType.IA_FOLLOWUPS,
        );

        const totalPatients = patientsByStructure.get(key) || 0;
        const totalConsultations = consultationsByStructure.get(key) || 0;
        const activeHospitalizations =
          activeHospitalizationsByStructure.get(key) || 0;
        const totalSurgeries = surgeriesByStructure.get(key) || 0;
        const totalOrdonnances = ordonnancesByStructure.get(key) || 0;
        const totalExamens = examensByStructure.get(key) || 0;
        const totalStaff = structure.publicId
          ? activeStaffByStructure.get(structure.publicId) || 0
          : 0;

        const subSummary = this.buildOwnerSubscriptionSummary(subscription);
        const limits = subSummary.limits || ({} as any);

        const usage = {
          patients: this.buildLimitMetric(
            limits.maxPatients,
            patientsQuotaUsed,
            80,
          ),
          consultations: this.buildLimitMetric(
            limits.maxMonthlyConsultations,
            consultationsQuotaUsed,
            80,
          ),
          hospitalizations: this.buildLimitMetric(
            limits.maxActiveHospitalizations,
            hospitalizationsQuotaUsed,
            80,
          ),
          surgeries: this.buildLimitMetric(
            limits.maxMonthlySurgeries,
            totalSurgeries,
            80,
          ),
          ordonnances: this.buildLimitMetric(undefined, totalOrdonnances, 80),
          examens: this.buildLimitMetric(undefined, totalExamens, 80),
          staff: this.buildLimitMetric(limits.maxStaff, staffQuotaUsed, 80),
          iaConsultations: this.buildLimitMetric(
            limits.maxMonthlyIaConsultations ?? limits.iaConsultations,
            iaConsultationsUsed,
            80,
          ),
          iaFollowups: this.buildLimitMetric(
            limits.maxMonthlyIaFollowups ?? limits.iaFollowups,
            iaFollowupsUsed,
            80,
          ),
        };

        return {
          id: structure.id,
          publicId: structure.publicId,
          name: structure.legalName || structure.name,
          email: structure.email,
          role: structure.role,
          city: structure.city,
          country: structure.country,
          structureType: structure.structureType,
          isActive: structure.isActive,
          isDeleted: structure.isDeleted,
          approvalStatus: structure.approvalStatus,
          approvedBy: structure.approvedBy ?? null,
          approvedAt: structure.approvedAt ?? null,
          rejectionReason: structure.rejectionReason ?? null,
          totalPatients,
          totalConsultations,
          activeStaffCount: totalStaff,
          usage,
          quotaUsage: usage,
          subscription: subSummary,
          createdAt: structure.createdAt,
          updatedAt: structure.updatedAt,
        };
      }),
    );

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getDailyOverview(days: number = 30) {
    const safeDays = Math.min(Math.max(Number(days || 30), 1), 90);
    const { fromDate, toDate } = this.resolveDateRange(
      undefined,
      undefined,
      safeDays,
    );
    const buckets = this.createDailyBuckets(fromDate, toDate);

    const [
      consultationsByDay,
      patientsByDay,
      examensByDay,
      ordonnancesByDay,
      hospitalizationsByDay,
      surgeriesByDay,
      facturesByDay,
      paiementsByDay,
      paiementsAmountByDay,
    ] = await Promise.all([
      this.getDailyCountMap(
        this.consultationRepository,
        'c',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.patientRepository,
        'p',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.examenRepository,
        'e',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.ordonnanceRepository,
        'o',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.hospitalizationRepository,
        'h',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.acteChirurgicalRepository,
        'a',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.factureRepository,
        'f',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyCountMap(
        this.paiementRepository,
        'pa',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getDailyAmountMap(
        this.paiementRepository,
        'pa',
        'createdAt',
        ['montantEnFC', 'montant'],
        fromDate,
        toDate,
      ),
    ]);

    const items = buckets.map((day) => ({
      day,
      consultations: consultationsByDay.get(day) || 0,
      patients: patientsByDay.get(day) || 0,
      examens: examensByDay.get(day) || 0,
      ordonnances: ordonnancesByDay.get(day) || 0,
      hospitalizations: hospitalizationsByDay.get(day) || 0,
      surgeries: surgeriesByDay.get(day) || 0,
      factures: facturesByDay.get(day) || 0,
      paiementsCount: paiementsByDay.get(day) || 0,
      paiementsAmount: paiementsAmountByDay.get(day) || 0,
    }));

    const totals = items.reduce(
      (acc, row) => {
        acc.consultations += row.consultations;
        acc.patients += row.patients;
        acc.examens += row.examens;
        acc.ordonnances += row.ordonnances;
        acc.hospitalizations += row.hospitalizations;
        acc.surgeries += row.surgeries;
        acc.factures += row.factures;
        acc.paiementsCount += row.paiementsCount;
        acc.paiementsAmount += row.paiementsAmount;
        return acc;
      },
      {
        consultations: 0,
        patients: 0,
        examens: 0,
        ordonnances: 0,
        hospitalizations: 0,
        surgeries: 0,
        factures: 0,
        paiementsCount: 0,
        paiementsAmount: 0,
      },
    );

    return {
      items,
      totals,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      days: safeDays,
    };
  }

  async getAnalyticsByHospital(params: {
    from?: string;
    to?: string;
    limit?: number;
  }) {
    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      30,
    );
    const limit = Math.min(Math.max(Number(params.limit || 100), 1), 300);

    // ✅ Les structures = comptes user (role USER)
    const structures = await this.userRepository.find({
      order: { createdAt: 'DESC' },
      select: [
        'id',
        'publicId',
        'legalName',
        'name',
        'email',
        'city',
        'country',
        'role',
        'structureType',
        'isDeleted',
        'isActive',
      ],
    });

    const hospitalUsers = structures.filter(
      (u: any) => String(u.role || '').toLowerCase() === UserRole.USER,
    );

    if (hospitalUsers.length === 0) {
      return {
        items: [],
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        totalStructures: 0,
      };
    }

    const [
      consultations,
      patients,
      examens,
      ordonnances,
      hospitalizations,
      surgeries,
      factures,
      paiements,
      paiementsAmount,
    ] = await Promise.all([
      this.getGroupedCountByProp(
        this.consultationRepository,
        'c',
        'userId',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.patientRepository,
        'p',
        'user',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.examenRepository,
        'e',
        'userId',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.ordonnanceRepository,
        'o',
        'userId',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.hospitalizationRepository,
        'h',
        'user',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.acteChirurgicalRepository,
        'a',
        'user',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.factureRepository,
        'f',
        'userId',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedCountByProp(
        this.paiementRepository,
        'pa',
        'userId',
        'createdAt',
        fromDate,
        toDate,
      ),
      this.getGroupedAmountByProp(
        this.paiementRepository,
        'pa',
        'userId',
        ['montantEnFC', 'montant'],
        'createdAt',
        fromDate,
        toDate,
      ),
    ]);

    // ✅ Ne pas masquer les structures inactives/supprimées: on les renvoie avec leur statut
    const rows = hospitalUsers
      .map((structure: any) => {
        const key = String(structure.id);
        const consultationsCount = consultations.get(key) || 0;
        const patientsCount = patients.get(key) || 0;
        const examensCount = examens.get(key) || 0;
        const ordonnancesCount = ordonnances.get(key) || 0;
        const hospitalizationsCount = hospitalizations.get(key) || 0;
        const surgeriesCount = surgeries.get(key) || 0;
        const facturesCount = factures.get(key) || 0;
        const paiementsCount = paiements.get(key) || 0;
        const revenue = paiementsAmount.get(key) || 0;
        const activityScore =
          consultationsCount +
          patientsCount +
          examensCount +
          ordonnancesCount +
          hospitalizationsCount +
          surgeriesCount;

        return {
          structureId: structure.id,
          structurePublicId: structure.publicId,
          structureName:
            structure.legalName ||
            structure.name ||
            `Structure ${structure.id}`,
          city: structure.city,
          country: structure.country,
          structureType: structure.structureType,
          isActive: structure.isActive,
          isDeleted: structure.isDeleted,
          consultations: consultationsCount,
          patients: patientsCount,
          examens: examensCount,
          ordonnances: ordonnancesCount,
          hospitalizations: hospitalizationsCount,
          surgeries: surgeriesCount,
          factures: facturesCount,
          paiements: paiementsCount,
          revenue,
          activityScore,
        };
      })
      .sort((a: any, b: any) => b.activityScore - a.activityScore)
      .slice(0, limit);

    return {
      items: rows,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      totalStructures: hospitalUsers.length,
    };
  }

  async getAnalyticsByUser(params: {
    from?: string;
    to?: string;
    limit?: number;
  }) {
    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      30,
    );
    const limit = Math.min(Math.max(Number(params.limit || 100), 1), 300);

    const consultationAlias = 'c';
    const cCreatedAt = this.getDbColumn(
      this.consultationRepository,
      'createdAt',
    );
    const cCreator = this.getDbColumn(
      this.consultationRepository,
      'createdByMembershipId',
    );
    const cUser = this.getDbColumn(this.consultationRepository, 'userId');

    const consultationsByCreator = await this.consultationRepository
      .createQueryBuilder(consultationAlias)
      .select(`"${consultationAlias}"."${cCreator}"`, 'membershipId')
      .addSelect(`"${consultationAlias}"."${cUser}"`, 'structureId')
      .addSelect('COUNT(*)::int', 'consultations')
      .where(`"${consultationAlias}"."${cCreatedAt}" BETWEEN :from AND :to`, {
        from: fromDate,
        to: toDate,
      })
      .andWhere(`"${consultationAlias}"."${cCreator}" IS NOT NULL`)
      .groupBy(`"${consultationAlias}"."${cCreator}"`)
      .addGroupBy(`"${consultationAlias}"."${cUser}"`)
      .getRawMany<{
        membershipId: string;
        structureId: string;
        consultations: string;
      }>();

    const activityLogs = await this.auditLogRepository.find({
      where: {
        action: AuditAction.CREATE,
        createdAt: Between(fromDate, toDate),
      },
      order: { createdAt: 'DESC' },
      take: 3000,
    });

    const actorMap = new Map<
      string,
      {
        actorType: 'staff' | 'user';
        actorId: string;
        membershipId?: string;
        userId?: number;
        createsTotal: number;
        patients: number;
        consultations: number;
        examens: number;
        ordonnances: number;
      }
    >();

    for (const log of activityLogs) {
      const actorType = log.membershipId ? 'staff' : log.userId ? 'user' : null;
      if (!actorType) continue;
      const actorId =
        actorType === 'staff' ? String(log.membershipId) : String(log.userId);
      const key = `${actorType}:${actorId}`;
      const existing = actorMap.get(key) || {
        actorType,
        actorId,
        membershipId: log.membershipId,
        userId: log.userId,
        createsTotal: 0,
        patients: 0,
        consultations: 0,
        examens: 0,
        ordonnances: 0,
      };
      existing.createsTotal += 1;

      if (log.resourceType === AuditResourceType.PATIENT)
        existing.patients += 1;
      if (log.resourceType === AuditResourceType.CONSULTATION)
        existing.consultations += 1;
      if (log.resourceType === AuditResourceType.EXAMEN) existing.examens += 1;
      if (log.resourceType === AuditResourceType.ORDONNANCE)
        existing.ordonnances += 1;

      actorMap.set(key, existing);
    }

    for (const row of consultationsByCreator) {
      const key = `staff:${row.membershipId}`;
      const existing = actorMap.get(key) || {
        actorType: 'staff' as const,
        actorId: row.membershipId,
        membershipId: row.membershipId,
        userId: Number(row.structureId) || undefined,
        createsTotal: 0,
        patients: 0,
        consultations: 0,
        examens: 0,
        ordonnances: 0,
      };
      existing.consultations += Number(row.consultations || 0);
      existing.createsTotal += Number(row.consultations || 0);
      actorMap.set(key, existing);
    }

    const membershipIds = [
      ...new Set(
        [...actorMap.values()]
          .map((x) => x.membershipId)
          .filter(Boolean) as string[],
      ),
    ];
    const userIds = [
      ...new Set(
        [...actorMap.values()].map((x) => x.userId).filter(Boolean) as number[],
      ),
    ];

    const [memberships, users] = await Promise.all([
      membershipIds.length
        ? this.membershipRepository.find({
            where: membershipIds.map((id) => ({ id })),
            relations: ['identity'],
          })
        : Promise.resolve([]),
      userIds.length
        ? this.userRepository.find({
            where: userIds.map((id) => ({ id })),
            select: ['id', 'legalName', 'name', 'email'],
          })
        : Promise.resolve([]),
    ]);

    const membershipById = new Map<string, any>(
      memberships.map((m: any) => [m.id, m]),
    );
    const userById = new Map<number, User>(users.map((u: User) => [u.id, u]));

    const items = [...actorMap.values()]
      .map((row) => {
        const membership = row.membershipId
          ? (membershipById.get(row.membershipId) as any)
          : undefined;
        const ownerUser = row.userId ? userById.get(row.userId) : undefined;
        return {
          actorType: row.actorType,
          actorId: row.actorId,
          displayName:
            membership?.identity?.fullName ||
            ownerUser?.legalName ||
            ownerUser?.name ||
            ownerUser?.email ||
            row.actorId,
          email: membership?.identity?.email || ownerUser?.email || null,
          structureId: row.userId || null,
          structureName: ownerUser?.legalName || ownerUser?.name || null,
          createsTotal: row.createsTotal,
          patients: row.patients,
          consultations: row.consultations,
          examens: row.examens,
          ordonnances: row.ordonnances,
          score:
            row.consultations * 3 +
            row.patients * 3 +
            row.examens * 2 +
            row.ordonnances * 2 +
            row.createsTotal,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    return {
      items,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      totalActors: actorMap.size,
    };
  }

  async getBusinessAnalytics(days: number = 30) {
    const safeDays = Math.min(Math.max(Number(days || 30), 1), 90);
    const { fromDate, toDate } = this.resolveDateRange(
      undefined,
      undefined,
      safeDays,
    );
    const buckets = this.createDailyBuckets(fromDate, toDate);
    const now = new Date();
    const next7Days = this.addDays(now, 7);
    const next3Days = this.addDays(now, 3);

    const [
      activeUsers,
      activeSubscriptions,
      expiringSoon,
      expiringCritical,
      expiredSubscriptions,
      whatsappClicks,
      renewals,
      churnCount,
      renewalsByDay,
      churnByDay,
      whatsappByDay,
      usageByModule,
    ] = await Promise.all([
      this.userRepository.count({
        where: { isActive: true, isDeleted: false },
      }),
      this.subscriptionRepository.count({
        where: [
          { status: SubscriptionStatus.ACTIVE },
          { status: SubscriptionStatus.TRIALING },
        ],
      }),
      this.subscriptionRepository
        .createQueryBuilder('s')
        .where('s.planType != :freePlan', { freePlan: PlanType.FREE })
        .andWhere('s.currentPeriodEnd IS NOT NULL')
        .andWhere('s.currentPeriodEnd > :now', { now })
        .andWhere('s.currentPeriodEnd <= :next7Days', { next7Days })
        .getCount(),
      this.subscriptionRepository
        .createQueryBuilder('s')
        .where('s.planType != :freePlan', { freePlan: PlanType.FREE })
        .andWhere('s.currentPeriodEnd IS NOT NULL')
        .andWhere('s.currentPeriodEnd > :now', { now })
        .andWhere('s.currentPeriodEnd <= :next3Days', { next3Days })
        .getCount(),
      this.subscriptionRepository.count({
        where: { status: SubscriptionStatus.EXPIRED },
      }),
      this.businessMetricRepository.count({
        where: {
          event: BusinessMetricEvent.WHATSAPP_CLICK,
          createdAt: Between(fromDate, toDate),
        },
      }),
      this.businessMetricRepository.count({
        where: {
          event: BusinessMetricEvent.SUBSCRIPTION_RENEWED,
          createdAt: Between(fromDate, toDate),
        },
      }),
      this.businessMetricRepository.count({
        where: {
          event: BusinessMetricEvent.SUBSCRIPTION_EXPIRED,
          createdAt: Between(fromDate, toDate),
        },
      }),
      this.getBusinessMetricDailyMap(
        [BusinessMetricEvent.SUBSCRIPTION_RENEWED],
        fromDate,
        toDate,
      ),
      this.getBusinessMetricDailyMap(
        [BusinessMetricEvent.SUBSCRIPTION_EXPIRED],
        fromDate,
        toDate,
      ),
      this.getBusinessMetricDailyMap(
        [BusinessMetricEvent.WHATSAPP_CLICK],
        fromDate,
        toDate,
      ),
      this.getBusinessMetricModuleCounts(fromDate, toDate),
    ]);

    const renewalSeries = buckets.map((day) => ({
      day,
      value: renewalsByDay.get(day) || 0,
    }));
    const churnSeries = buckets.map((day) => ({
      day,
      value: churnByDay.get(day) || 0,
    }));
    const whatsappSeries = buckets.map((day) => ({
      day,
      value: whatsappByDay.get(day) || 0,
    }));

    const whatsappConversionRate =
      whatsappClicks > 0
        ? Number(((renewals / whatsappClicks) * 100).toFixed(1))
        : 0;
    const churnRate =
      activeSubscriptions > 0
        ? Number(((churnCount / activeSubscriptions) * 100).toFixed(1))
        : 0;

    return {
      summary: {
        activeUsers,
        activeSubscriptions,
        expiringSoon,
        expiringCritical,
        expiredSubscriptions,
        whatsappClicks,
        renewals,
        churnCount,
        whatsappConversionRate,
        churnRate,
      },
      series: {
        renewals: renewalSeries,
        churn: churnSeries,
        whatsapp: whatsappSeries,
        usageByModule,
      },
      period: {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        days: safeDays,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  async getBillingTenants(params: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(Number(params.page || 1), 1);
    const limit = Math.min(Math.max(Number(params.limit || 50), 1), 200);

    const userQb = this.userRepository
      .createQueryBuilder('u')
      .where('u.role = :role', { role: UserRole.USER })
      .orderBy('u.updatedAt', 'DESC');

    if (params.search) {
      userQb.andWhere(
        '(u.legalName ILIKE :search OR u.email ILIKE :search OR u.username ILIKE :search)',
        {
          search: `%${params.search}%`,
        },
      );
    }

    const [users, total] = await userQb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const userIds = users.map((u: User) => u.id);
    const subscriptions = userIds.length
      ? await this.subscriptionRepository.find({
          where: userIds.map((id: number) => ({ userId: id })),
          order: { updatedAt: 'DESC' },
        })
      : [];

    const subscriptionByUserId = new Map<number, Subscription>();
    for (const sub of subscriptions) {
      if (!subscriptionByUserId.has(sub.userId)) {
        subscriptionByUserId.set(sub.userId, sub);
      }
    }

    const normalizedSubscriptionEntries = await Promise.all(
      users.map(
        async (user: User) =>
          [
            user.id,
            await this.subscriptionService.getNormalizedSubscriptionForUser(
              user.id,
              subscriptionByUserId.get(user.id) || null,
            ),
          ] as const,
      ),
    );
    const normalizedSubscriptionByUserId = new Map<number, Subscription>(
      normalizedSubscriptionEntries,
    );

    const now = new Date();

    const items = users
      .map((user: User) => {
        const sub = normalizedSubscriptionByUserId.get(user.id)!;
        const summary = this.buildOwnerSubscriptionSummary(sub);

        const isLate =
          !!summary.currentPeriodEnd &&
          new Date(summary.currentPeriodEnd) < now &&
          [
            SubscriptionStatus.PAST_DUE,
            SubscriptionStatus.UNPAID,
            SubscriptionStatus.INCOMPLETE,
          ].includes(summary.status);

        const isTrialing = summary.status === SubscriptionStatus.TRIALING;
        const statusLabel = isTrialing ? "Période d'essai" : summary.status;

        return {
          subscriptionId: summary.id,
          structureId: user.id,
          structureName: user.legalName || user.name,
          structureEmail: user.email,
          structureAccess: {
            isActive: !!user.isActive,
            isDeleted: !!user.isDeleted,
            status: user.isActive && !user.isDeleted ? 'on' : 'off',
          },
          plan: summary.planType,
          planType: summary.planType,
          status: summary.status,
          statusLabel,
          isTrialing,
          paymentProvider: sub.paymentProvider || null,
          billingCycle: summary.billingCycle,
          currentPeriodStart: summary.currentPeriodStart,
          currentPeriodEnd: summary.currentPeriodEnd,
          daysRemaining: summary.daysRemaining,
          monthlyPriceCents: summary.monthlyPriceCents,
          currency: summary.currency,
          limits: summary.limits,
          features: summary.features,
          modulesEnabled: summary.modulesEnabled,
          flags: {
            isLate,
            isTrialing,
          },
        };
      })
      .filter((item: any) =>
        params.status && String(params.status).toLowerCase() !== 'all'
          ? String(item.status).toLowerCase() ===
            String(params.status).toLowerCase()
          : true,
      );

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getBillingIssues() {
    const now = new Date();
    const last72h = new Date(now.getTime() - 72 * 60 * 60 * 1000);

    const [riskySubscriptions, recentDenied] = await Promise.all([
      this.subscriptionRepository.find({
        where: [
          { status: SubscriptionStatus.PAST_DUE },
          { status: SubscriptionStatus.UNPAID },
          { status: SubscriptionStatus.INCOMPLETE },
        ],
        relations: ['user'],
        order: { updatedAt: 'DESC' },
        take: 200,
      }),
      this.auditLogRepository.find({
        where: {
          action: AuditAction.ACCESS_DENIED,
          createdAt: MoreThan(last72h),
        },
        order: { createdAt: 'DESC' },
        take: 300,
      }),
    ]);

    const delayed = riskySubscriptions.filter(
      (s: Subscription) =>
        s.currentPeriodEnd && new Date(s.currentPeriodEnd) < now,
    );

    return {
      summary: {
        riskySubscriptions: riskySubscriptions.length,
        delayedSubscriptions: delayed.length,
        accessDenied72h: recentDenied.length,
      },
      riskySubscriptions: riskySubscriptions.map((s: Subscription) => ({
        subscriptionId: s.id,
        structureId: s.userId,
        structureName: s.user?.legalName || s.user?.name,
        structureEmail: s.user?.email,
        planType: s.planType,
        status: s.status,
        currentPeriodEnd: s.currentPeriodEnd,
        daysRemaining: s.getDaysRemaining(),
        updatedAt: s.updatedAt,
      })),
      recentAccessDenied: recentDenied.slice(0, 100).map((a: AuditLog) => ({
        id: a.id,
        createdAt: a.createdAt,
        endpoint: a.endpoint,
        action: a.action,
        errorMessage: a.errorMessage,
        userId: a.userId,
        membershipId: a.membershipId,
      })),
    };
  }

  async getBillingWebhookJournal(params: {
    provider?: 'stripe' | 'flutterwave' | 'paypal';
    stage?: 'received' | 'processed' | 'failed';
    from?: string;
    to?: string;
    limit?: number;
  }) {
    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      7,
    );
    const limit = Math.min(Math.max(Number(params.limit || 200), 1), 1000);

    const logs = await this.auditLogRepository.find({
      where: {
        resourceType: AuditResourceType.SYSTEM,
        createdAt: Between(fromDate, toDate),
      },
      order: { createdAt: 'DESC' },
      take: Math.min(limit * 2, 2000),
    });

    const filtered = logs
      .filter((log: AuditLog) => log.metadata?.category === 'payment_webhook')
      .filter((log: AuditLog) =>
        params.provider
          ? String(log.metadata?.provider || '').toLowerCase() ===
            params.provider
          : true,
      )
      .filter((log: AuditLog) =>
        params.stage
          ? String(log.metadata?.stage || '').toLowerCase() === params.stage
          : true,
      )
      .slice(0, limit);

    return {
      items: filtered.map((log: AuditLog) => ({
        id: log.id,
        createdAt: log.createdAt,
        provider: log.metadata?.provider || null,
        eventType: log.metadata?.eventType || null,
        eventId: log.metadata?.eventId || null,
        stage: log.metadata?.stage || null,
        success: log.success,
        errorMessage: log.errorMessage || null,
        endpoint: log.endpoint,
        payloadPreview: log.metadata?.payloadPreview || null,
      })),
      total: filtered.length,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
    };
  }

  async getBillingGovernance(params: {
    from?: string;
    to?: string;
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
    alertThresholdPercent?: number;
  }) {
    const page = Math.max(Number(params.page || 1), 1);
    const limit = Math.min(Math.max(Number(params.limit || 50), 1), 200);
    const alertThresholdPercent = Math.min(
      Math.max(Number(params.alertThresholdPercent || 80), 1),
      100,
    );
    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      30,
    );

    const qb = this.subscriptionRepository
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.user', 'u')
      .orderBy('s.updatedAt', 'DESC');

    if (params.status) {
      qb.andWhere('s.status = :status', { status: params.status });
    }

    if (params.search) {
      qb.andWhere(
        '(u.legalName ILIKE :search OR u.email ILIKE :search OR u.username ILIKE :search)',
        {
          search: `%${params.search}%`,
        },
      );
    }

    const [subscriptions, total] = await qb
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();

    const structureIds = Array.from(
      new Set(
        subscriptions
          .map((s: Subscription) => s.userId)
          .filter((id: number | null | undefined): id is number =>
            Number.isFinite(id),
          ),
      ),
    ) as number[];
    if (!structureIds.length) {
      return {
        items: [],
        summary: {
          totalStructures: 0,
          structuresNearLimit: 0,
          structuresOverLimit: 0,
          modulesNearLimit: 0,
          modulesOverLimit: 0,
          alertThresholdPercent,
        },
        period: {
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
        },
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    }

    const [
      normalizedSubscriptions,
      activeStaffByStructure,
      patientsByStructure,
      monthlyConsultationsByStructure,
      activeHospitalizationsByStructure,
      monthlySurgeriesByStructure,
      quotaUsages,
    ] = await Promise.all([
      Promise.all(
        subscriptions.map((sub: Subscription) =>
          this.subscriptionService.getNormalizedSubscriptionForUser(
            sub.userId,
            sub,
          ),
        ),
      ),
      this.getActiveStaffCountByStructure(
        subscriptions
          .map((sub: Subscription) => sub.user?.publicId)
          .filter((value: string | null | undefined): value is string =>
            Boolean(value),
          ),
      ),
      this.getGroupedCountByPropNoDate(
        this.patientRepository,
        'p',
        'user',
        structureIds,
      ),
      this.getGroupedCountByProp(
        this.consultationRepository,
        'c',
        'userId',
        'createdAt',
        fromDate,
        toDate,
        structureIds,
      ),
      this.getActiveHospitalizationCountByStructure(structureIds),
      this.getGroupedCountByProp(
        this.acteChirurgicalRepository,
        'a',
        'user',
        'createdAt',
        fromDate,
        toDate,
        structureIds,
      ),
      this.quotaUsageRepository.find({
        where: {
          userId: In(structureIds),
          module: In([
            QuotaModuleType.STAFF,
            QuotaModuleType.PATIENTS,
            QuotaModuleType.CONSULTATIONS,
            QuotaModuleType.HOSPITALIZATIONS,
            QuotaModuleType.IA_CONSULTATIONS,
            QuotaModuleType.IA_FOLLOWUPS,
          ]),
          periodMonth: toDate.toISOString().slice(0, 7),
        },
      }),
    ]);

    const quotaUsageIndex = this.buildQuotaUsageIndex(quotaUsages);

    let structuresNearLimit = 0;
    let structuresOverLimit = 0;
    let modulesNearLimit = 0;
    let modulesOverLimit = 0;

    const items = normalizedSubscriptions.map((sub: Subscription) => {
      const key = String(sub.userId);
      const structurePublicId = sub.user?.publicId || '';
      const planLimits = this.subscriptionService.getSubscriptionLimits(sub);

      const metrics = {
        staff: this.buildLimitMetric(
          planLimits.maxStaff,
          this.getQuotaUsageCount(
            quotaUsageIndex,
            sub.userId,
            QuotaModuleType.STAFF,
          ),
          alertThresholdPercent,
        ),
        patients: this.buildLimitMetric(
          planLimits.maxPatients,
          this.getQuotaUsageCount(
            quotaUsageIndex,
            sub.userId,
            QuotaModuleType.PATIENTS,
          ),
          alertThresholdPercent,
        ),
        monthlyConsultations: this.buildLimitMetric(
          planLimits.maxMonthlyConsultations,
          this.getQuotaUsageCount(
            quotaUsageIndex,
            sub.userId,
            QuotaModuleType.CONSULTATIONS,
          ),
          alertThresholdPercent,
        ),
        activeHospitalizations: this.buildLimitMetric(
          planLimits.maxActiveHospitalizations,
          this.getQuotaUsageCount(
            quotaUsageIndex,
            sub.userId,
            QuotaModuleType.HOSPITALIZATIONS,
          ),
          alertThresholdPercent,
        ),
        monthlySurgeries: this.buildLimitMetric(
          planLimits.maxMonthlySurgeries,
          monthlySurgeriesByStructure.get(key) || 0,
          alertThresholdPercent,
        ),
        iaConsultations: this.buildLimitMetric(
          planLimits.maxMonthlyIaConsultations,
          this.getQuotaUsageCount(
            quotaUsageIndex,
            sub.userId,
            QuotaModuleType.IA_CONSULTATIONS,
          ),
          alertThresholdPercent,
        ),
        iaFollowups: this.buildLimitMetric(
          planLimits.maxMonthlyIaFollowups,
          this.getQuotaUsageCount(
            quotaUsageIndex,
            sub.userId,
            QuotaModuleType.IA_FOLLOWUPS,
          ),
          alertThresholdPercent,
        ),
      };

      const states = Object.values(metrics).map((m) => m.state);
      const nearCount = states.filter((s) => s === 'near_limit').length;
      const overCount = states.filter((s) => s === 'over_limit').length;

      modulesNearLimit += nearCount;
      modulesOverLimit += overCount;

      if (overCount > 0) structuresOverLimit += 1;
      else if (nearCount > 0) structuresNearLimit += 1;

      return {
        subscriptionId: sub.id,
        structureId: sub.userId,
        structureName:
          sub.user?.legalName || sub.user?.name || `Structure ${sub.userId}`,
        structureEmail: sub.user?.email || null,
        planType: sub.planType,
        status: sub.status,
        paymentProvider: sub.paymentProvider,
        activeStaffCount: activeStaffByStructure.get(structurePublicId) || 0,
        period: {
          from: fromDate.toISOString(),
          to: toDate.toISOString(),
          label: 'Fenêtre mensuelle de consommation',
        },
        metrics,
        flags: {
          hasNearLimit: nearCount > 0,
          hasOverLimit: overCount > 0,
          nearModules: nearCount,
          overModules: overCount,
        },
      };
    });

    return {
      items,
      summary: {
        totalStructures: items.length,
        structuresNearLimit,
        structuresOverLimit,
        modulesNearLimit,
        modulesOverLimit,
        alertThresholdPercent,
      },
      period: {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
      },
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    };
  }

  async addIaExtension(
    ownerUser: any,
    input: {
      structureId: number;
    },
  ) {
    if (!input?.structureId) {
      throw new ForbiddenException('structureId est requis.');
    }

    const structureId = Number(input.structureId);

    // Vérifier l'abonnement
    const subscription = await this.subscriptionRepository.findOne({
      where: { userId: structureId },
    });
    if (!subscription) {
      throw new ForbiddenException(
        'Abonnement introuvable pour cette structure.',
      );
    }

    // Chercher le plan via planId si disponible, sinon mapper PlanType -> PlanName
    let plan: SubscriptionPlan | null = null;
    if (subscription.planId) {
      plan = await this.subscriptionPlanRepository.findOne({
        where: { id: subscription.planId },
      });
    }
    if (!plan) {
      // Mapping PlanType -> PlanName (conventions différentes)
      const planTypeToName: Record<string, PlanName> = {
        free: PlanName.GRATUIT,
        essentiel: PlanName.ESSENTIEL,
        starter: PlanName.STARTER,
        professional: PlanName.PRO,
        pro_plus: PlanName.PRO_PLUS,
        enterprise: PlanName.ENTREPRISE,
      };
      const mappedName =
        planTypeToName[subscription.planType || 'free'] || PlanName.GRATUIT;
      plan = await this.subscriptionPlanRepository.findOne({
        where: { name: mappedName },
      });
    }

    if (!plan) {
      throw new ForbiddenException("Plan d'abonnement introuvable.");
    }

    // Ajouter l'extension
    const extension = await this.quotaExtensionService.purchaseIaQuotaExtension(
      structureId,
      plan,
    );

    // Audit
    const audit = this.auditLogRepository.create({
      userId: ownerUser.id,
      action: AuditAction.UPDATE,
      resourceType: AuditResourceType.SYSTEM,
      endpoint: '/owner-control/billing/extensions/ia',
      httpMethod: 'POST',
      success: true,
      newValues: {
        extensionId: extension.id,
        requestsTotal: extension.requestsTotal,
        expiresAt: extension.expiresAt,
      },
      ipAddress: '127.0.0.1',
      userAgent: 'Owner Control Action',
    });
    await this.auditLogRepository.save(audit);

    return {
      success: true,
      message: 'Extension de 100 requêtes IA ajoutée avec succès.',
      extension,
    };
  }

  async manualUnlock(
    ownerUser: any,
    input: {
      targetType: 'user' | 'staff-auth' | 'membership' | 'subscription';
      targetId: string;
      reason: string;
      proofReference?: string;
    },
  ) {
    if (!input?.targetType || !input?.targetId || !input?.reason) {
      throw new ForbiddenException(
        'targetType, targetId et reason sont requis pour le déblocage manuel.',
      );
    }

    let before: any = null;
    let after: any = null;

    if (input.targetType === 'user') {
      const id = Number(input.targetId);
      const user = await this.userRepository.findOne({ where: { id } });
      if (!user)
        throw new ForbiddenException('Utilisateur structure introuvable.');
      before = { isActive: user.isActive, isDeleted: user.isDeleted };
      user.isActive = true;
      user.isDeleted = false;
      await this.userRepository.save(user);
      after = { isActive: user.isActive, isDeleted: user.isDeleted };
    }

    if (input.targetType === 'staff-auth') {
      const auth = await this.authAccountRepository.findOne({
        where: { id: input.targetId },
      });
      if (!auth) throw new ForbiddenException('Compte auth staff introuvable.');
      before = {
        isActive: auth.isActive,
        lockedUntil: auth.lockedUntil,
        failedAttempts: auth.failedAttempts,
      };
      auth.isActive = true;
      auth.lockedUntil = undefined;
      auth.failedAttempts = 0;
      await this.authAccountRepository.save(auth);
      after = {
        isActive: auth.isActive,
        lockedUntil: auth.lockedUntil,
        failedAttempts: auth.failedAttempts,
      };
    }

    if (input.targetType === 'membership') {
      const membership = await this.membershipRepository.findOne({
        where: { id: input.targetId },
      });
      if (!membership)
        throw new ForbiddenException('Membership staff introuvable.');
      before = { status: membership.status, endDate: membership.endDate };
      membership.status = MembershipStatus.ACTIVE;
      membership.endDate = undefined;
      await this.membershipRepository.save(membership);
      after = { status: membership.status, endDate: membership.endDate };
    }

    if (input.targetType === 'subscription') {
      const userId = Number(input.targetId);
      const subscription = await this.subscriptionRepository.findOne({
        where: { userId },
      });
      if (!subscription)
        throw new ForbiddenException('Abonnement introuvable.');
      before = { status: subscription.status };
      subscription.status = SubscriptionStatus.ACTIVE;
      await this.subscriptionRepository.save(subscription);
      after = { status: subscription.status };
    }

    await this.auditLogRepository.save(
      this.auditLogRepository.create({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.SYSTEM,
        resourceId: `${input.targetType}:${input.targetId}`,
        endpoint: '/owner-control/billing/unlock',
        httpMethod: 'POST',
        success: true,
        userId:
          Number(ownerUser?.userId || ownerUser?.sub || ownerUser?.id) ||
          undefined,
        metadata: {
          ownerActor: {
            type: ownerUser?.type,
            role: ownerUser?.role,
          },
          operation: 'manual_unlock',
          targetType: input.targetType,
          targetId: input.targetId,
          reason: input.reason,
          proofReference: input.proofReference || null,
          before,
          after,
        },
      }),
    );

    return {
      ok: true,
      message: 'Déblocage manuel appliqué avec succès.',
      targetType: input.targetType,
      targetId: input.targetId,
      before,
      after,
    };
  }

  async setStructureAccess(
    ownerUser: any,
    input: {
      structureId: number;
      isActive: boolean;
      reason: string;
      proofReference?: string;
    },
  ) {
    const structureId = Number(input?.structureId);
    if (!Number.isFinite(structureId) || structureId <= 0 || !input?.reason) {
      throw new ForbiddenException('structureId valide et reason sont requis.');
    }

    const structure = await this.userRepository.findOne({
      where: { id: structureId },
      select: ['id', 'role', 'isActive', 'isDeleted', 'email', 'legalName'],
    });

    if (!structure) {
      throw new ForbiddenException('Structure introuvable.');
    }

    const before = {
      isActive: structure.isActive,
      isDeleted: structure.isDeleted,
    };

    structure.isActive = !!input.isActive;
    if (input.isActive) {
      structure.isDeleted = false;
    }

    await this.userRepository.save(structure);

    const after = {
      isActive: structure.isActive,
      isDeleted: structure.isDeleted,
    };

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/structure-access',
      targetType: 'structure',
      targetId: String(structureId),
      operation: input.isActive ? 'structure_activate' : 'structure_deactivate',
      reason: input.reason,
      proofReference: input.proofReference,
      before,
      after,
    });

    return {
      ok: true,
      message: input.isActive
        ? 'Structure activée manuellement.'
        : 'Structure désactivée manuellement.',
      structureId,
      before,
      after,
    };
  }

  async setStaffAccess(
    ownerUser: any,
    input: {
      identityId: string;
      isActive: boolean;
      reason: string;
      proofReference?: string;
    },
  ) {
    const identityId = String(input?.identityId || '').trim();
    if (!identityId || !input?.reason) {
      throw new ForbiddenException('identityId valide et reason sont requis.');
    }

    const identity = await this.identityRepository.findOne({
      where: { id: identityId },
      relations: ['authAccount', 'memberships'],
    });

    if (!identity) {
      throw new ForbiddenException('Staff (identity) introuvable.');
    }

    const before = {
      auth: identity.authAccount
        ? {
            isActive: identity.authAccount.isActive,
            lockedUntil: identity.authAccount.lockedUntil,
            failedAttempts: identity.authAccount.failedAttempts,
          }
        : null,
      memberships: (identity.memberships || []).map((m: StaffMembership) => ({
        id: m.id,
        status: m.status,
        endDate: m.endDate,
      })),
    };

    if (identity.authAccount) {
      identity.authAccount.isActive = !!input.isActive;
      if (input.isActive) {
        identity.authAccount.lockedUntil = undefined;
        identity.authAccount.failedAttempts = 0;
      }
      await this.authAccountRepository.save(identity.authAccount);
    }

    const memberships = identity.memberships || [];
    for (const membership of memberships) {
      membership.status = input.isActive
        ? MembershipStatus.ACTIVE
        : MembershipStatus.SUSPENDED;
      membership.endDate = input.isActive ? undefined : new Date();
    }
    if (memberships.length) {
      await this.membershipRepository.save(memberships);
    }

    const after = {
      auth: identity.authAccount
        ? {
            isActive: identity.authAccount.isActive,
            lockedUntil: identity.authAccount.lockedUntil,
            failedAttempts: identity.authAccount.failedAttempts,
          }
        : null,
      memberships: (memberships || []).map((m: StaffMembership) => ({
        id: m.id,
        status: m.status,
        endDate: m.endDate,
      })),
    };

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/staff-access',
      targetType: 'staff-identity',
      targetId: identityId,
      operation: input.isActive ? 'staff_activate' : 'staff_block_complete',
      reason: input.reason,
      proofReference: input.proofReference,
      before,
      after,
    });

    return {
      ok: true,
      message: input.isActive
        ? 'Staff réactivé complètement.'
        : 'Staff bloqué complètement.',
      identityId,
      before,
      after,
    };
  }

  async setStructureAccessBulk(
    ownerUser: any,
    input: {
      isActive: boolean;
      reason: string;
      applyTo?: 'all' | 'active' | 'inactive';
      excludeAdmin?: boolean;
      limit?: number;
      dryRun?: boolean;
      proofReference?: string;
    },
  ) {
    if (!input?.reason) {
      throw new ForbiddenException('reason est requis.');
    }

    const applyTo = input.applyTo || 'all';
    const excludeAdmin = input.excludeAdmin !== false;
    const limit = Math.min(Math.max(Number(input.limit || 500), 1), 5000);
    const dryRun = !!input.dryRun;

    const qb = this.userRepository
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.role',
        'u.isActive',
        'u.isDeleted',
        'u.email',
        'u.legalName',
      ]);

    if (excludeAdmin) {
      qb.andWhere("LOWER(COALESCE(u.role, '')) <> :adminRole", {
        adminRole: 'admin',
      });
    }

    if (applyTo === 'active') {
      qb.andWhere('u.isActive = true AND u.isDeleted = false');
    } else if (applyTo === 'inactive') {
      qb.andWhere('(u.isActive = false OR u.isDeleted = true)');
    }

    const candidates = await qb.orderBy('u.id', 'ASC').take(limit).getMany();

    const preview = candidates.slice(0, 20).map((u: User) => ({
      id: u.id,
      name: u.legalName,
      email: u.email,
      before: {
        isActive: u.isActive,
        isDeleted: u.isDeleted,
      },
      after: {
        isActive: !!input.isActive,
        isDeleted: input.isActive ? false : u.isDeleted,
      },
    }));

    if (dryRun) {
      return {
        ok: true,
        dryRun: true,
        message: 'Simulation effectuée. Aucune modification appliquée.',
        totalCandidates: candidates.length,
        preview,
      };
    }

    for (const structure of candidates) {
      structure.isActive = !!input.isActive;
      if (input.isActive) {
        structure.isDeleted = false;
      }
    }
    await this.userRepository.save(candidates);

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/structure-access/bulk',
      targetType: 'structures',
      targetId: `${candidates.length}`,
      operation: input.isActive
        ? 'structures_bulk_activate'
        : 'structures_bulk_deactivate',
      reason: input.reason,
      proofReference: input.proofReference,
      before: {
        applyTo,
        excludeAdmin,
        limit,
      },
      after: {
        changed: candidates.length,
        isActive: !!input.isActive,
      },
    });

    return {
      ok: true,
      dryRun: false,
      changed: candidates.length,
      message: input.isActive
        ? 'Activation en masse appliquée.'
        : 'Désactivation en masse appliquée.',
      preview,
    };
  }

  async setSubscriptionStatus(
    ownerUser: any,
    input: {
      structureId: number;
      status: SubscriptionStatusInput;
      reason: string;
      proofReference?: string;
    },
  ) {
    const structureId = Number(input?.structureId);
    if (
      !Number.isFinite(structureId) ||
      structureId <= 0 ||
      !input?.status ||
      !input?.reason
    ) {
      throw new ForbiddenException(
        'structureId, status et reason sont requis.',
      );
    }

    const subscription = await this.subscriptionRepository.findOne({
      where: { userId: structureId },
    });
    if (!subscription) {
      throw new ForbiddenException(
        'Abonnement introuvable pour cette structure.',
      );
    }

    const nextStatus = this.toSubscriptionStatus(input.status);
    const before = {
      status: subscription.status,
      canceledAt: subscription.canceledAt,
    };

    subscription.status = nextStatus;
    subscription.canceledAt =
      nextStatus === SubscriptionStatus.CANCELED ? new Date() : undefined;
    await this.subscriptionRepository.save(subscription);

    if (
      nextStatus === SubscriptionStatus.ACTIVE ||
      nextStatus === SubscriptionStatus.TRIALING
    ) {
      await this.quotaService.resetMonthlyQuota(structureId);
    }

    const after = {
      status: subscription.status,
      canceledAt: subscription.canceledAt,
    };

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/subscription/status',
      targetType: 'subscription',
      targetId: String(structureId),
      operation: 'subscription_manual_status_change',
      reason: input.reason,
      proofReference: input.proofReference,
      before,
      after,
    });

    return {
      ok: true,
      message: 'Statut abonnement mis à jour manuellement.',
      structureId,
      before,
      after,
    };
  }

  async setSubscriptionStatusBulk(
    ownerUser: any,
    input: {
      status: SubscriptionStatusInput;
      reason: string;
      applyTo?: 'all' | 'status' | 'plan';
      currentStatus?: SubscriptionStatusInput;
      planType?: PlanType;
      limit?: number;
      dryRun?: boolean;
      proofReference?: string;
    },
  ) {
    if (!input?.status || !input?.reason) {
      throw new ForbiddenException('status et reason sont requis.');
    }

    const applyTo = input.applyTo || 'all';
    const limit = Math.min(Math.max(Number(input.limit || 500), 1), 5000);
    const dryRun = !!input.dryRun;

    const qb = this.subscriptionRepository
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.user', 'u')
      .orderBy('s.id', 'ASC');

    if (applyTo === 'status' && input.currentStatus) {
      qb.andWhere('s.status = :currentStatus', {
        currentStatus: this.toSubscriptionStatus(input.currentStatus),
      });
    }

    if (applyTo === 'plan' && input.planType) {
      qb.andWhere('s.planType = :planType', { planType: input.planType });
    }

    const candidates = await qb.take(limit).getMany();
    const nextStatus = this.toSubscriptionStatus(input.status);

    const preview = candidates.slice(0, 20).map((s: Subscription) => ({
      subscriptionId: s.id,
      structureId: s.userId,
      structureName: s.user?.legalName || s.user?.name || null,
      beforeStatus: s.status,
      afterStatus: nextStatus,
    }));

    if (dryRun) {
      return {
        ok: true,
        dryRun: true,
        message: 'Simulation effectuée. Aucune modification appliquée.',
        totalCandidates: candidates.length,
        preview,
      };
    }

    for (const sub of candidates) {
      sub.status = nextStatus;
      sub.canceledAt =
        nextStatus === SubscriptionStatus.CANCELED
          ? new Date()
          : sub.canceledAt;
    }

    await this.subscriptionRepository.save(candidates);

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/subscription/status/bulk',
      targetType: 'subscriptions',
      targetId: `${candidates.length}`,
      operation: 'subscription_bulk_status_change',
      reason: input.reason,
      proofReference: input.proofReference,
      before: {
        applyTo,
        currentStatus: input.currentStatus || null,
        planType: input.planType || null,
      },
      after: {
        status: nextStatus,
        changed: candidates.length,
      },
    });

    return {
      ok: true,
      dryRun: false,
      changed: candidates.length,
      status: nextStatus,
      message: 'Mise à jour en masse des abonnements appliquée.',
      preview,
    };
  }

  /**
   * Activer un plan payant pour une structure en phase d'essai
   * Transition: TRIALING → ACTIVE + applique les limites du plan
   */
  async activatePlan(
    ownerUser: any,
    input: {
      structureId: number;
      planType: 'starter' | 'professional' | 'pro_plus' | 'enterprise' | 'free';
      billingCycle?: SubscriptionBillingCycle | 'monthly' | 'yearly';
      reason: string;
      proofReference?: string;
    },
  ) {
    const structureId = Number(input?.structureId);
    const resolvedPlanType = resolvePlanType(input?.planType);
    const billingCycle = normalizeBillingCycle(input?.billingCycle);

    if (!Number.isFinite(structureId) || structureId <= 0 || !input?.reason) {
      throw new ForbiddenException(
        'structureId, planType et reason sont requis.',
      );
    }

    const beforeSubscription = await this.subscriptionRepository.findOne({
      where: { userId: structureId },
      relations: ['user'],
    });
    const structure = await this.userRepository.findOne({
      where: { id: structureId },
      select: ['id', 'legalName', 'name'],
    });
    if (!structure) {
      throw new ForbiddenException('Structure introuvable.');
    }

    const before = {
      ...this.buildSubscriptionAuditSnapshot(beforeSubscription),
    };

    const subscription =
      resolvedPlanType === PlanType.FREE
        ? await this.subscriptionService.changePlan(structureId, PlanType.FREE)
        : await this.subscriptionService.activatePlanSubscription(
            structureId,
            input.planType as any,
            billingCycle,
          );

    const hydratedSubscription = await this.subscriptionRepository.findOne({
      where: { id: subscription.id },
      relations: ['user'],
    });
    if (!hydratedSubscription) {
      throw new ForbiddenException(
        'Abonnement activé mais impossible à recharger.',
      );
    }

    await this.trackingService.recordSubscriptionRenewed(structureId, {
      planType: hydratedSubscription.planType,
      billingCycle: hydratedSubscription.billingCycle,
      source: 'owner_control',
      targetPlan: hydratedSubscription.planType,
      structureName:
        hydratedSubscription.user?.legalName ||
        hydratedSubscription.user?.name ||
        structure.legalName ||
        structure.name ||
        `Structure ${structureId}`,
    });

    const after = {
      ...this.buildSubscriptionAuditSnapshot(hydratedSubscription),
    };

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/plan/activate',
      targetType: 'subscription',
      targetId: String(hydratedSubscription.id),
      operation: 'plan_activation',
      reason: input.reason,
      proofReference: input.proofReference,
      before,
      after,
    });

    return {
      ok: true,
      message: `Plan ${resolvedPlanType} (${billingCycle}) activé pour la structure ${hydratedSubscription.user?.legalName || hydratedSubscription.user?.name || structure.legalName || structure.name || structureId}.`,
      subscription:
        this.buildOwnerSubscriptionActivationResponse(hydratedSubscription),
    };
  }

  async setSubscriptionModules(
    ownerUser: any,
    input: {
      structureId: number;
      modulesEnabled: Partial<SubscriptionModulesEnabled>;
      reason: string;
      proofReference?: string;
    },
  ) {
    const structureId = Number(input?.structureId);
    if (
      !Number.isFinite(structureId) ||
      structureId <= 0 ||
      !input?.modulesEnabled ||
      !input?.reason
    ) {
      throw new ForbiddenException(
        'structureId, modulesEnabled et reason sont requis.',
      );
    }

    const subscription = await this.subscriptionRepository.findOne({
      where: { userId: structureId },
      relations: ['user'],
    });

    if (!subscription) {
      throw new ForbiddenException(
        'Abonnement introuvable pour cette structure.',
      );
    }

    ensureSubscriptionDefaults(subscription);

    const before = {
      modulesEnabled: subscription.getNormalizedModulesEnabled(),
    };

    subscription.modulesEnabled = normalizeSubscriptionModulesEnabled({
      ...subscription.getNormalizedModulesEnabled(),
      ...input.modulesEnabled,
    });

    await this.subscriptionRepository.save(subscription);

    const after = {
      modulesEnabled: subscription.getNormalizedModulesEnabled(),
    };

    await this.logOwnerBillingAction(ownerUser, {
      endpoint: '/owner-control/billing/subscription/modules',
      targetType: 'subscription',
      targetId: String(subscription.id),
      operation: 'subscription_modules_update',
      reason: input.reason,
      proofReference: input.proofReference,
      before,
      after,
    });

    return {
      ok: true,
      message: 'Modules de la structure mis à jour.',
      structureId,
      subscription: this.buildOwnerSubscriptionActivationResponse(subscription),
    };
  }

  async getStructureUsage(params: {
    structureId: number;
    from?: string;
    to?: string;
  }) {
    const structureId = Number(params.structureId);
    if (!Number.isFinite(structureId) || structureId <= 0) {
      throw new ForbiddenException('structureId invalide.');
    }

    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      30,
    );
    const periodMonth = toDate.toISOString().slice(0, 7);

    const [structure, rawSubscription, surgeries, quotaUsages] =
      await Promise.all([
        this.userRepository.findOne({
          where: { id: structureId },
          select: [
            'id',
            'publicId',
            'legalName',
            'name',
            'email',
            'isActive',
            'isDeleted',
          ],
        }),
        this.subscriptionRepository.findOne({ where: { userId: structureId } }),
        this.getGroupedCountByProp(
          this.acteChirurgicalRepository,
          'a',
          'user',
          'createdAt',
          fromDate,
          toDate,
          [structureId],
        ),
        this.quotaUsageRepository.find({
          where: {
            userId: structureId,
            module: In([
              QuotaModuleType.STAFF,
              QuotaModuleType.PATIENTS,
              QuotaModuleType.CONSULTATIONS,
              QuotaModuleType.HOSPITALIZATIONS,
              QuotaModuleType.IA_CONSULTATIONS,
              QuotaModuleType.IA_FOLLOWUPS,
            ]),
            periodMonth,
          },
          order: { module: 'ASC' },
        }),
      ]);

    if (!structure) {
      throw new ForbiddenException('Structure introuvable.');
    }

    const subscription =
      await this.subscriptionService.getNormalizedSubscriptionForUser(
        structureId,
        rawSubscription,
      );

    const activeStaff = structure.publicId
      ? await this.getActiveStaffCountByStructure([structure.publicId])
      : new Map<string, number>();

    const quotaUsageIndex = this.buildQuotaUsageIndex(quotaUsages);
    const patientsQuotaUsed = this.getQuotaUsageCount(
      quotaUsageIndex,
      structureId,
      QuotaModuleType.PATIENTS,
    );
    const staffQuotaUsed = this.getQuotaUsageCount(
      quotaUsageIndex,
      structureId,
      QuotaModuleType.STAFF,
    );
    const consultationsQuotaUsed = this.getQuotaUsageCount(
      quotaUsageIndex,
      structureId,
      QuotaModuleType.CONSULTATIONS,
    );
    const hospitalizationsQuotaUsed = this.getQuotaUsageCount(
      quotaUsageIndex,
      structureId,
      QuotaModuleType.HOSPITALIZATIONS,
    );
    const iaConsultationsUsed = this.getQuotaUsageCount(
      quotaUsageIndex,
      structureId,
      QuotaModuleType.IA_CONSULTATIONS,
    );
    const iaFollowupsUsed = this.getQuotaUsageCount(
      quotaUsageIndex,
      structureId,
      QuotaModuleType.IA_FOLLOWUPS,
    );

    const usage = {
      staff: activeStaff.get(structure.publicId) || 0,
      activeStaffCount: activeStaff.get(structure.publicId) || 0,
      staffCycleUsed: staffQuotaUsed,
      patients: patientsQuotaUsed,
      monthlyConsultations: consultationsQuotaUsed,
      activeHospitalizations: hospitalizationsQuotaUsed,
      monthlySurgeries: surgeries.get(String(structureId)) || 0,
    };

    const subscriptionView =
      this.subscriptionService.buildSubscriptionView(subscription);
    const metrics = {
      staff: this.buildLimitMetric(
        subscriptionView.limits.maxStaff,
        staffQuotaUsed,
        80,
      ),
      patients: this.buildLimitMetric(
        subscriptionView.limits.maxPatients,
        usage.patients,
        80,
      ),
      monthlyConsultations: this.buildLimitMetric(
        subscriptionView.limits.maxMonthlyConsultations,
        usage.monthlyConsultations,
        80,
      ),
      activeHospitalizations: this.buildLimitMetric(
        subscriptionView.limits.maxActiveHospitalizations,
        usage.activeHospitalizations,
        80,
      ),
      monthlySurgeries: this.buildLimitMetric(
        subscriptionView.limits.maxMonthlySurgeries,
        usage.monthlySurgeries,
        80,
      ),
      iaConsultations: this.buildLimitMetric(
        subscriptionView.limits.maxMonthlyIaConsultations,
        iaConsultationsUsed,
        80,
      ),
      iaFollowups: this.buildLimitMetric(
        subscriptionView.limits.maxMonthlyIaFollowups,
        iaFollowupsUsed,
        80,
      ),
    };

    return {
      structure: {
        id: structure.id,
        publicId: structure.publicId,
        name: structure.legalName || structure.name,
        email: structure.email,
        isActive: structure.isActive,
        isDeleted: structure.isDeleted,
      },
      subscription: subscriptionView,
      window: {
        from: fromDate.toISOString(),
        to: toDate.toISOString(),
        periodMonth,
      },
      usage,
      metrics,
      iaQuota: {
        consultation: this.buildQuotaUsageSummary(
          subscriptionView.limits.maxMonthlyIaConsultations,
          iaConsultationsUsed,
        ),
        followup: this.buildQuotaUsageSummary(
          subscriptionView.limits.maxMonthlyIaFollowups,
          iaFollowupsUsed,
        ),
      },
    };
  }

  async getApiHealth(params: { from?: string; to?: string; limit?: number }) {
    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      7,
    );
    const limit = Math.min(Math.max(Number(params.limit || 50), 1), 200);

    const rows = await this.auditLogRepository
      .createQueryBuilder('a')
      .select('a.endpoint', 'endpoint')
      .addSelect('a.httpMethod', 'httpMethod')
      .addSelect('COUNT(*)::int', 'totalCalls')
      .addSelect(
        'SUM(CASE WHEN a.success = false THEN 1 ELSE 0 END)::int',
        'failedCalls',
      )
      .addSelect(
        'ROUND(AVG(COALESCE(a.responseTime, 0))::numeric, 2)',
        'avgResponseMs',
      )
      .where('a.createdAt BETWEEN :from AND :to', {
        from: fromDate,
        to: toDate,
      })
      .groupBy('a.endpoint')
      .addGroupBy('a.httpMethod')
      .having('COUNT(*) > 0')
      .orderBy('SUM(CASE WHEN a.success = false THEN 1 ELSE 0 END)', 'DESC')
      .addOrderBy('COUNT(*)', 'DESC')
      .limit(limit)
      .getRawMany<{
        endpoint: string;
        httpMethod: string;
        totalCalls: string;
        failedCalls: string;
        avgResponseMs: string;
      }>();

    const items = rows.map(
      (row: {
        endpoint: string;
        httpMethod: string;
        totalCalls: string;
        failedCalls: string;
        avgResponseMs: string;
      }) => {
        const totalCalls = Number(row.totalCalls || 0);
        const failedCalls = Number(row.failedCalls || 0);
        const failureRate =
          totalCalls > 0
            ? Number(((failedCalls / totalCalls) * 100).toFixed(2))
            : 0;
        return {
          endpoint: row.endpoint,
          httpMethod: row.httpMethod,
          totalCalls,
          failedCalls,
          successCalls: Math.max(totalCalls - failedCalls, 0),
          failureRate,
          avgResponseMs: Number(row.avgResponseMs || 0),
        };
      },
    );

    return {
      items,
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      summary: {
        endpoints: items.length,
        totalCalls: items.reduce(
          (acc: number, x: any) => acc + x.totalCalls,
          0,
        ),
        totalFailedCalls: items.reduce(
          (acc: number, x: any) => acc + x.failedCalls,
          0,
        ),
      },
    };
  }

  async getRoleHealth(params: { from?: string; to?: string; limit?: number }) {
    const { fromDate, toDate } = this.resolveDateRange(
      params.from,
      params.to,
      7,
    );
    const limit = Math.min(Math.max(Number(params.limit || 200), 1), 1000);

    const deniedLogs = await this.auditLogRepository.find({
      where: {
        action: AuditAction.ACCESS_DENIED,
        createdAt: Between(fromDate, toDate),
      },
      order: { createdAt: 'DESC' },
      take: limit,
    });

    const roleMap = new Map<string, number>();
    const actorMap = new Map<
      string,
      {
        actorType: 'staff' | 'user';
        actorId: string;
        deniedCount: number;
        lastSeen: Date;
      }
    >();

    for (const log of deniedLogs) {
      const metadataRole =
        (log.metadata?.requiredRole as string | undefined) ||
        (log.metadata?.role as string | undefined) ||
        (log.metadata?.requiredRoles as string | undefined) ||
        'UNKNOWN_ROLE';

      roleMap.set(metadataRole, (roleMap.get(metadataRole) || 0) + 1);

      const actorType = log.membershipId ? 'staff' : log.userId ? 'user' : null;
      if (!actorType) continue;
      const actorId =
        actorType === 'staff' ? String(log.membershipId) : String(log.userId);
      const key = `${actorType}:${actorId}`;
      const existing = actorMap.get(key) || {
        actorType,
        actorId,
        deniedCount: 0,
        lastSeen: log.createdAt,
      };
      existing.deniedCount += 1;
      if (log.createdAt > existing.lastSeen) existing.lastSeen = log.createdAt;
      actorMap.set(key, existing);
    }

    const topRoles = [...roleMap.entries()]
      .map(([role, deniedCount]) => ({ role, deniedCount }))
      .sort((a, b) => b.deniedCount - a.deniedCount)
      .slice(0, 30);

    const topActors = [...actorMap.values()]
      .sort((a, b) => b.deniedCount - a.deniedCount)
      .slice(0, 50);

    return {
      from: fromDate.toISOString(),
      to: toDate.toISOString(),
      totalDenied: deniedLogs.length,
      topRoles,
      topActors,
    };
  }

  private resolveDateRange(
    from?: string,
    to?: string,
    defaultDays: number = 30,
  ) {
    const now = new Date();
    const toDate = to ? new Date(to) : now;
    const fallbackFrom = new Date(
      now.getTime() - defaultDays * 24 * 60 * 60 * 1000,
    );
    const fromDate = from ? new Date(from) : fallbackFrom;
    return { fromDate, toDate };
  }

  private async getBusinessMetricDailyMap(
    events: BusinessMetricEvent[],
    fromDate: Date,
    toDate: Date,
  ): Promise<Map<string, number>> {
    const rows: Array<{ day: string; count: string }> =
      await this.businessMetricRepository
        .createQueryBuilder('metric')
        .select(`TO_CHAR(metric.createdAt, 'YYYY-MM-DD')`, 'day')
        .addSelect('COUNT(*)::int', 'count')
        .where('metric.event IN (:...events)', { events })
        .andWhere('metric.createdAt BETWEEN :fromDate AND :toDate', {
          fromDate,
          toDate,
        })
        .groupBy('day')
        .orderBy('day', 'ASC')
        .getRawMany<{ day: string; count: string }>();

    return new Map(
      rows.map((row) => [row.day, Number(row.count || 0)] as const),
    );
  }

  private async getBusinessMetricModuleCounts(fromDate: Date, toDate: Date) {
    const rows: Array<{ label: string; count: string }> =
      await this.businessMetricRepository
        .createQueryBuilder('metric')
        .select(
          `COALESCE(metric.metadata->>'module', metric.metadata->>'feature', 'autre')`,
          'label',
        )
        .addSelect('COUNT(*)::int', 'count')
        .where('metric.event = :event', {
          event: BusinessMetricEvent.MODULE_USED,
        })
        .andWhere('metric.createdAt BETWEEN :fromDate AND :toDate', {
          fromDate,
          toDate,
        })
        .groupBy('label')
        .orderBy('count', 'DESC')
        .getRawMany<{ label: string; count: string }>();

    return rows.map((row) => ({
      label: row.label,
      count: Number(row.count || 0),
    }));
  }

  private toSubscriptionStatus(
    status: SubscriptionStatusInput,
  ): SubscriptionStatus {
    const normalized = String(
      status || '',
    ).toLowerCase() as SubscriptionStatusInput;
    const allowed: Record<SubscriptionStatusInput, SubscriptionStatus> = {
      active: SubscriptionStatus.ACTIVE,
      canceled: SubscriptionStatus.CANCELED,
      past_due: SubscriptionStatus.PAST_DUE,
      unpaid: SubscriptionStatus.UNPAID,
      trialing: SubscriptionStatus.TRIALING,
      incomplete: SubscriptionStatus.INCOMPLETE,
      incomplete_expired: SubscriptionStatus.INCOMPLETE_EXPIRED,
    };
    const mapped = allowed[normalized];
    if (!mapped) {
      throw new ForbiddenException('Statut abonnement non supporté.');
    }
    return mapped;
  }

  private addDays(base: Date, days: number): Date {
    const date = new Date(base);
    date.setDate(date.getDate() + days);
    return date;
  }

  private buildOwnerSubscriptionSummary(subscription: Subscription | null) {
    if (!subscription) {
      const freePlan = getPlanConfig(PlanType.FREE);

      return {
        id: null,
        planType: PlanType.FREE,
        plan: PlanType.FREE,
        status: SubscriptionStatus.TRIALING,
        billingCycle: SubscriptionBillingCycle.MONTHLY,
        daysRemaining: null,
        currentPeriodStart: null,
        currentPeriodEnd: null,
        periodStart: null,
        periodEnd: null,
        monthlyPrice: freePlan.monthlyPriceCents / 100,
        monthlyPriceCents: freePlan.monthlyPriceCents,
        currency: freePlan.currency,
        modulesEnabled: getDefaultSubscriptionModulesEnabled(),
        features: {
          hasIAFeatures: freePlan.hasIAFeatures,
          hasAdvancedReports: freePlan.hasAdvancedReports,
          hasMultiDepartment: freePlan.hasMultiDepartment,
          hasApiAccess: freePlan.hasApiAccess,
          hasScheduleAccess: freePlan.hasScheduleAccess,
        },
        hasIAFeatures: freePlan.hasIAFeatures,
        hasAdvancedReports: freePlan.hasAdvancedReports,
        hasMultiDepartment: freePlan.hasMultiDepartment,
        hasApiAccess: freePlan.hasApiAccess,
        hasScheduleAccess: freePlan.hasScheduleAccess,
        limits: {
          maxStaff: freePlan.maxStaff,
          maxPatients: freePlan.maxPatients,
          maxMonthlyConsultations: freePlan.maxMonthlyConsultations,
          maxActiveHospitalizations: freePlan.maxActiveHospitalizations,
          maxMonthlySurgeries: freePlan.maxMonthlySurgeries,
          maxMonthlyFollowups: freePlan.maxMonthlyFollowups,
          maxMonthlyIaConsultations: freePlan.maxMonthlyIaConsultations,
          maxMonthlyIaFollowups: freePlan.maxMonthlyIaFollowups,
          iaConsultations: freePlan.maxMonthlyIaConsultations,
          iaFollowups: freePlan.maxMonthlyIaFollowups,
        },
      };
    }

    const view = this.subscriptionService.buildSubscriptionView(subscription);

    return {
      ...view,
      hasIAFeatures: view.features.hasIAFeatures,
      hasAdvancedReports: view.features.hasAdvancedReports,
      hasMultiDepartment: view.features.hasMultiDepartment,
      hasApiAccess: view.features.hasApiAccess,
      hasScheduleAccess: view.features.hasScheduleAccess,
      limits: {
        ...view.limits,
        iaConsultations: view.limits.maxMonthlyIaConsultations,
        iaFollowups: view.limits.maxMonthlyIaFollowups,
      },
    };
  }

  private buildSubscriptionAuditSnapshot(subscription: Subscription | null) {
    if (!subscription) {
      return {
        status: null,
        planType: null,
        billingCycle: null,
        modulesEnabled: null,
        maxStaff: null,
        maxPatients: null,
        maxMonthlyConsultations: null,
        maxActiveHospitalizations: null,
        maxMonthlySurgeries: null,
        maxMonthlyFollowups: null,
        hasIAFeatures: null,
        maxMonthlyIaConsultations: null,
        maxMonthlyIaFollowups: null,
      };
    }

    ensureSubscriptionDefaults(subscription);
    const limits = this.subscriptionService.getSubscriptionLimits(subscription);

    return {
      status: subscription.status,
      planType: subscription.planType,
      billingCycle: subscription.billingCycle,
      modulesEnabled: subscription.getNormalizedModulesEnabled(),
      maxStaff: limits.maxStaff,
      maxPatients: limits.maxPatients,
      maxMonthlyConsultations: limits.maxMonthlyConsultations,
      maxActiveHospitalizations: limits.maxActiveHospitalizations,
      maxMonthlySurgeries: limits.maxMonthlySurgeries,
      maxMonthlyFollowups: limits.maxMonthlyFollowups,
      hasIAFeatures: subscription.hasIAFeatures,
      maxMonthlyIaConsultations: limits.maxMonthlyIaConsultations,
      maxMonthlyIaFollowups: limits.maxMonthlyIaFollowups,
    };
  }

  private buildOwnerSubscriptionActivationResponse(subscription: Subscription) {
    const view = this.subscriptionService.buildSubscriptionView(subscription);

    return {
      ...view,
      id: subscription.id,
      structureId: subscription.userId,
    };
  }

  private async logOwnerBillingAction(
    ownerUser: any,
    input: {
      endpoint: string;
      targetType: string;
      targetId: string;
      operation: string;
      reason: string;
      proofReference?: string;
      before?: any;
      after?: any;
    },
  ) {
    await this.auditLogRepository.save(
      this.auditLogRepository.create({
        action: AuditAction.UPDATE,
        resourceType: AuditResourceType.SYSTEM,
        resourceId: `${input.targetType}:${input.targetId}`,
        endpoint: input.endpoint,
        httpMethod: 'POST',
        success: true,
        userId:
          Number(ownerUser?.userId || ownerUser?.sub || ownerUser?.id) ||
          undefined,
        metadata: {
          ownerActor: {
            type: ownerUser?.type,
            role: ownerUser?.role,
          },
          category: 'owner_billing_control',
          operation: input.operation,
          reason: input.reason,
          proofReference: input.proofReference || null,
          before: input.before || null,
          after: input.after || null,
        },
      }),
    );
  }

  private createDailyBuckets(fromDate: Date, toDate: Date): string[] {
    const buckets: string[] = [];
    const cursor = new Date(fromDate);
    cursor.setHours(0, 0, 0, 0);
    const end = new Date(toDate);
    end.setHours(0, 0, 0, 0);

    while (cursor <= end) {
      buckets.push(cursor.toISOString().slice(0, 10));
      cursor.setDate(cursor.getDate() + 1);
    }
    return buckets;
  }

  private getDbColumn(
    repository: Repository<any>,
    propertyName: string,
  ): string {
    return (
      repository.metadata.findColumnWithPropertyName(propertyName)
        ?.databaseName || propertyName
    );
  }

  private async getDailyCountMap(
    repository: Repository<any>,
    alias: string,
    dateProperty: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<Map<string, number>> {
    const dateColumn = this.getDbColumn(repository, dateProperty);
    const rows = await repository
      .createQueryBuilder(alias)
      .select(`DATE("${alias}"."${dateColumn}")`, 'day')
      .addSelect('COUNT(*)::int', 'count')
      .where(`"${alias}"."${dateColumn}" BETWEEN :from AND :to`, {
        from: fromDate,
        to: toDate,
      })
      .groupBy(`DATE("${alias}"."${dateColumn}")`)
      .orderBy('day', 'ASC')
      .getRawMany<{ day: string; count: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(row.day, Number(row.count || 0));
    }
    return map;
  }

  private async getDailyAmountMap(
    repository: Repository<any>,
    alias: string,
    dateProperty: string,
    amountProperties: string[],
    fromDate: Date,
    toDate: Date,
  ): Promise<Map<string, number>> {
    const dateColumn = this.getDbColumn(repository, dateProperty);
    const amountColumns = amountProperties.map((p) =>
      this.getDbColumn(repository, p),
    );
    const amountExpr = amountColumns
      .map((col) => `COALESCE("${alias}"."${col}"::numeric, 0)`)
      .join(' + ');

    const rows = await repository
      .createQueryBuilder(alias)
      .select(`DATE("${alias}"."${dateColumn}")`, 'day')
      .addSelect(`ROUND(SUM(${amountExpr})::numeric, 2)`, 'amount')
      .where(`"${alias}"."${dateColumn}" BETWEEN :from AND :to`, {
        from: fromDate,
        to: toDate,
      })
      .groupBy(`DATE("${alias}"."${dateColumn}")`)
      .orderBy('day', 'ASC')
      .getRawMany<{ day: string; amount: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(row.day, Number(row.amount || 0));
    }
    return map;
  }

  private async getGroupedCountByProp(
    repository: Repository<any>,
    alias: string,
    groupProperty: string,
    dateProperty: string,
    fromDate: Date,
    toDate: Date,
    onlyGroupKeys?: Array<string | number>,
  ): Promise<Map<string, number>> {
    const dateColumn = this.getDbColumn(repository, dateProperty);
    const groupColumn = this.getDbColumn(repository, groupProperty);

    const qb = repository
      .createQueryBuilder(alias)
      .select(`"${alias}"."${groupColumn}"::text`, 'key')
      .addSelect('COUNT(*)::int', 'count')
      .where(`"${alias}"."${dateColumn}" BETWEEN :from AND :to`, {
        from: fromDate,
        to: toDate,
      })
      .andWhere(`"${alias}"."${groupColumn}" IS NOT NULL`);

    if (onlyGroupKeys?.length) {
      qb.andWhere(`"${alias}"."${groupColumn}"::text IN (:...groupKeys)`, {
        groupKeys: onlyGroupKeys.map((x) => String(x)),
      });
    }

    const rows = await qb
      .groupBy(`"${alias}"."${groupColumn}"`)
      .getRawMany<{ key: string; count: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(String(row.key), Number(row.count || 0));
    }
    return map;
  }

  private async getGroupedCountByPropNoDate(
    repository: Repository<any>,
    alias: string,
    groupProperty: string,
    onlyGroupKeys?: Array<string | number>,
  ): Promise<Map<string, number>> {
    const groupColumn = this.getDbColumn(repository, groupProperty);

    const qb = repository
      .createQueryBuilder(alias)
      .select(`"${alias}"."${groupColumn}"::text`, 'key')
      .addSelect('COUNT(*)::int', 'count')
      .where(`"${alias}"."${groupColumn}" IS NOT NULL`);

    if (onlyGroupKeys?.length) {
      qb.andWhere(`"${alias}"."${groupColumn}"::text IN (:...groupKeys)`, {
        groupKeys: onlyGroupKeys.map((x) => String(x)),
      });
    }

    const rows = await qb
      .groupBy(`"${alias}"."${groupColumn}"`)
      .getRawMany<{ key: string; count: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(String(row.key), Number(row.count || 0));
    }
    return map;
  }

  private async getActiveStaffCountByStructure(
    structureIds: string[],
  ): Promise<Map<string, number>> {
    if (!structureIds.length) return new Map();

    const structureColumn = this.getDbColumn(
      this.membershipRepository,
      'structureId',
    );

    const rows = await this.membershipRepository
      .createQueryBuilder('m')
      .select(`"m"."${structureColumn}"::text`, 'key')
      .addSelect('COUNT(*)::int', 'count')
      .where('m.status = :status', { status: MembershipStatus.ACTIVE })
      .andWhere(`"m"."${structureColumn}" IN (:...structureIds)`, {
        structureIds,
      })
      .groupBy(`"m"."${structureColumn}"`)
      .getRawMany<{ key: string; count: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(String(row.key), Number(row.count || 0));
    }
    return map;
  }

  private async getActiveHospitalizationCountByStructure(
    structureIds: number[],
  ): Promise<Map<string, number>> {
    if (!structureIds.length) return new Map();

    const userColumn = this.getDbColumn(this.hospitalizationRepository, 'user');
    const statusColumn = this.getDbColumn(
      this.hospitalizationRepository,
      'status',
    );

    const rows = await this.hospitalizationRepository
      .createQueryBuilder('h')
      .select(`"h"."${userColumn}"::text`, 'key')
      .addSelect('COUNT(*)::int', 'count')
      .where(`"h"."${statusColumn}" NOT IN (:...closedStatuses)`, {
        closedStatuses: ['DISCHARGED', 'TRANSFERRED'],
      })
      .andWhere(`"h"."${userColumn}"::text IN (:...structureIds)`, {
        structureIds: structureIds.map((x) => String(x)),
      })
      .groupBy(`"h"."${userColumn}"`)
      .getRawMany<{ key: string; count: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(String(row.key), Number(row.count || 0));
    }
    return map;
  }

  private buildLimitMetric(
    limitValue: number | null | undefined,
    usedValue: number,
    alertThresholdPercent: number,
  ) {
    const used = Number(usedValue || 0);
    const isUnlimitedLimit =
      typeof limitValue === 'number' &&
      Number.isFinite(limitValue) &&
      limitValue < 0;
    const hasLimit =
      typeof limitValue === 'number' &&
      Number.isFinite(limitValue) &&
      limitValue > 0;
    const limit = hasLimit ? Number(limitValue) : isUnlimitedLimit ? -1 : null;
    const usagePercent = hasLimit
      ? Number(((used / (limit as number)) * 100).toFixed(2))
      : null;

    let state: 'ok' | 'near_limit' | 'over_limit' | 'unlimited' = 'unlimited';
    if (hasLimit) {
      if (used > (limit as number)) state = 'over_limit';
      else if ((usagePercent || 0) >= alertThresholdPercent)
        state = 'near_limit';
      else state = 'ok';
    }

    return {
      used,
      limit,
      usagePercent,
      remaining: hasLimit
        ? Math.max((limit as number) - used, 0)
        : isUnlimitedLimit
          ? -1
          : null,
      state,
    };
  }

  private buildQuotaUsageIndex(quotaUsages: QuotaUsage[]): Map<string, number> {
    return new Map(
      quotaUsages.map((quota: QuotaUsage) => [
        `${quota.userId}:${quota.module}`,
        Number(quota.usedCount || 0),
      ]),
    );
  }

  private getQuotaUsageCount(
    quotaUsageIndex: Map<string, number>,
    userId: number,
    module: QuotaModuleType,
  ): number {
    return quotaUsageIndex.get(`${userId}:${module}`) ?? 0;
  }

  private buildQuotaUsageSummary(
    limitValue: number | null | undefined,
    usedValue: number,
  ) {
    const metric = this.buildLimitMetric(limitValue, usedValue, 80);

    return {
      used: metric.used,
      limit: metric.limit,
      usagePercent: metric.usagePercent ?? 0,
      exceeded: metric.state === 'over_limit',
    };
  }

  private async getGroupedAmountByProp(
    repository: Repository<any>,
    alias: string,
    groupProperty: string,
    amountProperties: string[],
    dateProperty: string,
    fromDate: Date,
    toDate: Date,
  ): Promise<Map<string, number>> {
    const dateColumn = this.getDbColumn(repository, dateProperty);
    const groupColumn = this.getDbColumn(repository, groupProperty);
    const amountColumns = amountProperties.map((p) =>
      this.getDbColumn(repository, p),
    );
    const amountExpr = amountColumns
      .map((col) => `COALESCE("${alias}"."${col}"::numeric, 0)`)
      .join(' + ');

    const rows = await repository
      .createQueryBuilder(alias)
      .select(`"${alias}"."${groupColumn}"::text`, 'key')
      .addSelect(`ROUND(SUM(${amountExpr})::numeric, 2)`, 'amount')
      .where(`"${alias}"."${dateColumn}" BETWEEN :from AND :to`, {
        from: fromDate,
        to: toDate,
      })
      .andWhere(`"${alias}"."${groupColumn}" IS NOT NULL`)
      .groupBy(`"${alias}"."${groupColumn}"`)
      .getRawMany<{ key: string; amount: string }>();

    const map = new Map<string, number>();
    for (const row of rows) {
      map.set(String(row.key), Number(row.amount || 0));
    }
    return map;
  }

  private async listUserAccounts(query: OwnerQuery) {
    const qb = this.userRepository
      .createQueryBuilder('u')
      .select([
        'u.id',
        'u.publicId',
        'u.email',
        'u.username',
        'u.legalName',
        'u.role',
        'u.emailVerified',
        'u.isActive',
        'u.isDeleted',
        'u.createdAt',
        'u.updatedAt',
      ]);

    if (query.status === 'active') {
      qb.andWhere('u.isActive = true AND u.isDeleted = false');
    } else if (query.status === 'blocked') {
      qb.andWhere('(u.isActive = false OR u.isDeleted = true)');
    }

    if (query.search) {
      qb.andWhere(
        '(u.email ILIKE :search OR u.username ILIKE :search OR u.legalName ILIKE :search)',
        {
          search: `%${query.search}%`,
        },
      );
    }

    const users = await qb.orderBy('u.createdAt', 'DESC').getMany();

    return users.map((u: User) => ({
      accountType: 'user',
      id: u.id,
      publicId: u.publicId,
      email: u.email,
      displayName: u.legalName || u.username,
      role: u.role,
      status: u.isActive && !u.isDeleted ? 'active' : 'blocked',
      emailVerified: u.emailVerified,
      createdAt: u.createdAt,
      updatedAt: u.updatedAt,
      metadata: {
        username: u.username,
        legalName: u.legalName,
      },
    }));
  }

  private async listStaffAccounts(query: OwnerQuery) {
    const qb = this.identityRepository
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.authAccount', 'a')
      .leftJoinAndSelect('i.memberships', 'm')
      .leftJoinAndSelect('m.roles', 'r')
      .select([
        'i.id',
        'i.email',
        'i.fullName',
        'i.verified',
        'i.deletionRequested',
        'i.createdAt',
        'i.updatedAt',
        'a.id',
        'a.email',
        'a.isActive',
        'a.failedAttempts',
        'a.lockedUntil',
        'm.id',
        'm.structureId',
        'm.status',
        'r.id',
        'r.role',
      ]);

    if (query.search) {
      qb.andWhere('(i.email ILIKE :search OR i.fullName ILIKE :search)', {
        search: `%${query.search}%`,
      });
    }

    const identities = await qb.orderBy('i.createdAt', 'DESC').getMany();

    const mapped = identities.map((identity: any) => {
      const isLocked =
        !!identity.authAccount?.lockedUntil &&
        new Date(identity.authAccount.lockedUntil) > new Date();
      const hasSuspendedMembership = (identity.memberships || []).some(
        (m: StaffMembership) => m.status === MembershipStatus.SUSPENDED,
      );

      let status: 'active' | 'blocked' | 'suspended' = 'active';
      if (hasSuspendedMembership) {
        status = 'suspended';
      }
      if (
        isLocked ||
        !identity.authAccount?.isActive ||
        identity.deletionRequested
      ) {
        status = 'blocked';
      }

      return {
        accountType: 'staff',
        id: identity.id,
        publicId: identity.id,
        email: identity.email || identity.authAccount?.email,
        displayName: identity.fullName,
        role:
          identity.memberships
            ?.flatMap((m: StaffMembership) =>
              (m.roles || []).map((r: MembershipRole) => r.role),
            )
            .join(', ') || 'N/A',
        status,
        emailVerified: identity.verified,
        createdAt: identity.createdAt,
        updatedAt: identity.updatedAt,
        metadata: {
          lockedUntil: identity.authAccount?.lockedUntil || null,
          failedAttempts: identity.authAccount?.failedAttempts || 0,
          memberships: (identity.memberships || []).map(
            (m: StaffMembership) => ({
              id: m.id,
              structureId: m.structureId,
              status: m.status,
              roles: (m.roles || []).map((r: MembershipRole) => r.role),
            }),
          ),
        },
      };
    });

    if (query.status === 'active') {
      return mapped.filter((item: any) => item.status === 'active');
    }
    if (query.status === 'blocked') {
      return mapped.filter((item: any) => item.status === 'blocked');
    }
    if (query.status === 'suspended') {
      return mapped.filter((item: any) => item.status === 'suspended');
    }

    return mapped;
  }

  // ========== SUBSCRIPTIONS QUOTAS REPORTING ==========

  /**
   * Tableau de bord global d'utilisation des quotas
   */
  async getSubscriptionsUsageDashboard() {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const plans = await this.subscriptionPlanRepository.find();
    const plansUsage = [];

    for (const plan of plans) {
      const subscriptions = await this.subscriptionRepository.find({
        where: { planId: plan.id },
      });

      const quotaUsages = await this.subscriptionQuotaUsageRepository.find({
        where: { month, year, planId: plan.id },
        relations: ['plan'],
      });

      const stats = this.aggregateQuotaStats(quotaUsages, plan);

      plansUsage.push({
        planName: plan.displayName,
        planType: plan.name,
        activeSubscriptions: subscriptions.length,
        quotaStats: stats,
        monthYearPeriod: `${year}-${String(month).padStart(2, '0')}`,
      });
    }

    return {
      timestamp: new Date().toISOString(),
      period: `${year}-${String(month).padStart(2, '0')}`,
      summary: {
        totalSubscriptions: await this.subscriptionRepository.count(),
        totalUsers: await this.userRepository.count(),
        plansUsage,
      },
    };
  }

  /**
   * Alertes de dépassement de quotas (> 80%)
   */
  async getSubscriptionsWarnings() {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const allQuotaUsages = await this.subscriptionQuotaUsageRepository.find({
      where: { month, year },
      relations: ['plan'],
    });

    const warnings = [];

    for (const usage of allQuotaUsages) {
      const plan = usage.plan;
      if (!plan) continue;

      const quotaChecks = [
        { name: 'Staff', used: usage.usedStaff, limit: plan.quotaStaff },
        {
          name: 'Patients',
          used: usage.usedPatients,
          limit: plan.quotaPatients,
        },
        {
          name: 'Consultations',
          used: usage.usedConsultations,
          limit: plan.quotaConsultations,
        },
        {
          name: 'IA Consultations',
          used: usage.usedIaConsultation,
          limit: plan.quotaIaConsultation,
        },
        {
          name: 'Hospitalizations',
          used: usage.usedHospitalizations,
          limit: plan.quotaHospitalizations,
        },
        {
          name: 'IA Hospitalizations',
          used: usage.usedIaHospitalisation,
          limit: plan.quotaIaHospitalisation,
        },
      ];

      for (const check of quotaChecks) {
        if (!check.limit) continue;

        const percentage = (check.used / check.limit) * 100;
        if (percentage >= 80) {
          warnings.push({
            userId: usage.userId,
            planName: plan.displayName,
            quotaType: check.name,
            used: check.used,
            limit: check.limit,
            percentage: Math.round(percentage),
            severity: percentage >= 100 ? 'critical' : 'warning',
            timestamp: new Date().toISOString(),
          });
        }
      }
    }

    return {
      period: `${year}-${String(month).padStart(2, '0')}`,
      totalWarnings: warnings.length,
      warnings: warnings.sort((a, b) => b.percentage - a.percentage),
    };
  }

  /**
   * Rapports d'utilisation agrégés par plan tarifaire
   */
  async getSubscriptionsReportsByPlan(month?: number, year?: number) {
    const now = new Date();
    const queryMonth = month || now.getMonth() + 1;
    const queryYear = year || now.getFullYear();

    const plans = await this.subscriptionPlanRepository.find();
    const reports = [];

    for (const plan of plans) {
      const subscriptions = await this.subscriptionRepository.find({
        where: { planId: plan.id },
      });

      const quotaUsages = await this.subscriptionQuotaUsageRepository.find({
        where: { month: queryMonth, year: queryYear, planId: plan.id },
        relations: ['plan'],
      });

      const stats = this.aggregateQuotaStats(quotaUsages, plan);

      reports.push({
        planName: plan.displayName,
        planType: plan.name,
        priceUsd: plan.priceUsd,
        activeSubscriptions: subscriptions.length,
        totalStructures: subscriptions.length,
        quotaStats: stats,
      });
    }

    return {
      period: `${queryYear}-${String(queryMonth).padStart(2, '0')}`,
      reports,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Export mensuel des rapports d'utilisation (format CSV-ready)
   */
  async getSubscriptionsMonthlyExport(month?: number, year?: number) {
    const now = new Date();
    const queryMonth = month || now.getMonth() + 1;
    const queryYear = year || now.getFullYear();

    const allQuotaUsages = await this.subscriptionQuotaUsageRepository.find({
      where: { month: queryMonth, year: queryYear },
      relations: ['plan'],
    });

    const exportData = allQuotaUsages.map((usage: SubscriptionQuotaUsage) => ({
      userId: usage.userId,
      planName: usage.plan?.displayName || 'N/A',
      period: `${queryYear}-${String(queryMonth).padStart(2, '0')}`,
      quotas: {
        staff: { used: usage.usedStaff, limit: usage.plan?.quotaStaff },
        patients: {
          used: usage.usedPatients,
          limit: usage.plan?.quotaPatients,
        },
        consultations: {
          used: usage.usedConsultations,
          limit: usage.plan?.quotaConsultations,
        },
        iaConsultations: {
          used: usage.usedIaConsultation,
          limit: usage.plan?.quotaIaConsultation,
        },
        hospitalizations: {
          used: usage.usedHospitalizations,
          limit: usage.plan?.quotaHospitalizations,
        },
        iaHospitalizations: {
          used: usage.usedIaHospitalisation,
          limit: usage.plan?.quotaIaHospitalisation,
        },
      },
    }));

    return {
      period: `${queryYear}-${String(queryMonth).padStart(2, '0')}`,
      totalRecords: exportData.length,
      data: exportData,
      exportedAt: new Date().toISOString(),
      format: 'csv-ready',
    };
  }

  /**
   * Détails d'une structure: usage quotas + état abonnement
   */
  async getSubscriptionsStructureUsage(
    structureId: number,
    from?: string,
    to?: string,
  ) {
    const subscription = await this.subscriptionRepository.findOne({
      where: { userId: structureId },
    });

    if (!subscription) {
      return {
        structureId,
        message: 'Aucun abonnement trouvé',
        subscription: null,
      };
    }

    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    const quotaUsage = await this.subscriptionQuotaUsageRepository.findOne({
      where: { userId: structureId, month, year },
      relations: ['plan'],
    });

    const plan = await this.subscriptionPlanRepository.findOne({
      where: { id: subscription.planId },
    });

    return {
      structureId,
      subscription: {
        planName: plan?.displayName || 'N/A',
        planType: subscription.planType,
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
      },
      quotaUsage: quotaUsage || {
        message: 'Aucun usage enregistré pour cette période',
      },
      monthYearPeriod: `${year}-${String(month).padStart(2, '0')}`,
    };
  }

  /**
   * Agréger les statistiques de quotas
   */
  private aggregateQuotaStats(
    quotaUsages: SubscriptionQuotaUsage[],
    plan: SubscriptionPlan,
  ) {
    if (quotaUsages.length === 0) {
      return {
        totalUsersTracked: 0,
        averageQuotaUsage: {},
        message: "Aucune donnée d'utilisation pour cette période",
      };
    }

    const stats = {
      staff: { used: 0, limit: plan.quotaStaff },
      patients: { used: 0, limit: plan.quotaPatients },
      consultations: { used: 0, limit: plan.quotaConsultations },
      iaConsultations: { used: 0, limit: plan.quotaIaConsultation },
      hospitalizations: { used: 0, limit: plan.quotaHospitalizations },
      iaHospitalizations: { used: 0, limit: plan.quotaIaHospitalisation },
    };

    for (const usage of quotaUsages) {
      stats.staff.used += usage.usedStaff || 0;
      stats.patients.used += usage.usedPatients || 0;
      stats.consultations.used += usage.usedConsultations || 0;
      stats.iaConsultations.used += usage.usedIaConsultation || 0;
      stats.hospitalizations.used += usage.usedHospitalizations || 0;
      stats.iaHospitalizations.used += usage.usedIaHospitalisation || 0;
    }

    return {
      totalUsersTracked: quotaUsages.length,
      aggregatedUsage: Object.entries(stats).reduce((acc, [key, val]) => {
        acc[key] = {
          totalUsed: val.used,
          quotaPerUser: plan.isEnterprise ? 'Illimité' : val.limit,
          averagePerUser: Math.round(val.used / quotaUsages.length),
        };
        return acc;
      }, {} as any),
    };
  }

  // ========== PHASE 3: APPROBATION MANUELLE DES STRUCTURES ==========

  /**
   * Approuver une structure en attente
   * - Passe le statut à APPROVED
   * - Envoie l'email de vérification
   * - Enregistre l'audit
   */
  async approveStructure(
    structureId: number,
    adminUser: any,
  ): Promise<{ message: string; structureId: number }> {
    const structure = await this.userRepository.findOne({
      where: { id: structureId, role: UserRole.USER },
    });

    if (!structure) {
      throw new NotFoundException('Structure introuvable.');
    }

    if (structure.approvalStatus !== ApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        `Cette structure n'est pas en attente d'approbation (statut actuel: ${structure.approvalStatus}).`,
      );
    }

    const before = { approvalStatus: structure.approvalStatus };

    structure.approvalStatus = ApprovalStatus.APPROVED;
    structure.approvedBy = adminUser?.id || adminUser?.userId || null;
    structure.approvedAt = new Date();

    await this.userRepository.save(structure);

    // Audit log
    await this.logOwnerBillingAction(adminUser, {
      endpoint: '/owner-control/structures/approve',
      targetType: 'structure',
      targetId: String(structureId),
      operation: 'structure_approved',
      reason: 'Approbation manuelle par admin',
      before,
      after: { approvalStatus: structure.approvalStatus },
    });

    // Envoyer l'email de vérification et la notification système
    try {
      if (this.emailService) {
        await this.emailService.sendVerificationEmail(structure.email);
      }

      if (this.notificationService) {
        await this.notificationService.createNotification({
          userId: structure.id,
          type: NotificationType.STRUCTURE_APPROVED,
          priority: NotificationPriority.HIGH,
          title: 'Compte structure approuvé',
          message:
            'Votre structure a été approuvée. Vérifiez votre email pour activer votre compte.',
          data: {
            structureId: structure.id,
            approvalStatus: structure.approvalStatus,
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Échec de l'envoi de la suite d'approbation pour la structure ${structureId}:`,
        error,
      );
    }

    return {
      message: `Structure ${structureId} approuvée avec succès.`,
      structureId,
    };
  }

  /**
   * Rejeter une structure en attente
   * - Passe le statut à REJECTED
   * - Désactive le compte
   * - Enregistre le motif de rejet
   * - Enregistre l'audit
   */
  async rejectStructure(
    structureId: number,
    adminUser: any,
    reason: string,
  ): Promise<{ message: string; structureId: number }> {
    const structure = await this.userRepository.findOne({
      where: { id: structureId, role: UserRole.USER },
    });

    if (!structure) {
      throw new NotFoundException('Structure introuvable.');
    }

    if (structure.approvalStatus !== ApprovalStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        `Cette structure n'est pas en attente d'approbation (statut actuel: ${structure.approvalStatus}).`,
      );
    }

    if (!reason || reason.trim().length === 0) {
      throw new BadRequestException('Un motif de rejet est requis.');
    }

    const before = { approvalStatus: structure.approvalStatus };

    structure.approvalStatus = ApprovalStatus.REJECTED;
    structure.rejectionReason = reason.trim();
    structure.isActive = false;
    structure.approvedBy = adminUser?.id || adminUser?.userId || null;

    await this.userRepository.save(structure);

    // Audit log
    await this.logOwnerBillingAction(adminUser, {
      endpoint: '/owner-control/structures/reject',
      targetType: 'structure',
      targetId: String(structureId),
      operation: 'structure_rejected',
      reason: reason,
      before,
      after: {
        approvalStatus: structure.approvalStatus,
        rejectionReason: structure.rejectionReason,
      },
    });

    try {
      if (this.emailService) {
        await this.emailService.sendStructureRejectionEmail(structure.email, {
          username: structure.username || structure.legalName || structure.name,
          structureName: structure.legalName || structure.name,
          rejectionReason: reason.trim(),
        });
      }

      if (this.notificationService) {
        await this.notificationService.createNotification({
          userId: structure.id,
          type: NotificationType.STRUCTURE_REJECTED,
          priority: NotificationPriority.HIGH,
          title: 'Compte structure rejeté',
          message:
            'Votre demande d’inscription a été rejetée. Consultez votre email pour plus de détails.',
          data: {
            structureId: structure.id,
            rejectionReason: reason.trim(),
          },
        });
      }
    } catch (error) {
      this.logger.warn(
        `Échec de l'envoi de la suite de rejet pour la structure ${structureId}:`,
        error,
      );
    }

    return {
      message: `Structure ${structureId} rejetée.`,
      structureId,
    };
  }
}
