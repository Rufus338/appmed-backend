import {
  Controller,
  Get,
  Patch,
  Delete,
  Param,
  Query,
  ParseIntPipe,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { RequireDepartmentScope } from '../staff/guards/department-scope.guard';
import { GetMembership } from '../staff/decorators/get-membership.decorator';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { NOTIFICATION_READ_ROLES } from '../staff/permissions/role-groups';
import { NotificationService } from './notification.service';
import { NotificationGateway } from './notification.gateway';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { StaffRole } from '../staff/entities/membership-role.entity';

@ApiTags('Notifications')
@Controller('notifications')
@UseStaffGuards()
@ApiBearerAuth('JWT')
export class NotificationController {
  constructor(
    private readonly notificationService: NotificationService,
    private readonly notificationGateway: NotificationGateway,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get()
  @RequiredRoles(...NOTIFICATION_READ_ROLES)
  @ApiOperation({
    summary: "Récupérer les notifications de l'utilisateur/staff",
  })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'unreadOnly', required: false, type: Boolean })
  async getNotifications(
    @GetMembership() membership: StaffMembership,
    @Query('limit') limit?: number,
    @Query('unreadOnly') unreadOnly?: string | boolean,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    Logger.log(
      `[NOTIFICATION CONTROLLER] getNotifications appelé avec userId=${userId}, membershipId=${membership.id}`,
    );
    const notifications = await this.notificationService.getNotifications(
      userId,
      membership.id,
      {
        limit: limit ? Number(limit) : undefined,
        unreadOnly: unreadOnly === true || String(unreadOnly) === 'true',
      },
    );
    Logger.log(
      `[NOTIFICATION CONTROLLER] ${notifications.length} notifications trouvées pour userId=${userId}, membershipId=${membership.id}`,
    );

    return {
      status: 200,
      data: {
        items: notifications,
        total: notifications.length,
      },
    };
  }

  @Get('unread/count')
  @RequiredRoles(...NOTIFICATION_READ_ROLES)
  @ApiOperation({ summary: 'Compter les notifications non lues' })
  async getUnreadCount(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    Logger.log(
      `[NOTIFICATION CONTROLLER] getUnreadCount appelé avec userId=${userId}, membershipId=${membership.id}`,
    );
    const count = await this.notificationService.countUnread(
      userId,
      membership.id,
    );
    Logger.log(
      `[NOTIFICATION CONTROLLER] ${count} notifications non lues pour userId=${userId}, membershipId=${membership.id}`,
    );
    return {
      status: 200,
      data: { count },
    };
  }

  @Patch(':id/read')
  @RequiredRoles(...NOTIFICATION_READ_ROLES)
  @ApiOperation({ summary: 'Marquer une notification comme lue' })
  @ApiParam({ name: 'id', description: 'ID de la notification' })
  async markAsRead(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const notification = await this.notificationService.markAsRead(
      id,
      userId,
      membership.id,
    );

    // Notifier via WebSocket la mise à jour
    const unreadCount = await this.notificationService.countUnread(
      userId,
      membership.id,
    );
    this.notificationGateway.notifyUnreadCount(
      userId,
      membership.id,
      unreadCount,
    );

    return {
      status: 200,
      data: notification,
    };
  }

  @Patch('read-all')
  @RequiredRoles(...NOTIFICATION_READ_ROLES)
  @ApiOperation({ summary: 'Marquer toutes les notifications comme lues' })
  async markAllAsRead(@GetMembership() membership: StaffMembership) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    const count = await this.notificationService.markAllAsRead(
      userId,
      membership.id,
    );

    // Notifier via WebSocket la mise à jour
    this.notificationGateway.notifyUnreadCount(userId, membership.id, 0);

    return {
      status: 200,
      data: { count },
    };
  }

  @Delete(':id')
  @RequiredRoles(...NOTIFICATION_READ_ROLES)
  @ApiOperation({ summary: 'Supprimer une notification' })
  @ApiParam({ name: 'id', description: 'ID de la notification' })
  async deleteNotification(
    @Param('id', ParseIntPipe) id: number,
    @GetMembership() membership: StaffMembership,
  ) {
    const userId = await this.legacyService.getUserIdFromStructureId(
      membership.structureId,
    );
    await this.notificationService.deleteNotification(
      id,
      userId,
      membership.id,
    );

    // Notifier via WebSocket la mise à jour
    const unreadCount = await this.notificationService.countUnread(
      userId,
      membership.id,
    );
    this.notificationGateway.notifyUnreadCount(
      userId,
      membership.id,
      unreadCount,
    );

    return {
      status: 200,
      message: 'Notification supprimée',
    };
  }
}
