import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { SubscriptionService } from './subscription.service';
import { Subscription, PlanType, SubscriptionStatus } from './subscription.entity';
import { NotificationService } from '../notification/notification.service';
import {
  NotificationLog,
  SubscriptionReminderEventType,
} from './notification-log.entity';
import {
  NotificationPriority,
  NotificationType,
} from '../notification/notification.entity';
import { TrackingService } from './tracking.service';

@Injectable()
export class SubscriptionExpirationScheduler {
  private readonly logger = new Logger(SubscriptionExpirationScheduler.name);

  constructor(
    private readonly subscriptionService: SubscriptionService,
    @InjectRepository(Subscription)
    private readonly subscriptionRepository: Repository<Subscription>,
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>,
    private readonly notificationService: NotificationService,
    private readonly trackingService: TrackingService,
  ) {}

  /**
   * Vérifie chaque heure les abonnements manuels expirés (>30 jours)
   * et les marque en EXPIRED.
   */
  @Cron('0 0 * * * *')
  async handleExpiredManualSubscriptions(): Promise<void> {
    try {
      const result =
        await this.subscriptionService.processExpiredManualSubscriptions();
      if (result.downgraded > 0) {
        this.logger.warn(
          `⏱️ ${result.downgraded} abonnement(s) marqué(s) expiré(s) (checkés=${result.checked}).`,
        );
      } else {
        this.logger.debug(
          `Vérification abonnements expirés terminée (checkés=${result.checked}, expirés=0).`,
        );
      }
    } catch (error: any) {
      this.logger.error(
        `Erreur tâche expiration abonnements: ${error?.message || error}`,
      );
    }
  }

  @Cron('0 5 0 * * *')
  async handleSubscriptionExpiryReminders(): Promise<void> {
    try {
      const result = await this.dispatchSubscriptionExpiryReminders();

      if (result.sent > 0) {
        this.logger.warn(
          `🔔 ${result.sent} rappel(s) abonnement envoyés (candidats=${result.checked}).`,
        );
      } else {
        this.logger.debug(
          `Rappels abonnement quotidiens terminés (candidats=${result.checked}, envoyés=0).`,
        );
      }
    } catch (error: any) {
      this.logger.error(
        `Erreur tâche rappels abonnement: ${error?.message || error}`,
      );
    }
  }

  async dispatchSubscriptionExpiryReminders(): Promise<{
    checked: number;
    sent: number;
  }> {
    const now = new Date();
    const maxDate = new Date(now);
    maxDate.setDate(maxDate.getDate() + 7);

    const candidates = await this.subscriptionRepository
      .createQueryBuilder('subscription')
      .leftJoinAndSelect('subscription.user', 'user')
      .where('subscription.planType != :freePlan', { freePlan: PlanType.FREE })
      .andWhere('subscription.currentPeriodEnd IS NOT NULL')
      .andWhere('subscription.currentPeriodEnd <= :maxDate', { maxDate })
      .andWhere('subscription.status IN (:...statuses)', {
        statuses: [
          SubscriptionStatus.ACTIVE,
          SubscriptionStatus.CANCELED,
          SubscriptionStatus.PAST_DUE,
          SubscriptionStatus.UNPAID,
          SubscriptionStatus.TRIALING,
          SubscriptionStatus.EXPIRED,
        ],
      })
      .orderBy('subscription.currentPeriodEnd', 'ASC')
      .getMany();

    let sent = 0;

    const remindersToProcess = candidates
      .map((subscription) => ({
        subscription,
        reminderType: this.resolveReminderType(subscription, now),
      }))
      .filter(
        (
          item,
        ): item is {
          subscription: Subscription;
          reminderType: SubscriptionReminderEventType;
        } => Boolean(item.reminderType),
      );

    if (!remindersToProcess.length) {
      return {
        checked: candidates.length,
        sent,
      };
    }

    const firstReminder = remindersToProcess[0];
    if (!firstReminder) {
      return {
        checked: candidates.length,
        sent,
      };
    }

    const minWindowStart = remindersToProcess.reduce(
      (minDate, { subscription }) => {
        const periodStart =
          subscription.currentPeriodStart || subscription.createdAt;
        return periodStart < minDate ? periodStart : minDate;
      },
      firstReminder.subscription.currentPeriodStart ||
        firstReminder.subscription.createdAt,
    );

    const targetUserIds = Array.from(
      new Set(remindersToProcess.map(({ subscription }) => subscription.userId)),
    );
    const targetTypes = Array.from(
      new Set(remindersToProcess.map(({ reminderType }) => reminderType)),
    );

    const existingLogs = await this.notificationLogRepository.find({
      where: {
        userId: In(targetUserIds),
        type: In(targetTypes),
        sentAt: MoreThanOrEqual(minWindowStart),
      },
      select: ['id', 'userId', 'type', 'sentAt'],
    });

    for (const { subscription, reminderType } of remindersToProcess) {
      const periodStart = subscription.currentPeriodStart || subscription.createdAt;
      const alreadySent = existingLogs.some(
        (log) =>
          log.userId === subscription.userId &&
          log.type === reminderType &&
          log.sentAt >= periodStart,
      );

      if (alreadySent) {
        continue;
      }

      const structureName =
        subscription.user?.legalName ||
        subscription.user?.name ||
        `Structure ${subscription.userId}`;
      const content = this.buildReminderContent(subscription, reminderType);

      const baseTrackingPayload = {
        userId: subscription.userId,
        planType: subscription.planType,
        billingCycle: subscription.billingCycle,
        daysRemaining: subscription.getDaysRemaining(),
        structureName,
      };

      await Promise.all([
        this.notificationService.createNotification({
          userId: subscription.userId,
          type: NotificationType.REMINDER,
          priority: content.priority,
          title: content.title,
          message: content.message,
          data: {
            reminderType,
            daysRemaining: subscription.getDaysRemaining(),
            planType: subscription.planType,
            billingCycle: subscription.billingCycle,
            structureName,
          },
          link: '/subscription/manage',
        }),
        this.notificationLogRepository.save(
          this.notificationLogRepository.create({
            userId: subscription.userId,
            type: reminderType,
          }),
        ),
        this.trackingService.record(reminderType, baseTrackingPayload),
        ...(reminderType ===
        SubscriptionReminderEventType.SUBSCRIPTION_EXPIRED
          ? [
              this.trackingService.recordSubscriptionExpired(
                subscription.userId,
                {
                  planType: subscription.planType,
                  billingCycle: subscription.billingCycle,
                  daysRemaining: 0,
                  structureName,
                },
              ),
            ]
          : []),
      ]);

      existingLogs.push({
        id: 0,
        userId: subscription.userId,
        type: reminderType,
        sentAt: new Date(),
      } as NotificationLog);

      sent += 1;
    }

    return {
      checked: candidates.length,
      sent,
    };
  }

