// src/subscription/services/subscription-monthly-report.service.ts
// Service pour générer et envoyer les rapports mensuels d'utilisation

import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QuotaUsage } from '../quota-usage.entity';
import { SubscriptionPlan } from '../subscription-plan.entity';
import { Subscription } from '../subscription.entity';
import { User } from '../../user/user.entity';
import { EmailService } from '../../email/email.service';

@Injectable()
export class SubscriptionMonthlyReportService {
  private readonly logger = new Logger(SubscriptionMonthlyReportService.name);

  constructor(
    @InjectRepository(QuotaUsage)
    private readonly quotaUsageRepo: Repository<QuotaUsage>,
    @InjectRepository(SubscriptionPlan)
    private readonly planRepo: Repository<SubscriptionPlan>,
    @InjectRepository(Subscription)
    private readonly subscriptionRepo: Repository<Subscription>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly emailService: EmailService,
  ) {}

  /**
   * Envoyer les rapports mensuels aux utilisateurs (1er du mois à 8h00 UTC+2)
   */
  @Cron('0 6 1 * *', {
    timeZone: 'Africa/Lubumbashi',
    name: 'monthly-report-scheduler',
  })
  async sendMonthlyReports(): Promise<void> {
    this.logger.log('🔄 Début de l\'envoi des rapports mensuels...');

    try {
      const lastMonth = new Date();
      lastMonth.setMonth(lastMonth.getMonth() - 1);
      const month = lastMonth.getMonth() + 1;
      const year = lastMonth.getFullYear();

      // Récupérer tous les quotas utilisés le mois dernier
      const allQuotaUsages = await this.quotaUsageRepo.find({
        where: { month, year },
        relations: ['plan'],
      });

      if (allQuotaUsages.length === 0) {
        this.logger.log(
          '✅ Aucun rapport à envoyer pour cette période',
        );
        return;
      }

      // Grouper par utilisateur
      const userReports = new Map<number, QuotaUsage>();
      for (const usage of allQuotaUsages) {
        userReports.set(usage.userId, usage);
      }

      // Envoyer les rapports
      let successCount = 0;
      let failureCount = 0;

      for (const [userId, quotaUsage] of userReports.entries()) {
        try {
          await this.sendUserMonthlyReport(
            userId,
            quotaUsage,
            month,
            year,
          );
          successCount++;
        } catch (error) {
          this.logger.error(
            `Erreur lors de l\'envoi du rapport pour user ${userId}: ${error}`,
          );
          failureCount++;
        }
      }

      this.logger.log(
        `✅ Envoi des rapports mensuels terminé: ${successCount} succès, ${failureCount} échecs`,
      );
    } catch (error) {
      this.logger.error(
        'Erreur lors de l\'envoi des rapports mensuels:',
        error,
      );
    }
  }

