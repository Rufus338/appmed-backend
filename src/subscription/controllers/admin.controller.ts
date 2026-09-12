// src/subscription/controllers/admin.controller.ts
// Endpoint admin pour voir l'usage des quotas par structure

import {
  Controller,
  Get,
  Query,
  Req,
  Logger,
  BadRequestException,
  Param,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UseStaffGuards } from '../../staff/decorators/use-staff-guards.decorator';
import { RequiredRoles } from '../../security/guards/role-based.guard';
import { SUBSCRIPTION_MANAGE_ROLES } from '../../staff/permissions/role-groups';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { Subscription } from '../subscription.entity';
import { QuotaUsage } from '../quota-usage.entity';
import { User } from '../../user/user.entity';
import { SubscriptionPlan } from '../subscription-plan.entity';

@ApiTags('Subscription - Admin')
@Controller('admin/subscriptions')
@UseStaffGuards()
@ApiBearerAuth('JWT')
@RequiredRoles(...SUBSCRIPTION_MANAGE_ROLES)
export class AdminSubscriptionController {
  private readonly logger = new Logger(AdminSubscriptionController.name);

  constructor(
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(QuotaUsage)
    private readonly quotaUsageRepo: Repository<QuotaUsage>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
  ) {}

  /**
   * Obtenir le tableau de bord d'usage global
   * GET /admin/subscriptions/usage
   */
  @Get('usage')
  @ApiOperation({
    summary: 'Tableau de bord global: usage des quotas',
    description: 'Vue d\'ensemble de l\'utilisation des quotas par plan',
  })
  async getGlobalUsageDashboard(@Req() req: any) {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // Récupérer tous les plans
    const plans = await this.planRepo.find();

    // Pour chaque plan, récupérer les subscriptions et quotas
    const plansUsage = [];

    for (const plan of plans) {
      const subscriptions = await this.subscriptionRepo.find({
        where: { planId: plan.id },
      });

      const quotaUsages = await this.quotaUsageRepo.find({
        where: {
          month,
          year,
          planId: plan.id,
        },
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
        totalSubscriptions: (
          await this.subscriptionRepo.count()
        ),
        totalUsers: await this.userRepo.count(),
        plansUsage,
      },
    };
  }

  /**
   * Obtenir l'usage détaillé pour une structure/user spécifique
   * GET /admin/subscriptions/usage/:userId
   */
  @Get('usage/:userId')
  @ApiOperation({
    summary: 'Usage détaillé pour une structure',
    description: 'Détails des quotas utilisés par une structure spécifique',
  })
  async getUserUsageDetails(
    @Param('userId') userId: string,
    @Query('month') month?: number,
    @Query('year') year?: number,
  ) {
    const userIdNum = parseInt(userId, 10);
    if (isNaN(userIdNum)) {
      throw new BadRequestException('User ID invalide');
    }

    const now = new Date();
    const queryMonth = month || now.getMonth() + 1;
    const queryYear = year || now.getFullYear();

    // Récupérer le subscription de l'utilisateur
    const subscription = await this.subscriptionRepo.findOne({
      where: { userId: userIdNum },
    });

    if (!subscription) {
      return {
        userId: userIdNum,
        message: 'Aucun abonnement trouvé',
        subscription: null,
      };
    }

    // Récupérer l'usage pour le mois
    const quotaUsage = await this.quotaUsageRepo.findOne({
      where: {
        userId: userIdNum,
        month: queryMonth,
        year: queryYear,
      },
      relations: ['plan'],
    });

    const plan = await this.planRepo.findOne({
      where: { id: subscription.planId },
    });

    return {
      userId: userIdNum,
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
      monthYearPeriod: `${queryYear}-${String(queryMonth).padStart(2, '0')}`,
    };
  }

  /**
   * Récupérer les alertes de dépassement/warning
   * GET /admin/subscriptions/warnings
   */
  @Get('warnings')
  @ApiOperation({
    summary: 'Alertes de dépassement de quotas',
    description: 'Liste des structures ayant dépassé 80% des quotas',
  })
  async getQuotaWarnings() {
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    // Récupérer tous les quotas pour le mois actuel
    const allQuotaUsages = await this.quotaUsageRepo.find({
      where: { month, year },
      relations: ['plan'],
    });

    const warnings = [];

    for (const usage of allQuotaUsages) {
      const plan = usage.plan;
      if (!plan) continue;

      // Vérifier chaque quota
      const quotaChecks = [
        {
          name: 'Staff',
          used: usage.usedStaff,
          limit: plan.quotaStaff,
          key: 'staff',
        },
        {
          name: 'Patients',
          used: usage.usedPatients,
          limit: plan.quotaPatients,
          key: 'patients',
        },
        {
          name: 'Consultations',
          used: usage.usedConsultations,
          limit: plan.quotaConsultations,
          key: 'consultations',
        },
        {
          name: 'IA Consultations',
          used: usage.usedIaConsultation,
          limit: plan.quotaIaConsultation,
          key: 'ia_consultations',
        },
        {
          name: 'Hospitalizations',
          used: usage.usedHospitalizations,
          limit: plan.quotaHospitalizations,
          key: 'hospitalizations',
        },
        {
          name: 'IA Hospitalizations',
          used: usage.usedIaHospitalisation,
          limit: plan.quotaIaHospitalisation,
          key: 'ia_hospitalizations',
        },
      ];

      for (const check of quotaChecks) {
        if (check.limit === null || check.limit === 0) continue; // Skip unlimited quotas

        const percentage = (check.used / check.limit) * 100;

        // Alert if > 80%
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
   * Récupérer les rapports d'utilisation par plan
   * GET /admin/subscriptions/reports/by-plan
   */
  @Get('reports/by-plan')
  @ApiOperation({
    summary: 'Rapports d\'utilisation par plan',
    description: 'Statistiques d\'utilisation agrégées par plan tarifaire',
  })
  async getReportsByPlan(
    @Query('month') month?: number,
    @Query('year') year?: number,
  ) {
    const now = new Date();
    const queryMonth = month || now.getMonth() + 1;
    const queryYear = year || now.getFullYear();

    const plans = await this.planRepo.find();
    const reports = [];

    for (const plan of plans) {
      const subscriptions = await this.subscriptionRepo.find({
        where: { planId: plan.id },
      });

      const quotaUsages = await this.quotaUsageRepo.find({
        where: {
          month: queryMonth,
          year: queryYear,
          planId: plan.id,
        },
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
   * Récupérer les rapports d'utilisation mensuels pour export
   * GET /admin/subscriptions/reports/monthly-export
   */
  @Get('reports/monthly-export')
  @ApiOperation({
    summary: 'Export mensuel des rapports d\'utilisation',
    description: 'Données mensuelles pour export/billing',
  })
  async getMonthlyExportReport(
    @Query('month') month?: number,
    @Query('year') year?: number,
  ) {
    const now = new Date();
    const queryMonth = month || now.getMonth() + 1;
    const queryYear = year || now.getFullYear();

    const allQuotaUsages = await this.quotaUsageRepo.find({
      where: {
        month: queryMonth,
        year: queryYear,
      },
      relations: ['plan'],
    });

    const exportData = allQuotaUsages.map((usage: typeof allQuotaUsages[0]) => ({
      userId: usage.userId,
      planName: usage.plan?.displayName || 'N/A',
      period: `${queryYear}-${String(queryMonth).padStart(2, '0')}`,
      quotas: {
        staff: { used: usage.usedStaff, limit: usage.plan?.quotaStaff },
        patients: { used: usage.usedPatients, limit: usage.plan?.quotaPatients },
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
   * Aggrege les statistiques de quotas
   */
  private aggregateQuotaStats(quotaUsages: QuotaUsage[], plan: SubscriptionPlan) {
    if (quotaUsages.length === 0) {
      return {
        totalUsersTracked: 0,
        averageQuotaUsage: {},
        message: 'Aucune donnée d\'utilisation pour cette période',
      };
    }

    const stats = {
      staff: { used: 0, limit: plan.quotaStaff, count: 0 },
      patients: { used: 0, limit: plan.quotaPatients, count: 0 },
      consultations: {
        used: 0,
        limit: plan.quotaConsultations,
        count: 0,
      },
      iaConsultations: {
        used: 0,
        limit: plan.quotaIaConsultation,
        count: 0,
      },
      hospitalizations: {
        used: 0,
        limit: plan.quotaHospitalizations,
        count: 0,
      },
      iaHospitalizations: {
        used: 0,
        limit: plan.quotaIaHospitalisation,
        count: 0,
      },
    };

    for (const usage of quotaUsages) {
      stats.staff.used += usage.usedStaff || 0;
      stats.patients.used += usage.usedPatients || 0;
      stats.consultations.used += usage.usedConsultations || 0;
      stats.iaConsultations.used += usage.usedIaConsultation || 0;
      stats.hospitalizations.used += usage.usedHospitalizations || 0;
      stats.iaHospitalizations.used +=
        usage.usedIaHospitalisation || 0;
    }

    return {
      totalUsersTracked: quotaUsages.length,
      aggregatedUsage: Object.entries(stats).reduce(
        (acc, [key, val]) => {
          acc[key] = {
            totalUsed: val.used,
            quotaPerUser: plan.isEnterprise ? 'Illimité' : val.limit,
            averagePerUser: Math.round(val.used / quotaUsages.length),
          };
          return acc;
        },
        {} as any,
      ),
    };
  }
}