  private resolveReminderType(
    subscription: Subscription,
    now: Date,
  ): SubscriptionReminderEventType | null {
    if (!subscription.currentPeriodEnd) {
      return null;
    }

    const isExpired = subscription.currentPeriodEnd.getTime() <= now.getTime();
    if (isExpired) {
      return SubscriptionReminderEventType.SUBSCRIPTION_EXPIRED;
    }

    const daysRemaining = subscription.getDaysRemaining();

    if (daysRemaining === 7) {
      return SubscriptionReminderEventType.EXPIRY_WARNING_7;
    }

    if (daysRemaining === 3) {
      return SubscriptionReminderEventType.EXPIRY_WARNING_3;
    }

    if (daysRemaining === 1) {
      return SubscriptionReminderEventType.EXPIRY_WARNING_1;
    }

    return null;
  }

  private buildReminderContent(
    subscription: Subscription,
    reminderType: SubscriptionReminderEventType,
  ): {
    title: string;
    message: string;
    priority: NotificationPriority;
  } {
    const structureName =
      subscription.user?.legalName ||
      subscription.user?.name ||
      `Structure ${subscription.userId}`;

    switch (reminderType) {
      case SubscriptionReminderEventType.EXPIRY_WARNING_7:
        return {
          title: 'Votre abonnement expire dans 7 jours',
          message: `${structureName}, votre abonnement ${String(subscription.planType || '').toUpperCase()} arrive à échéance dans 7 jours. Renouvelez maintenant pour éviter toute interruption.`,
          priority: NotificationPriority.MEDIUM,
        };
      case SubscriptionReminderEventType.EXPIRY_WARNING_3:
        return {
          title: 'Votre abonnement expire dans 3 jours',
          message: `${structureName}, plus que 3 jours avant l'expiration de votre abonnement. Un renouvellement anticipé vous évite toute coupure.`,
          priority: NotificationPriority.HIGH,
        };
      case SubscriptionReminderEventType.EXPIRY_WARNING_1:
        return {
          title: 'Votre abonnement expire demain',
          message: `${structureName}, votre abonnement expire demain. Renouvelez-le aujourd'hui pour garder un accès fluide à MediQora.`,
          priority: NotificationPriority.URGENT,
        };
      case SubscriptionReminderEventType.SUBSCRIPTION_EXPIRED:
      default:
        return {
          title: 'Votre abonnement a expiré',
          message: `${structureName}, votre abonnement a expiré. Renouvelez-le maintenant pour reprendre vos activités sans friction.`,
          priority: NotificationPriority.URGENT,
        };
    }
  }
}