  /**
   * Envoyer le rapport mensuel pour un utilisateur spécifique
   */
  private async sendUserMonthlyReport(
    userId: number,
    quotaUsage: QuotaUsage,
    month: number,
    year: number,
  ): Promise<void> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
    });

    if (!user || !user.email) {
      this.logger.warn(
        `Utilisateur ${userId} introuvable ou sans email`,
      );
      return;
    }

    const subscription = await this.subscriptionRepo.findOne({
      where: { userId },
    });

    if (!subscription) {
      this.logger.warn(
        `Aucun abonnement trouvé pour utilisateur ${userId}`,
      );
      return;
    }

    const plan = quotaUsage.plan;

    // Skip report if plan is not available
    if (!plan) {
      this.logger.warn(
        `Aucun plan disponible pour l'utilisation de quota userId=${userId}, période ${year}-${String(month).padStart(2, '0')}`,
      );
      return;
    }

    // Construire le contenu du rapport
    const reportContent = this.buildMonthlyReportHtml(
      user,
      quotaUsage,
      plan,
      month,
      year,
    );

    // Envoyer l'email
    try {
      await this.emailService.sendEmail({
        to: user.email,
        subject: `Rapport mensuel d'utilisation - ${plan.displayName}`,
        html: reportContent,
      });

      this.logger.log(
        `✅ Rapport envoyé à ${user.email} pour période ${year}-${String(month).padStart(2, '0')}`,
      );
    } catch (error) {
      this.logger.error(
        `Erreur lors de l\'envoi de l\'email à ${user.email}:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Construire le contenu HTML du rapport mensuel
   */
  private buildMonthlyReportHtml(
    user: User,
    quotaUsage: QuotaUsage,
    plan: SubscriptionPlan,
    month: number,
    year: number,
  ): string {
    const monthName = new Date(year, month - 1).toLocaleString('fr-FR', {
      month: 'long',
      year: 'numeric',
    });

    const getPercentage = (used: number, limit: number | null) => {
      if (!limit || limit === null) return 'Illimité';
      return `${Math.round((used / limit) * 100)}%`;
    };

    const getStatusColor = (percentage: string) => {
      if (percentage === 'Illimité') return '#4CAF50';
      const percent = parseInt(percentage);
      if (percent >= 100) return '#f44336';
      if (percent >= 80) return '#ff9800';
      return '#4CAF50';
    };

    const buildQuotaRow = (name: string, used: number, limit: number | null) => {
      const percentage = getPercentage(used, limit);
      const color = getStatusColor(percentage);
      return `
        <tr>
          <td style="padding: 12px;">${name}</td>
          <td style="padding: 12px; text-align: center;">${used}</td>
          <td style="padding: 12px; text-align: center;">${limit === null ? 'Illimité' : limit}</td>
          <td style="padding: 12px; text-align: center; color: ${color}; font-weight: bold;">${percentage}</td>
        </tr>
      `;
    };

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Helvetica Neue', sans-serif; color: #333; line-height: 1.6; }
    .container { max-width: 600px; margin: 0 auto; padding: 20px; }
    .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; }
    .header h1 { margin: 0; font-size: 24px; }
    .header p { margin: 5px 0 0 0; opacity: 0.9; }
    .section { margin-bottom: 20px; }
    .section h2 { font-size: 18px; color: #667eea; border-bottom: 2px solid #667eea; padding-bottom: 10px; }
    table { width: 100%; border-collapse: collapse; margin: 15px 0; }
    th { background: #f5f5f5; padding: 12px; text-align: left; font-weight: 600; border-bottom: 2px solid #ddd; }
    tr:hover { background: #fafafa; }
    .status-ok { color: #4CAF50; font-weight: bold; }
    .status-warning { color: #ff9800; font-weight: bold; }
    .status-critical { color: #f44336; font-weight: bold; }
    .footer { text-align: center; padding: 20px; color: #999; font-size: 12px; border-top: 1px solid #ddd; margin-top: 30px; }
    .alert { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 15px 0; border-radius: 4px; }
    .alert-critical { background: #f8d7da; border-left-color: #f44336; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📊 Rapport d'Utilisation Mensuel</h1>
      <p>${plan.displayName} • ${monthName}</p>
    </div>

    <div class="section">
      <h2>👋 Bonjour ${user.name || 'Utilisateur'},</h2>
      <p>Voici votre rapport d'utilisation pour le mois de ${monthName}.</p>
    </div>

    <div class="section">
      <h2>📈 Résumé de votre abonnement</h2>
      <table>
        <tr>
          <td><strong>Plan actuel:</strong></td>
          <td>${plan.displayName}</td>
        </tr>
        <tr>
          <td><strong>Tarif mensuel:</strong></td>
          <td>$${plan.priceUsd}/mois</td>
        </tr>
        <tr>
          <td><strong>Période:</strong></td>
          <td>${monthName}</td>
        </tr>
      </table>
    </div>

    <div class="section">
      <h2>📊 Utilisation des quotas</h2>
      <table>
        <thead>
          <tr>
            <th>Ressource</th>
            <th>Utilisé</th>
            <th>Limite</th>
            <th>Utilisation</th>
          </tr>
        </thead>
        <tbody>
          ${buildQuotaRow('Staff', quotaUsage.usedStaff, plan.quotaStaff)}
          ${buildQuotaRow('Patients', quotaUsage.usedPatients, plan.quotaPatients)}
          ${buildQuotaRow('Consultations', quotaUsage.usedConsultations, plan.quotaConsultations)}
          ${buildQuotaRow('IA - Consultations', quotaUsage.usedIaConsultation, plan.quotaIaConsultation)}
          ${buildQuotaRow('Hospitalisations', quotaUsage.usedHospitalizations, plan.quotaHospitalizations)}
          ${buildQuotaRow('IA - Hospitalisations', quotaUsage.usedIaHospitalisation, plan.quotaIaHospitalisation)}
        </tbody>
      </table>
    </div>

    ${this.getAlertSection(quotaUsage, plan)}

    <div class="section">
      <h2>💡 Conseils</h2>
      <ul>
        <li>Vérifiez vos quotas régulièrement via le tableau de bord</li>
        <li>Contactez-nous pour des extensions ou une upgrade de plan</li>
        <li>Les quotas sont réinitialisés le 1er du mois à 00h00 (UTC+2)</li>
      </ul>
    </div>

    <div class="footer">
      <p>© MediQora - Rapport généré automatiquement le ${new Date().toLocaleDateString('fr-FR')}</p>
      <p>Pour toute question: contact@mediqora.com | +243 981 877 500</p>
    </div>
  </div>
</body>
</html>
    `;
  }

  /**
   * Générer la section d'alerte si nécessaire
   */
  private getAlertSection(
    quotaUsage: QuotaUsage,
    plan: SubscriptionPlan,
  ): string {
    const alerts = [];

    if (plan.quotaStaff && quotaUsage.usedStaff >= plan.quotaStaff * 0.8) {
      alerts.push(
        `Staff: ${Math.round((quotaUsage.usedStaff / plan.quotaStaff) * 100)}% utilisé`,
      );
    }

    if (
      plan.quotaConsultations &&
      quotaUsage.usedConsultations >= plan.quotaConsultations * 0.8
    ) {
      alerts.push(
        `Consultations: ${Math.round((quotaUsage.usedConsultations / plan.quotaConsultations) * 100)}% utilisé`,
      );
    }

    if (alerts.length === 0) return '';

    return `
      <div class="section">
        <h2>⚠️ Alertes</h2>
        <div class="alert">
          <strong>Vos quotas approchent de la limite:</strong>
          <ul>
            ${alerts.map((alert) => `<li>${alert}</li>`).join('')}
          </ul>
          <p>Envisagez une upgrade de votre plan ou achetez des extensions de quota.</p>
        </div>
      </div>
    `;
  }

  /**
   * Générer un rapport d'utilisation pour une période spécifique (manuel)
   */
  async generateReportForPeriod(month: number, year: number) {
    this.logger.log(
      `📋 Génération du rapport pour ${year}-${String(month).padStart(2, '0')}...`,
    );

    const quotaUsages = await this.quotaUsageRepo.find({
      where: { month, year },
      relations: ['plan'],
    });

    const report = {
      period: `${year}-${String(month).padStart(2, '0')}`,
      totalUsersTracked: quotaUsages.length,
      generatedAt: new Date().toISOString(),
      data: quotaUsages.map((usage: typeof quotaUsages[0]) => ({
        userId: usage.userId,
        planName: usage.plan?.displayName,
        quotas: {
          staff: usage.usedStaff,
          patients: usage.usedPatients,
          consultations: usage.usedConsultations,
          iaConsultations: usage.usedIaConsultation,
          hospitalizations: usage.usedHospitalizations,
          iaHospitalizations: usage.usedIaHospitalisation,
        },
      })),
    };

    this.logger.log(
      `✅ Rapport généré: ${report.totalUsersTracked} utilisateurs`,
    );

    return report;
  }
}
