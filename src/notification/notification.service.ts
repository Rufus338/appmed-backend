import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { MessageInterStructure } from '../message-interstructure/message-interstructure.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { User } from '../user/user.entity';
import {
  Notification,
  NotificationType,
  NotificationPriority,
} from './notification.entity';
import { NotificationGateway } from './notification.gateway';

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private static readonly LIST_TTL_MS = 15_000;
  private static readonly COUNT_TTL_MS = 10_000;

  constructor(
    @InjectRepository(Notification)
    private notificationRepo: Repository<Notification>,
    @InjectRepository(StaffMembership)
    private membershipRepo: Repository<StaffMembership>,
    @InjectRepository(User)
    private userRepo: Repository<User>,
    @Inject(forwardRef(() => NotificationGateway))
    private notificationGateway: NotificationGateway,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /**
   * Créer une notification
   */
  async createNotification(data: {
    userId?: number;
    membershipId?: string;
    type: NotificationType;
    priority?: NotificationPriority;
    title: string;
    message: string;
    data?: Record<string, any>;
    link?: string;
  }): Promise<Notification> {
    const notification = this.notificationRepo.create({
      userId: data.userId,
      membershipId: data.membershipId,
      type: data.type,
      priority: data.priority || NotificationPriority.MEDIUM,
      title: data.title,
      message: data.message,
      data: data.data,
      link: data.link,
      read: false,
    });

    const saved = await this.notificationRepo.save(notification);
    await this.invalidateNotificationCaches(
      saved.userId ?? undefined,
      saved.membershipId ?? undefined,
    );
    this.logger.log(
      `[NOTIFICATION] Notification créée: id=${saved.id}, userId=${saved.userId}, membershipId=${saved.membershipId}, title="${saved.title}"`,
    );

    // Envoyer via WebSocket après sauvegarde
    if (data.membershipId && data.userId) {
      this.logger.log(
        `[NOTIFICATION] Envoi WebSocket: userId=${data.userId}, membershipId=${data.membershipId}`,
      );
      this.notificationGateway.notify(data.userId, data.membershipId, saved);
    } else if (data.membershipId) {
      this.logger.log(
        `[NOTIFICATION] Envoi WebSocket: membershipId=${data.membershipId} seulement`,
      );
      this.notificationGateway.notifyMembership(data.membershipId, saved);
    } else if (data.userId) {
      this.logger.log(
        `[NOTIFICATION] Envoi WebSocket: userId=${data.userId} seulement`,
      );
      this.notificationGateway.notifyUser(data.userId, saved);
    } else {
      this.logger.warn(
        `[NOTIFICATION] ⚠️ Aucun userId ni membershipId pour envoyer la notification`,
      );
    }

    return saved;
  }

  /**
   * Notifier un transfert de patient
   */
  async notifyTransferMessage(message: MessageInterStructure) {
    let membershipsToNotify: StaffMembership[] = [];

    // Si un membership précis est ciblé (via receiverStaffMembership si disponible)
    if (message.receiverStaffMembershipId) {
      const targeted = await this.membershipRepo.findOne({
        where: { id: message.receiverStaffMembershipId },
        relations: ['identity', 'roles'],
      });
      if (targeted) {
        membershipsToNotify = [targeted];
      }
    } else if (message.receiverUser) {
      // Notifier tous les ADMIN et MEDECIN de la structure destinataire
      membershipsToNotify = await this.membershipRepo.find({
        where: {
          structureId: message.receiverUser.publicId,
          status: 'ACTIVE' as any,
        },
        relations: ['identity', 'roles'],
      });

      // Filtrer pour ne garder que les membres avec rôles ADMIN ou MEDECIN
      membershipsToNotify = membershipsToNotify.filter((m) =>
        m.roles.some(
          (r) =>
            r.role === StaffRole.ADMIN_HOPITAL ||
            r.role === StaffRole.MEDECIN_DIRECTEUR ||
            r.role === StaffRole.MEDECIN_CHEF_SERVICE ||
            r.role === StaffRole.MEDECIN_SUPERVISEUR ||
            r.role === StaffRole.MEDECIN_SIMPLE,
        ),
      );
    }

    const notifications: Notification[] = [];

    for (const membership of membershipsToNotify) {
      const notification = await this.createNotification({
        membershipId: membership.id,
        userId: message.receiverUser?.id,
        type: NotificationType.TRANSFER,
        priority: NotificationPriority.HIGH,
        title: `Transfert de patient`,
        message: `Nouveau transfert de patient reçu de ${message.senderUser?.email || 'structure externe'}`,
        data: {
          messageId: message.id,
          patientId: message.patient?.id,
          senderUserId: message.senderUser?.id,
          receiverUserId: message.receiverUser?.id,
        },
        link: `/transfers/${message.id}`,
      });
      notifications.push(notification);

      // Envoyer via WebSocket
      this.notificationGateway.notify(
        message.receiverUser?.id,
        membership.id,
        notification,
      );

      this.logger.log(
        `Notification envoyée à : ${membership.identity?.email || membership.id}`,
      );
    }

    return notifications;
  }

  /**
   * Notifier une mise à jour de statut
   */
  async notifyStatusUpdate(message: MessageInterStructure) {
    // Notifier l'émetteur du transfert
    if (message.senderUser) {
      const notification = await this.createNotification({
        userId: message.senderUser.id,
        type: NotificationType.STATUS_UPDATE,
        priority: NotificationPriority.MEDIUM,
        title: `Statut du transfert mis à jour`,
        message: `Le transfert #${message.id} a le statut : ${message.status}`,
        data: {
          messageId: message.id,
          status: message.status,
        },
        link: `/transfers/${message.id}`,
      });

      // Envoyer via WebSocket
      this.notificationGateway.notifyUser(message.senderUser.id, notification);
    }

    // Notifier le destinataire si un membership est ciblé
    if (message.receiverStaffMembershipId && message.receiverUser) {
      const notification = await this.createNotification({
        membershipId: message.receiverStaffMembershipId,
        userId: message.receiverUser.id,
        type: NotificationType.STATUS_UPDATE,
        priority: NotificationPriority.MEDIUM,
        title: `Statut du transfert mis à jour`,
        message: `Le transfert #${message.id} a le statut : ${message.status}`,
        data: {
          messageId: message.id,
          status: message.status,
        },
        link: `/transfers/${message.id}`,
      });
      this.notificationGateway.notify(
        message.receiverUser.id,
        message.receiverStaffMembershipId,
        notification,
      );
    }

    this.logger.log(
      `Statut du transfert mis à jour : ${message.status} (Transfert #${message.id})`,
    );
  }

  /**
   * Récupérer les notifications d'un utilisateur/staff
   */
  async getNotifications(
    userId?: number,
    membershipId?: string,
    options?: { limit?: number; unreadOnly?: boolean },
  ): Promise<Notification[]> {
    const scope = this.getScopeKey(userId, membershipId);
    const version = await this.getScopeCacheVersion(scope);
    const cacheKey = `notifications:v${version}:${scope}:list:${options?.limit || 50}:${options?.unreadOnly ? 1 : 0}`;
    const cached = await this.cacheManager.get<Notification[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const query = this.notificationRepo.createQueryBuilder('notification');

    // Rechercher par userId ET/OU membershipId si les deux sont fournis
    if (userId && membershipId) {
      query.where(
        '(notification.userId = :userId OR notification.membershipId = :membershipId)',
        { userId, membershipId },
      );
    } else if (userId) {
      query.where('notification.userId = :userId', { userId });
    } else if (membershipId) {
      query.where('notification.membershipId = :membershipId', {
        membershipId,
      });
    } else {
      return [];
    }

    if (options?.unreadOnly) {
      query.andWhere('notification.read = false');
    }

    query.orderBy('notification.createdAt', 'DESC').limit(options?.limit || 50);

    const notifications = await query.getMany();
    this.logger.log(
      `[GET_NOTIFICATIONS] Recherche: userId=${userId}, membershipId=${membershipId}, found=${notifications.length}, unreadOnly=${options?.unreadOnly}`,
    );
    if (notifications.length > 0 && notifications[0]) {
      const first = notifications[0];
      this.logger.log(
        `[GET_NOTIFICATIONS] Première notification: id=${first.id}, type=${first.type}, userId=${first.userId}, membershipId=${first.membershipId}`,
      );
    }

    await this.cacheManager.set(
      cacheKey,
      notifications,
      NotificationService.LIST_TTL_MS,
    );

    return notifications;
  }

  /**
   * Marquer une notification comme lue
   */
  async markAsRead(
    notificationId: number,
    userId?: number,
    membershipId?: string,
  ): Promise<Notification> {
    const notification = await this.notificationRepo.findOne({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new Error('Notification non trouvée');
    }

    // Vérifier que l'utilisateur/membership a le droit de lire cette notification
    // Une notification peut avoir userId ET/OU membershipId
    // L'utilisateur peut y accéder si l'un ou l'autre correspond
    let hasAccess = false;

    // Si la notification a un userId, vérifier que le userId fourni correspond
    if (
      notification.userId !== null &&
      userId &&
      notification.userId === userId
    ) {
      hasAccess = true;
    }

    // Si la notification a un membershipId, vérifier que le membershipId fourni correspond
    if (
      notification.membershipId !== null &&
      membershipId &&
      notification.membershipId === membershipId
    ) {
      hasAccess = true;
    }

    // Si aucun des deux ne correspond, refuser l'accès
    if (!hasAccess) {
      this.logger.warn(
        `Accès refusé pour notification ${notificationId}: userId=${userId}, membershipId=${membershipId}, notif.userId=${notification.userId}, notif.membershipId=${notification.membershipId}`,
      );
      throw new Error('Accès refusé');
    }

    notification.read = true;
    notification.readAt = new Date();
    const saved = await this.notificationRepo.save(notification);
    await this.invalidateNotificationCaches(
      saved.userId ?? undefined,
      saved.membershipId ?? undefined,
    );
    return saved;
  }

  /**
   * Marquer toutes les notifications comme lues
   */
  async markAllAsRead(userId?: number, membershipId?: string): Promise<number> {
    const query = this.notificationRepo.createQueryBuilder('notification');

    if (userId) {
      query.where('notification.userId = :userId', { userId });
    } else if (membershipId) {
      query.where('notification.membershipId = :membershipId', {
        membershipId,
      });
    } else {
      return 0;
    }

    query.andWhere('notification.read = false');

    const result = await query
      .update()
      .set({
        read: true,
        readAt: () => 'CURRENT_TIMESTAMP',
      })
      .execute();

    await this.invalidateNotificationCaches(userId, membershipId);

    return result.affected || 0;
  }

  /**
   * Supprimer une notification
   */
  async deleteNotification(
    notificationId: number,
    userId?: number,
    membershipId?: string,
  ): Promise<void> {
    const notification = await this.notificationRepo.findOne({
      where: { id: notificationId },
    });

    if (!notification) {
      throw new Error('Notification non trouvée');
    }

    // Vérifier que l'utilisateur/membership a le droit de supprimer cette notification
    // Autoriser si soit userId correspond, soit membershipId correspond
    const isAuthorized =
      (userId && notification.userId === userId) ||
      (membershipId && notification.membershipId === membershipId);

    if (!isAuthorized) {
      throw new Error('Accès refusé');
    }

    await this.notificationRepo.remove(notification);
    await this.invalidateNotificationCaches(
      notification.userId ?? undefined,
      notification.membershipId ?? undefined,
    );
  }

  /**
   * Compter les notifications non lues
   */
  async countUnread(userId?: number, membershipId?: string): Promise<number> {
    const scope = this.getScopeKey(userId, membershipId);
    const version = await this.getScopeCacheVersion(scope);
    const cacheKey = `notifications:v${version}:${scope}:count-unread`;
    const cached = await this.cacheManager.get<number>(cacheKey);
    if (typeof cached === 'number') {
      return cached;
    }

    const query = this.notificationRepo.createQueryBuilder('notification');

    // Rechercher par userId ET/OU membershipId si les deux sont fournis
    if (userId && membershipId) {
      query.where(
        '(notification.userId = :userId OR notification.membershipId = :membershipId)',
        { userId, membershipId },
      );
    } else if (userId) {
      query.where('notification.userId = :userId', { userId });
    } else if (membershipId) {
      query.where('notification.membershipId = :membershipId', {
        membershipId,
      });
    } else {
      return 0;
    }

    query.andWhere('notification.read = false');

    const count = await query.getCount();
    this.logger.log(
      `[COUNT_UNREAD] userId=${userId}, membershipId=${membershipId}, count=${count}`,
    );

    await this.cacheManager.set(
      cacheKey,
      count,
      NotificationService.COUNT_TTL_MS,
    );

    return count;
  }

  private getScopeKey(userId?: number, membershipId?: string): string {
    return `u:${userId ?? '-'}:m:${membershipId ?? '-'}`;
  }

  private async getScopeCacheVersion(scopeKey: string): Promise<number> {
    const versionKey = `notifications:cache-version:${scopeKey}`;
    const version = await this.cacheManager.get<number>(versionKey);
    if (typeof version === 'number' && Number.isFinite(version)) {
      return version;
    }

    await this.cacheManager.set(versionKey, 1, 24 * 60 * 60 * 1000);
    return 1;
  }

  private async bumpScopeCacheVersion(scopeKey: string): Promise<void> {
    const versionKey = `notifications:cache-version:${scopeKey}`;
    const current = await this.getScopeCacheVersion(scopeKey);
    await this.cacheManager.set(versionKey, current + 1, 24 * 60 * 60 * 1000);
  }

  private async invalidateNotificationCaches(
    userId?: number,
    membershipId?: string,
  ): Promise<void> {
    const scopes = new Set<string>();

    if (userId !== undefined && membershipId !== undefined) {
      scopes.add(this.getScopeKey(userId, membershipId));
      scopes.add(this.getScopeKey(userId, undefined));
      scopes.add(this.getScopeKey(undefined, membershipId));
    } else if (userId !== undefined) {
      scopes.add(this.getScopeKey(userId, undefined));
    } else if (membershipId !== undefined) {
      scopes.add(this.getScopeKey(undefined, membershipId));
    }

    await Promise.all(
      Array.from(scopes).map((scope) => this.bumpScopeCacheVersion(scope)),
    );
  }
}
