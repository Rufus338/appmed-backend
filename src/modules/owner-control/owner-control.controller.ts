import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  Query,
  Req,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { OwnerControlService } from './owner-control.service';
import {
  PlanType,
  SubscriptionBillingCycle,
  SubscriptionModulesEnabled,
} from '../../subscription/subscription.entity';

@ApiTags('Owner Control Tower')
@Controller('owner-control')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('JWT')
export class OwnerControlController {
  constructor(private readonly ownerControlService: OwnerControlService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Vue globale propriétaire',
    description:
      'KPIs globaux users/staff/audit/blocages. Réservé au compte user admin.',
  })
  async getOverview(@Req() req: any) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getOverview();
  }

  @Get('accounts')
  @ApiOperation({
    summary: 'Lister tous les comptes',
    description:
      'Liste unifiée des comptes user + staff avec filtres statut/recherche/pagination.',
  })
  async listAccounts(
    @Req() req: any,
    @Query('type') type?: 'all' | 'user' | 'staff',
    @Query('status') status?: 'all' | 'active' | 'blocked' | 'suspended',
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);

    return this.ownerControlService.listAccounts({
      type,
      status,
      search,
      page: Number(page || 1),
      limit: Number(limit || 25),
    });
  }

  @Get('activity')
  @ApiOperation({
    summary: 'Activité globale',
    description:
      'Timeline cross-plateforme depuis audit_logs avec filtres temporels et succès/échec.',
  })
  async getActivity(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('success') success?: 'true' | 'false',
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getActivity({
      from,
      to,
      limit: Number(limit || 100),
      success,
    });
  }

  @Get('blockers')
  @ApiOperation({
    summary: 'Blocages opérationnels',
    description:
      'Expose les comptes bloqués, comptes lockés, memberships suspendus et erreurs audit récentes.',
  })
  async getBlockers(@Req() req: any) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getBlockers();
  }

  @Get('structures')
  @ApiOperation({
    summary: 'Liste toutes les structures',
    description:
      'Affiche toutes les structures (hospitaux, cliniques, etc.) avec leur statut, nombre de patients et consultations.',
  })
  async getStructures(
    @Req() req: any,
    @Query('status') status?: 'all' | 'active' | 'deleted',
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('includeAdmins') includeAdmins?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getStructures({
      status,
      search,
      page: Number(page || 1),
      limit: Number(limit || 50),
      includeAdmins: includeAdmins === 'true',
    });
  }

  @Get('analytics/daily-overview')
  @ApiOperation({
    summary: 'KPIs journaliers multi-modules',
    description:
      'Agrégations globales par jour sur consultations, patients, examens, ordonnances, hospitalisations, chirurgies, factures et paiements.',
  })
  async getDailyOverview(@Req() req: any, @Query('days') days?: string) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getDailyOverview(Number(days || 30));
  }

  @Get('analytics/by-hospital')
  @ApiOperation({
    summary: 'Performance globale par hôpital',
    description:
      'Classement cross-structures (volumes modules + revenu facturation) sur une période.',
  })
  async getByHospital(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getAnalyticsByHospital({
      from,
      to,
      limit: Number(limit || 100),
    });
  }

  @Get('analytics/by-user')
  @ApiOperation({
    summary: 'Performance globale par utilisateur',
    description:
      'Top utilisateurs/staff selon activité et créations de ressources (consultations, patients, etc.).',
  })
  async getByUser(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getAnalyticsByUser({
      from,
      to,
      limit: Number(limit || 100),
    });
  }

  @Get('analytics/business')
  @ApiOperation({
    summary: 'Analytics business abonnement',
    description:
      'Expose conversion WhatsApp, renouvellements, churn, expirations et usage par module pour le pilotage produit.',
  })
  async getBusinessAnalytics(@Req() req: any, @Query('days') days?: string) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getBusinessAnalytics(Number(days || 30));
  }

  @Get('billing/tenants')
  @ApiOperation({
    summary: 'Vue globale abonnements/paiements',
    description:
      'Expose état abonnements, délais, et consommation par structure pour support opérationnel owner.',
  })
  async getBillingTenants(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getBillingTenants({
      status,
      search,
      page: Number(page || 1),
      limit: Number(limit || 50),
    });
  }

  @Get('billing/issues')
  @ApiOperation({
    summary: 'Anomalies paiement / accès',
    description:
      'Met en évidence les structures à risque (past_due, unpaid, accès bloqués récents liés à abonnement).',
  })
  async getBillingIssues(@Req() req: any) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getBillingIssues();
  }

  @Get('billing/webhook-journal')
  @ApiOperation({
    summary: 'Journal technique webhooks paiement',
    description:
      'Historique des webhooks Stripe/Flutterwave/PayPal traités (reçus/succès/erreurs) pour supervision owner.',
  })
  async getBillingWebhookJournal(
    @Req() req: any,
    @Query('provider') provider?: 'stripe' | 'flutterwave' | 'paypal',
    @Query('stage') stage?: 'received' | 'processed' | 'failed',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getBillingWebhookJournal({
      provider,
      stage,
      from,
      to,
      limit: Number(limit || 200),
    });
  }

  @Get('billing/governance')
  @ApiOperation({
    summary: 'Gouvernance billing (limites vs consommation)',
    description:
      'Compare la consommation réelle par structure aux limites du plan (staff, patients, consultations mensuelles, hospitalisations actives, chirurgies mensuelles).',
  })
  async getBillingGovernance(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('alertThresholdPercent') alertThresholdPercent?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getBillingGovernance({
      from,
      to,
      status,
      search,
      page: Number(page || 1),
      limit: Number(limit || 50),
      alertThresholdPercent: Number(alertThresholdPercent || 80),
    });
  }

  @Post('billing/unlock')
  @ApiOperation({
    summary: 'Déblocage manuel owner',
    description:
      'Permet de débloquer manuellement un compte/abonnement avec justification et traçabilité audit.',
  })
  async manualUnlock(
    @Req() req: any,
    @Body()
    body: {
      targetType: 'user' | 'staff-auth' | 'membership' | 'subscription';
      targetId: string;
      reason: string;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.manualUnlock(req.user, body);
  }

  @Post('billing/structure-access')
  @ApiOperation({
    summary: "Activation/Désactivation manuelle d'une structure",
    description:
      "Permet d'activer ou désactiver une structure spécifique (compte user) avec justification et audit.",
  })
  async setStructureAccess(
    @Req() req: any,
    @Body()
    body: {
      structureId: number;
      isActive: boolean;
      reason: string;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.setStructureAccess(req.user, body);
  }

  @Post('billing/staff-access')
  @ApiOperation({
    summary: "Activation/Désactivation complète d'un staff",
    description:
      'Active/désactive le compte auth staff et suspend/réactive ses memberships pour un blocage complet.',
  })
  async setStaffAccess(
    @Req() req: any,
    @Body()
    body: {
      identityId: string;
      isActive: boolean;
      reason: string;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.setStaffAccess(req.user, body);
  }

  @Post('billing/structure-access/bulk')
  @ApiOperation({
    summary: 'Activation/Désactivation en masse des structures',
    description:
      'Permet un basculement global des structures (toutes ou filtrées) pour pilotes terrain sans provider de paiement.',
  })
  async setStructureAccessBulk(
    @Req() req: any,
    @Body()
    body: {
      isActive: boolean;
      reason: string;
      applyTo?: 'all' | 'active' | 'inactive';
      excludeAdmin?: boolean;
      limit?: number;
      dryRun?: boolean;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.setStructureAccessBulk(req.user, body);
  }

  @Post('billing/subscription/status')
  @ApiOperation({
    summary: 'Forcer un statut abonnement manuellement',
    description:
      "Permet d'activer/désactiver manuellement un abonnement de structure en attendant la mise en place Stripe/PayPal.",
  })
  async setSubscriptionStatus(
    @Req() req: any,
    @Body()
    body: {
      structureId: number;
      status:
        | 'active'
        | 'canceled'
        | 'past_due'
        | 'unpaid'
        | 'trialing'
        | 'incomplete'
        | 'incomplete_expired';
      reason: string;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.setSubscriptionStatus(req.user, body);
  }

  @Post('billing/subscription/status/bulk')
  @ApiOperation({
    summary: 'Forcer en masse le statut abonnement',
    description:
      'Permet de basculer le statut abonnement pour plusieurs structures (toutes, par statut courant, ou par plan).',
  })
  async setSubscriptionStatusBulk(
    @Req() req: any,
    @Body()
    body: {
      status:
        | 'active'
        | 'canceled'
        | 'past_due'
        | 'unpaid'
        | 'trialing'
        | 'incomplete'
        | 'incomplete_expired';
      reason: string;
      applyTo?: 'all' | 'status' | 'plan';
      currentStatus?:
        | 'active'
        | 'canceled'
        | 'past_due'
        | 'unpaid'
        | 'trialing'
        | 'incomplete'
        | 'incomplete_expired';
      planType?: PlanType;
      limit?: number;
      dryRun?: boolean;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.setSubscriptionStatusBulk(req.user, body);
  }

  @Post('billing/plan/activate')
  @ApiOperation({
    summary: 'Activer un plan payant pour une structure',
    description:
      'Transition une structure de TRIALING → ACTIVE et applique les limites du plan sélectionné avec cycle mensuel ou annuel.',
  })
  async activatePlan(
    @Req() req: any,
    @Body()
    body: {
      structureId: number;
      planType: 'starter' | 'professional' | 'pro_plus' | 'enterprise' | 'free';
      billingCycle?: SubscriptionBillingCycle | 'monthly' | 'yearly';
      reason: string;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.activatePlan(req.user, body);
  }

  @Post('billing/subscription/modules')
  @ApiOperation({
    summary: 'Activer/désactiver les modules d’une structure',
    description:
      'Met à jour les drapeaux modulesEnabled de la structure pour laisser le module visible tout en contrôlant son activation effective.',
  })
  async setSubscriptionModules(
    @Req() req: any,
    @Body()
    body: {
      structureId: number;
      modulesEnabled: Partial<SubscriptionModulesEnabled>;
      reason: string;
      proofReference?: string;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.setSubscriptionModules(req.user, body);
  }

  @Post('billing/extensions/ia')
  @ApiOperation({
    summary: 'Ajouter une extension de quota IA',
    description:
      "Ajoute manuellement 100 requêtes IA (5$) à une structure. Valable jusqu'à la fin du mois.",
  })
  async addIaExtension(
    @Req() req: any,
    @Body()
    body: {
      structureId: number;
    },
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.addIaExtension(req.user, body);
  }

  @Get('billing/structure-usage')
  @ApiOperation({
    summary: "Détail quotas + usage d'une structure",
    description:
      "Expose l'état d'abonnement, limites, consommation réelle et usage IA (consultation/suivi) pour une structure.",
  })
  async getStructureUsage(
    @Req() req: any,
    @Query('structureId') structureId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getStructureUsage({
      structureId: Number(structureId),
      from,
      to,
    });
  }

  @Get('health/apis')
  @ApiOperation({
    summary: 'Santé des APIs',
    description:
      'Taux d’échec et latence par endpoint sur la période demandée.',
  })
  async getApiHealth(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getApiHealth({
      from,
      to,
      limit: Number(limit || 50),
    });
  }

  @Get('health/roles')
  @ApiOperation({
    summary: 'Santé RBAC (rôles/permissions)',
    description:
      'Agrège les refus d’accès pour identifier les rôles/profils en anomalie.',
  })
  async getRoleHealth(
    @Req() req: any,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getRoleHealth({
      from,
      to,
      limit: Number(limit || 200),
    });
  }
  // ========== SUBSCRIPTIONS QUOTAS REPORTING ==========

  @Get('subscriptions/usage')
  @ApiOperation({
    summary: 'Tableau de bord global: usage des quotas',
    description: "Vue d'ensemble de l'utilisation des quotas par plan",
  })
  async getSubscriptionsUsageDashboard(@Req() req: any) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getSubscriptionsUsageDashboard();
  }

  @Get('subscriptions/warnings')
  @ApiOperation({
    summary: 'Alertes de dépassement de quotas',
    description: 'Liste des structures ayant dépassé 80% des quotas',
  })
  async getSubscriptionsWarnings(@Req() req: any) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getSubscriptionsWarnings();
  }

  @Get('subscriptions/reports/by-plan')
  @ApiOperation({
    summary: "Rapports d'utilisation par plan",
    description: "Statistiques d'utilisation agrégées par plan tarifaire",
  })
  async getSubscriptionsReportsByPlan(
    @Req() req: any,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getSubscriptionsReportsByPlan(
      month ? parseInt(month, 10) : undefined,
      year ? parseInt(year, 10) : undefined,
    );
  }

  @Get('subscriptions/reports/monthly-export')
  @ApiOperation({
    summary: "Export mensuel des rapports d'utilisation",
    description: 'Données mensuelles pour export/billing',
  })
  async getSubscriptionsMonthlyExport(
    @Req() req: any,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getSubscriptionsMonthlyExport(
      month ? parseInt(month, 10) : undefined,
      year ? parseInt(year, 10) : undefined,
    );
  }

  @Get('subscriptions/structure-usage')
  @ApiOperation({
    summary: "Détail quotas + usage d'une structure",
    description:
      "Expose l'état d'abonnement, limites, consommation réelle et usage IA (consultation/suivi) pour une structure.",
  })
  async getSubscriptionsStructureUsage(
    @Req() req: any,
    @Query('structureId') structureId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.getSubscriptionsStructureUsage(
      parseInt(structureId, 10),
      from,
      to,
    );
  }

  // ========== PHASE 3: APPROBATION MANUELLE DES STRUCTURES ==========

  @Post('structures/:id/approve')
  @ApiOperation({
    summary: 'Approuver une structure en attente',
    description:
      "Passe le statut à APPROVED, envoie l'email de vérification et débloque le compte.",
  })
  async approveStructure(@Req() req: any, @Param('id') id: string) {
    this.ownerControlService.assertOwnerAccess(req.user);
    return this.ownerControlService.approveStructure(
      parseInt(id, 10),
      req.user,
    );
  }

  @Post('structures/:id/reject')
  @ApiOperation({
    summary: 'Rejeter une structure en attente',
    description:
      'Passe le statut à REJECTED, désactive le compte et enregistre le motif de rejet.',
  })
  async rejectStructure(
    @Req() req: any,
    @Param('id') id: string,
    @Body('reason') reason: string,
  ) {
    this.ownerControlService.assertOwnerAccess(req.user);
    if (!reason || reason.trim().length === 0) {
      throw new BadRequestException('Un motif de rejet est requis.');
    }
    return this.ownerControlService.rejectStructure(
      parseInt(id, 10),
      req.user,
      reason,
    );
  }
}
