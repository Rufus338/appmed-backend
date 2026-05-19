import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  NotificationPriority,
  NotificationType,
} from '../notification/notification.entity';
import { NotificationService } from '../notification/notification.service';
import { StaffRole } from '../staff/entities/membership-role.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import {
  STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES,
  STAFF_MESSAGING_GROUP_CREATOR_ROLES,
  STAFF_MESSAGING_MODERATOR_ROLES,
} from '../staff/permissions/role-groups';
import { AddConversationParticipantDto } from './dto/add-participant.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { ListConversationsDto } from './dto/list-conversations.dto';
import { ListMessagesDto } from './dto/list-messages.dto';
import { MarkConversationReadDto } from './dto/mark-read.dto';
import { SendMessageDto } from './dto/send-message.dto';
import {
  StaffConversationNotificationLevel,
  StaffConversationParticipant,
  StaffConversationParticipantRole,
} from './staff-conversation-participant.entity';
import {
  StaffConversation,
  StaffConversationType,
} from './staff-conversation.entity';
import { StaffMessageEncryptionService } from './message-encryption.service';
import { StaffMessage, StaffMessageType } from './staff-message.entity';
import { StaffMessagingGateway } from './staff-messaging.gateway';

export interface StaffMessagingActor {
  membershipId: string;
  structureId: string;
  userId?: number;
}

export interface ParticipantView {
  membershipId: string;
  identityId?: string;
  fullName: string;
  email?: string;
  photoUrl?: string;
  displayRole?: string;
  participantRole: StaffConversationParticipantRole;
  joinedAt: Date;
  leftAt?: Date | null;
  notificationLevel: StaffConversationNotificationLevel;
  lastReadSequence: number;
  isArchivedLocally: boolean;
}

export interface ConversationView {
  id: string;
  type: StaffConversationType;
  title: string;
  structureId: string;
  departmentId?: number | null;
  patientId?: number | null;
  createdByMembershipId: string;
  createdAt: Date;
  updatedAt: Date;
  lastMessageAt?: Date | null;
  lastMessagePreview?: string | null;
  lastMessageSequence: number;
  unreadCount: number;
  isArchived: boolean;
  participants: ParticipantView[];
}

export interface MessageView {
  id: string;
  conversationId: string;
  senderMembershipId: string;
  senderDisplayName: string;
  senderRole?: string | null;
  senderPhotoUrl?: string;
  sequenceNumber: number;
  type: StaffMessageType;
  body: string | null;
  bodyPreview?: string | null;
  replyToMessageId?: string | null;
  mentions?: string[] | null;
  metadata?: Record<string, any> | null;
  editedAt?: Date | null;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  isDeleted: boolean;
}

@Injectable()
export class StaffMessagingService {
  private readonly logger = new Logger(StaffMessagingService.name);

  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(StaffConversation)
    private readonly conversationRepository: Repository<StaffConversation>,
    @InjectRepository(StaffConversationParticipant)
    private readonly participantRepository: Repository<StaffConversationParticipant>,
    @InjectRepository(StaffMessage)
    private readonly messageRepository: Repository<StaffMessage>,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    private readonly notificationService: NotificationService,
    private readonly encryptionService: StaffMessageEncryptionService,
    private readonly gateway: StaffMessagingGateway,
  ) {}

  async createConversation(
    actor: StaffMessagingActor,
    dto: CreateConversationDto,
  ): Promise<ConversationView> {
    const requester = await this.loadMembership(
      actor.membershipId,
      actor.structureId,
    );
    const requestedMembershipIds = Array.from(
      new Set([actor.membershipId, ...(dto.participantMembershipIds ?? [])]),
    );

    if (requestedMembershipIds.length < 2) {
      throw new BadRequestException(
        'Au moins 2 memberships sont requis pour créer une conversation',
      );
    }

    if (
      dto.type === StaffConversationType.DIRECT &&
      requestedMembershipIds.length !== 2
    ) {
      throw new BadRequestException(
        'Une conversation directe doit contenir exactement 2 participants',
      );
    }

    if (
      dto.type !== StaffConversationType.DIRECT &&
      requestedMembershipIds.length > 50
    ) {
      throw new BadRequestException(
        'La conversation dépasse la limite de 50 participants',
      );
    }

    if (dto.type === StaffConversationType.GROUP) {
      this.ensureActorHasAnyRole(
        requester,
        STAFF_MESSAGING_GROUP_CREATOR_ROLES,
      );
    }

    if (dto.type === StaffConversationType.CASE_ROOM) {
      this.ensureActorHasAnyRole(
        requester,
        STAFF_MESSAGING_CASE_ROOM_CREATOR_ROLES,
      );
    }

    if (dto.type === StaffConversationType.DEPARTMENT && !dto.departmentId) {
      throw new BadRequestException(
        'departmentId est requis pour une conversation de département',
      );
    }

    const participants = await this.loadMemberships(
      requestedMembershipIds,
      actor.structureId,
    );
    if (participants.length !== requestedMembershipIds.length) {
      throw new BadRequestException(
        'Un ou plusieurs memberships sont invalides ou hors structure',
      );
    }

    if (dto.type === StaffConversationType.DIRECT) {
      const existingConversation = await this.findExistingDirectConversation(
        requestedMembershipIds,
        actor.structureId,
      );
      if (existingConversation) {
        return this.getConversation(actor, existingConversation.id);
      }
    }

    const conversationId = await this.dataSource.transaction(
      async (manager) => {
        const conversationRepo = manager.getRepository(StaffConversation);
        const participantRepo = manager.getRepository(
          StaffConversationParticipant,
        );
        const messageRepo = manager.getRepository(StaffMessage);

        const conversation = conversationRepo.create({
          structureId: actor.structureId,
          type: dto.type,
          title: dto.title?.trim() || null,
          departmentId: dto.departmentId ?? null,
          patientId: dto.patientId ?? null,
          createdByMembershipId: actor.membershipId,
          lastMessageSequence: '0',
          metadata: {
            source: 'staff-messaging',
          },
        });

        const savedConversation = await conversationRepo.save(conversation);

        const participantRows = participants.map((membership) =>
          participantRepo.create({
            conversationId: savedConversation.id,
            membershipId: membership.id,
            participantRole:
              membership.id === actor.membershipId
                ? StaffConversationParticipantRole.OWNER
                : dto.type === StaffConversationType.DIRECT
                  ? StaffConversationParticipantRole.MEMBER
                  : StaffConversationParticipantRole.MEMBER,
            notificationLevel: StaffConversationNotificationLevel.ALL,
            lastReadSequence: '0',
            isArchivedLocally: false,
          }),
        );

        await participantRepo.save(participantRows);

        if (dto.initialMessage?.trim()) {
          await this.createMessageInTransaction(
            manager,
            savedConversation,
            requester,
            dto.initialMessage,
            dto.type === StaffConversationType.DIRECT
              ? StaffMessageType.TEXT
              : StaffMessageType.TEXT,
            undefined,
            undefined,
          );
        }

        return savedConversation.id;
      },
    );

    const conversationView = await this.getConversation(actor, conversationId);
    for (const participant of conversationView.participants) {
      this.gateway.emitConversationCreated(participant.membershipId, {
        conversationId: conversationView.id,
        type: conversationView.type,
      });
    }

    await this.notifyParticipantsAboutConversation(
      conversationView,
      actor,
      participants.filter(
        (participant) => participant.id !== actor.membershipId,
      ),
    );

    return conversationView;
  }

  async getConversations(
    actor: StaffMessagingActor,
    dto: ListConversationsDto,
  ): Promise<{ items: ConversationView[]; unreadCount: number }> {
    await this.loadMembership(actor.membershipId, actor.structureId);

    const limit = dto.limit ?? 30;
    const participantRows = await this.participantRepository.find({
      where: {
        membershipId: actor.membershipId,
      },
      relations: [
        'conversation',
        'conversation.participants',
        'conversation.participants.membership',
        'conversation.participants.membership.identity',
        'conversation.participants.membership.roles',
      ],
      order: {
        conversation: {
          lastMessageAt: 'DESC',
        },
      },
      take: limit,
    });

    const items = participantRows
      .filter((participant) => !participant.leftAt)
      .filter(
        (participant) =>
          participant.conversation.structureId === actor.structureId,
      )
      .filter((participant) =>
        dto.includeArchived ? true : !participant.isArchivedLocally,
      )
      .map((participant) =>
        this.formatConversation(participant.conversation, actor.membershipId),
      )
      .filter((conversation) =>
        this.matchesConversationSearch(conversation, dto.search?.trim()),
      )
      .slice(0, limit);

    const unreadCount = await this.getUnreadCount(actor);
    return { items, unreadCount };
  }

  async getConversation(
    actor: StaffMessagingActor,
    conversationId: string,
  ): Promise<ConversationView> {
    const { conversation } = await this.assertConversationAccess(
      actor,
      conversationId,
    );

    const hydratedConversation = await this.conversationRepository.findOne({
      where: { id: conversation.id },
      relations: [
        'participants',
        'participants.membership',
        'participants.membership.identity',
        'participants.membership.roles',
      ],
    });

    if (!hydratedConversation) {
      throw new NotFoundException('Conversation introuvable');
    }

    return this.formatConversation(hydratedConversation, actor.membershipId);
  }

  async getMessages(
    actor: StaffMessagingActor,
    conversationId: string,
    dto: ListMessagesDto,
  ): Promise<{ items: MessageView[]; hasMore: boolean }> {
    const { conversation } = await this.assertConversationAccess(
      actor,
      conversationId,
    );

    const limit = dto.limit ?? 50;
    const query = this.messageRepository
      .createQueryBuilder('message')
      .leftJoinAndSelect('message.senderMembership', 'senderMembership')
      .leftJoinAndSelect('senderMembership.identity', 'senderIdentity')
      .leftJoinAndSelect('senderMembership.roles', 'senderRoles')
      .where('message.conversationId = :conversationId', { conversationId })
      .orderBy('message.sequenceNumber', 'DESC')
      .take(limit + 1);

    if (dto.beforeSequence) {
      query.andWhere('message.sequenceNumber < :beforeSequence', {
        beforeSequence: dto.beforeSequence,
      });
    }

    const messages = await query.getMany();
    const hasMore = messages.length > limit;
    const page = (hasMore ? messages.slice(0, limit) : messages).reverse();

    return {
      items: page.map((message) =>
        this.formatMessage(message, conversation.structureId),
      ),
      hasMore,
    };
  }

  async sendMessage(
    actor: StaffMessagingActor,
    conversationId: string,
    dto: SendMessageDto,
  ): Promise<MessageView> {
    const requester = await this.loadMembership(
      actor.membershipId,
      actor.structureId,
    );
    const { conversation, participant } = await this.assertConversationAccess(
      actor,
      conversationId,
    );

    if (participant.leftAt) {
      throw new ForbiddenException(
        'Vous ne faites plus partie de cette conversation',
      );
    }

    const messageId = await this.dataSource.transaction(async (manager) => {
      const conversationRepo = manager.getRepository(StaffConversation);
      const lockedConversation = await conversationRepo.findOne({
        where: { id: conversationId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!lockedConversation) {
        throw new NotFoundException('Conversation introuvable');
      }

      const message = await this.createMessageInTransaction(
        manager,
        lockedConversation,
        requester,
        dto.body,
        dto.type ?? StaffMessageType.TEXT,
        dto.replyToMessageId,
        dto.mentions,
      );

      return message.id;
    });

    const savedMessage = await this.messageRepository.findOne({
      where: { id: messageId },
      relations: [
        'senderMembership',
        'senderMembership.identity',
        'senderMembership.roles',
      ],
    });

    if (!savedMessage) {
      throw new NotFoundException('Message introuvable après sauvegarde');
    }

    const updatedConversation = await this.getConversation(
      actor,
      conversationId,
    );
    const messageView = this.formatMessage(savedMessage, actor.structureId);

    for (const recipient of updatedConversation.participants) {
      this.gateway.emitConversationUpdated(recipient.membershipId, {
        conversationId,
        lastMessageAt: updatedConversation.lastMessageAt,
        lastMessagePreview: updatedConversation.lastMessagePreview,
        lastMessageSequence: updatedConversation.lastMessageSequence,
      });
    }

    this.gateway.emitMessageCreated(conversationId, messageView);

    const recipientMembershipIds = updatedConversation.participants
      .filter(
        (participantItem) =>
          participantItem.membershipId !== actor.membershipId,
      )
      .map((participantItem) => participantItem.membershipId);

    await this.notifyRecipientsAboutMessage(
      updatedConversation,
      messageView,
      actor,
      recipientMembershipIds,
    );

    return messageView;
  }

  async markConversationAsRead(
    actor: StaffMessagingActor,
    conversationId: string,
    dto: MarkConversationReadDto,
  ): Promise<{ lastReadSequence: number; unreadCount: number }> {
    const { conversation, participant } = await this.assertConversationAccess(
      actor,
      conversationId,
    );

    const targetSequence = Math.min(
      dto.sequenceNumber ?? Number(conversation.lastMessageSequence || 0),
      Number(conversation.lastMessageSequence || 0),
    );

    if (targetSequence <= Number(participant.lastReadSequence || 0)) {
      return {
        lastReadSequence: Number(participant.lastReadSequence || 0),
        unreadCount: await this.getUnreadCount(actor),
      };
    }

    participant.lastReadSequence = String(targetSequence);
    participant.lastReadAt = new Date();
    await this.participantRepository.save(participant);

    const unreadCount = await this.getUnreadCount(actor);
    this.gateway.emitReceiptRead(conversationId, {
      conversationId,
      membershipId: actor.membershipId,
      lastReadSequence: targetSequence,
      readAt: participant.lastReadAt,
    });
    this.gateway.emitUnreadCountUpdated(actor.membershipId, unreadCount);

    return {
      lastReadSequence: targetSequence,
      unreadCount,
    };
  }

  async archiveConversation(
    actor: StaffMessagingActor,
    conversationId: string,
  ): Promise<{ archived: boolean }> {
    const { participant } = await this.assertConversationAccess(
      actor,
      conversationId,
    );
    participant.isArchivedLocally = true;
    await this.participantRepository.save(participant);
    return { archived: true };
  }

  async addParticipant(
    actor: StaffMessagingActor,
    conversationId: string,
    dto: AddConversationParticipantDto,
  ): Promise<ConversationView> {
    const requester = await this.loadMembership(
      actor.membershipId,
      actor.structureId,
    );
    const { conversation, participant } = await this.assertConversationAccess(
      actor,
      conversationId,
    );

    if (conversation.type === StaffConversationType.DIRECT) {
      throw new BadRequestException(
        'Impossible d’ajouter un participant à une conversation directe',
      );
    }

    if (!this.canModerateConversation(requester, participant)) {
      throw new ForbiddenException(
        'Droits insuffisants pour gérer les participants',
      );
    }

    const targetMembership = await this.loadMembership(
      dto.membershipId,
      actor.structureId,
    );
    const existingParticipant = await this.participantRepository.findOne({
      where: {
        conversationId,
        membershipId: dto.membershipId,
      },
    });

    if (existingParticipant && !existingParticipant.leftAt) {
      throw new BadRequestException(
        'Ce participant est déjà membre de la conversation',
      );
    }

    const participantRole =
      dto.participantRole ?? StaffConversationParticipantRole.MEMBER;

    if (existingParticipant) {
      existingParticipant.leftAt = null;
      existingParticipant.participantRole = participantRole;
      existingParticipant.isArchivedLocally = false;
      await this.participantRepository.save(existingParticipant);
    } else {
      await this.participantRepository.save(
        this.participantRepository.create({
          conversationId,
          membershipId: targetMembership.id,
          participantRole,
          notificationLevel: StaffConversationNotificationLevel.ALL,
          lastReadSequence: '0',
          isArchivedLocally: false,
        }),
      );
    }

    this.gateway.emitConversationCreated(targetMembership.id, {
      conversationId,
      type: conversation.type,
    });

    const conversationView = await this.getConversation(actor, conversationId);
    return conversationView;
  }

  async removeParticipant(
    actor: StaffMessagingActor,
    conversationId: string,
    membershipIdToRemove: string,
  ): Promise<ConversationView> {
    const requester = await this.loadMembership(
      actor.membershipId,
      actor.structureId,
    );
    const { participant } = await this.assertConversationAccess(
      actor,
      conversationId,
    );

    const targetParticipant = await this.participantRepository.findOne({
      where: {
        conversationId,
        membershipId: membershipIdToRemove,
      },
      relations: [
        'membership',
        'membership.identity',
        'membership.roles',
        'conversation',
      ],
    });

    if (!targetParticipant || targetParticipant.leftAt) {
      throw new NotFoundException('Participant introuvable');
    }

    const isSelfRemoval = membershipIdToRemove === actor.membershipId;
    if (
      !isSelfRemoval &&
      !this.canModerateConversation(requester, participant)
    ) {
      throw new ForbiddenException(
        'Droits insuffisants pour retirer ce participant',
      );
    }

    if (
      targetParticipant.participantRole ===
        StaffConversationParticipantRole.OWNER &&
      !isSelfRemoval
    ) {
      throw new BadRequestException(
        'Retrait d’un propriétaire non autorisé sans transfert préalable',
      );
    }

    targetParticipant.leftAt = new Date();
    await this.participantRepository.save(targetParticipant);

    this.gateway.emitConversationUpdated(membershipIdToRemove, {
      conversationId,
      removed: true,
    });

    if (isSelfRemoval) {
      return {
        id: conversationId,
        type: targetParticipant.conversation.type,
        title: this.resolveConversationTitle(
          targetParticipant.conversation,
          actor.membershipId,
        ),
        structureId: targetParticipant.conversation.structureId,
        departmentId: targetParticipant.conversation.departmentId,
        patientId: targetParticipant.conversation.patientId,
        createdByMembershipId:
          targetParticipant.conversation.createdByMembershipId,
        createdAt: targetParticipant.conversation.createdAt,
        updatedAt: targetParticipant.conversation.updatedAt,
        lastMessageAt: targetParticipant.conversation.lastMessageAt,
        lastMessagePreview: targetParticipant.conversation.lastMessagePreview,
        lastMessageSequence: Number(
          targetParticipant.conversation.lastMessageSequence || 0,
        ),
        unreadCount: 0,
        isArchived: true,
        participants: [],
      };
    }

    return this.getConversation(actor, conversationId);
  }

  async getUnreadCount(actor: StaffMessagingActor): Promise<number> {
    const participantRows = await this.participantRepository.find({
      where: {
        membershipId: actor.membershipId,
      },
      relations: ['conversation'],
    });

    return participantRows
      .filter((participant) => !participant.leftAt)
      .reduce((total, participant) => {
        const unread = Math.max(
          0,
          Number(participant.conversation?.lastMessageSequence || 0) -
            Number(participant.lastReadSequence || 0),
        );
        return total + unread;
      }, 0);
  }

  private async createMessageInTransaction(
    manager: DataSource['manager'],
    conversation: StaffConversation,
    sender: StaffMembership,
    body: string,
    type: StaffMessageType,
    replyToMessageId?: string,
    mentions?: string[],
  ): Promise<StaffMessage> {
    const messageRepo = manager.getRepository(StaffMessage);
    const conversationRepo = manager.getRepository(StaffConversation);
    const participantRepo = manager.getRepository(StaffConversationParticipant);

    const replyToMessage = replyToMessageId
      ? await messageRepo.findOne({
          where: {
            id: replyToMessageId,
            conversationId: conversation.id,
          },
        })
      : null;

    if (replyToMessageId && !replyToMessage) {
      throw new BadRequestException(
        'Message de réponse introuvable dans cette conversation',
      );
    }

    const nextSequence = Number(conversation.lastMessageSequence || 0) + 1;
    const preview = this.buildPreview(body);

    let message = messageRepo.create({
      conversationId: conversation.id,
      senderMembershipId: sender.id,
      sequenceNumber: String(nextSequence),
      type,
      bodyPreview: preview,
      replyToMessageId: replyToMessage?.id ?? null,
      mentions: mentions?.length ? mentions : null,
      senderDisplayNameSnapshot: this.getDisplayName(sender),
      senderRoleSnapshot: this.getPrimaryRole(sender),
      metadata: null,
    });

    message = await messageRepo.save(message);
    message.bodyEncrypted = this.encryptionService.encryptBody(body, {
      messageId: message.id,
      conversationId: conversation.id,
      structureId: conversation.structureId,
      senderMembershipId: sender.id,
    });
    message = await messageRepo.save(message);

    conversation.lastMessageAt = message.createdAt;
    conversation.lastMessagePreview = preview;
    conversation.lastMessageSequence = String(nextSequence);
    await conversationRepo.save(conversation);

    await participantRepo
      .createQueryBuilder()
      .update(StaffConversationParticipant)
      .set({ isArchivedLocally: false })
      .where('conversation_id = :conversationId', {
        conversationId: conversation.id,
      })
      .execute();

    return message;
  }

  private async assertConversationAccess(
    actor: StaffMessagingActor,
    conversationId: string,
  ): Promise<{
    conversation: StaffConversation;
    participant: StaffConversationParticipant;
  }> {
    const participant = await this.participantRepository.findOne({
      where: {
        conversationId,
        membershipId: actor.membershipId,
      },
      relations: [
        'conversation',
        'conversation.participants',
        'conversation.participants.membership',
        'conversation.participants.membership.identity',
        'conversation.participants.membership.roles',
      ],
    });

    if (!participant || participant.leftAt) {
      throw new NotFoundException('Conversation introuvable');
    }

    if (participant.conversation.structureId !== actor.structureId) {
      throw new ForbiddenException('Conversation hors du périmètre structure');
    }

    return {
      conversation: participant.conversation,
      participant,
    };
  }

  private async loadMembership(
    membershipId: string,
    structureId: string,
  ): Promise<StaffMembership> {
    const membership = await this.membershipRepository.findOne({
      where: {
        id: membershipId,
        structureId,
      },
      relations: ['identity', 'roles'],
    });

    if (!membership || !membership.isCurrentlyActive()) {
      throw new ForbiddenException('Membership inactif ou introuvable');
    }

    return membership;
  }

  private async loadMemberships(
    membershipIds: string[],
    structureId: string,
  ): Promise<StaffMembership[]> {
    const memberships = await this.membershipRepository.find({
      where: {
        id: In(membershipIds),
        structureId,
      },
      relations: ['identity', 'roles'],
    });

    return memberships.filter((membership) => membership.isCurrentlyActive());
  }

  private async findExistingDirectConversation(
    membershipIds: string[],
    structureId: string,
  ): Promise<StaffConversation | null> {
    const candidates = await this.participantRepository
      .createQueryBuilder('participant')
      .innerJoin('participant.conversation', 'conversation')
      .select('participant.conversationId', 'conversationId')
      .where('participant.membershipId IN (:...membershipIds)', {
        membershipIds,
      })
      .andWhere('participant.leftAt IS NULL')
      .andWhere('conversation.type = :type', {
        type: StaffConversationType.DIRECT,
      })
      .andWhere('conversation.structureId = :structureId', { structureId })
      .groupBy('participant.conversationId')
      .having('COUNT(DISTINCT participant.membershipId) = :participantCount', {
        participantCount: membershipIds.length,
      })
      .getRawMany<{ conversationId: string }>();

    for (const candidate of candidates) {
      const conversation = await this.conversationRepository.findOne({
        where: { id: candidate.conversationId },
        relations: ['participants'],
      });

      if (!conversation) {
        continue;
      }

      const activeMembershipIds = conversation.participants
        .filter((participant) => !participant.leftAt)
        .map((participant) => participant.membershipId)
        .sort();
      const expectedMembershipIds = [...membershipIds].sort();

      if (
        activeMembershipIds.length === expectedMembershipIds.length &&
        activeMembershipIds.every(
          (id, index) => id === expectedMembershipIds[index],
        )
      ) {
        return conversation;
      }
    }

    return null;
  }

  private async notifyParticipantsAboutConversation(
    conversation: ConversationView,
    actor: StaffMessagingActor,
    participants: StaffMembership[],
  ): Promise<void> {
    await Promise.all(
      participants.map(async (participant) => {
        await this.notificationService.createNotification({
          membershipId: participant.id,
          type: NotificationType.STAFF_CONVERSATION_INVITE,
          priority: NotificationPriority.MEDIUM,
          title: 'Nouvelle conversation sécurisée',
          message: `${conversation.title} a été créée dans votre espace sécurisé`,
          data: {
            conversationId: conversation.id,
            type: conversation.type,
            initiatedByMembershipId: actor.membershipId,
          },
          link: `/messages?conversationId=${conversation.id}`,
        });
      }),
    );
  }

  private async notifyRecipientsAboutMessage(
    conversation: ConversationView,
    message: MessageView,
    actor: StaffMessagingActor,
    recipientMembershipIds: string[],
  ): Promise<void> {
    await Promise.all(
      recipientMembershipIds.map(async (membershipId) => {
        await this.notificationService.createNotification({
          membershipId,
          type: NotificationType.STAFF_MESSAGE,
          priority: NotificationPriority.MEDIUM,
          title: conversation.title,
          message: `${message.senderDisplayName}: ${message.bodyPreview ?? ''}`,
          data: {
            conversationId: conversation.id,
            messageId: message.id,
            senderMembershipId: actor.membershipId,
          },
          link: `/messages?conversationId=${conversation.id}`,
        });

        const unreadCount = await this.getUnreadCount({
          membershipId,
          structureId: conversation.structureId,
        });
        this.gateway.emitUnreadCountUpdated(membershipId, unreadCount);
      }),
    );
  }

  private formatConversation(
    conversation: StaffConversation,
    viewerMembershipId: string,
  ): ConversationView {
    const viewerParticipant = conversation.participants.find(
      (participant) => participant.membershipId === viewerMembershipId,
    );

    return {
      id: conversation.id,
      type: conversation.type,
      title: this.resolveConversationTitle(conversation, viewerMembershipId),
      structureId: conversation.structureId,
      departmentId: conversation.departmentId,
      patientId: conversation.patientId,
      createdByMembershipId: conversation.createdByMembershipId,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
      lastMessageAt: conversation.lastMessageAt,
      lastMessagePreview: conversation.lastMessagePreview,
      lastMessageSequence: Number(conversation.lastMessageSequence || 0),
      unreadCount: Math.max(
        0,
        Number(conversation.lastMessageSequence || 0) -
          Number(viewerParticipant?.lastReadSequence || 0),
      ),
      isArchived: Boolean(
        viewerParticipant?.isArchivedLocally || conversation.isArchived,
      ),
      participants: conversation.participants
        .filter((participant) => !participant.leftAt)
        .map((participant) => this.formatParticipant(participant)),
    };
  }

  private formatParticipant(
    participant: StaffConversationParticipant,
  ): ParticipantView {
    return {
      membershipId: participant.membershipId,
      identityId: participant.membership?.identityId,
      fullName: this.getDisplayName(participant.membership),
      email: participant.membership?.identity?.email,
      photoUrl: participant.membership?.identity?.photoUrl,
      displayRole: this.getPrimaryRole(participant.membership),
      participantRole: participant.participantRole,
      joinedAt: participant.joinedAt,
      leftAt: participant.leftAt,
      notificationLevel: participant.notificationLevel,
      lastReadSequence: Number(participant.lastReadSequence || 0),
      isArchivedLocally: participant.isArchivedLocally,
    };
  }

  private formatMessage(
    message: StaffMessage,
    structureId: string,
  ): MessageView {
    const body = message.deletedAt
      ? null
      : this.encryptionService.decryptBody(message.bodyEncrypted, {
          messageId: message.id,
          conversationId: message.conversationId,
          structureId,
          senderMembershipId: message.senderMembershipId,
        });

    return {
      id: message.id,
      conversationId: message.conversationId,
      senderMembershipId: message.senderMembershipId,
      senderDisplayName: message.senderDisplayNameSnapshot,
      senderRole: message.senderRoleSnapshot,
      senderPhotoUrl: message.senderMembership?.identity?.photoUrl,
      sequenceNumber: Number(message.sequenceNumber || 0),
      type: message.type,
      body,
      bodyPreview: message.bodyPreview,
      replyToMessageId: message.replyToMessageId,
      mentions: message.mentions,
      metadata: message.metadata,
      editedAt: message.editedAt,
      deletedAt: message.deletedAt,
      createdAt: message.createdAt,
      updatedAt: message.updatedAt,
      isDeleted: Boolean(message.deletedAt),
    };
  }

  private resolveConversationTitle(
    conversation: StaffConversation,
    viewerMembershipId: string,
  ): string {
    if (conversation.title?.trim()) {
      return conversation.title.trim();
    }

    if (conversation.type === StaffConversationType.DIRECT) {
      const otherParticipants = conversation.participants
        .filter((participant) => !participant.leftAt)
        .filter(
          (participant) => participant.membershipId !== viewerMembershipId,
        )
        .map((participant) => this.getDisplayName(participant.membership))
        .filter(Boolean);

      if (otherParticipants.length > 0) {
        return otherParticipants.join(', ');
      }
    }

    if (
      conversation.type === StaffConversationType.DEPARTMENT &&
      conversation.departmentId
    ) {
      return `Canal service #${conversation.departmentId}`;
    }

    if (
      conversation.type === StaffConversationType.CASE_ROOM &&
      conversation.patientId
    ) {
      return `Case room patient #${conversation.patientId}`;
    }

    return 'Messagerie sécurisée';
  }

  private matchesConversationSearch(
    conversation: ConversationView,
    search?: string,
  ): boolean {
    if (!search) {
      return true;
    }

    const query = search.toLowerCase();
    return (
      conversation.title.toLowerCase().includes(query) ||
      conversation.lastMessagePreview?.toLowerCase().includes(query) ||
      conversation.participants.some((participant) =>
        participant.fullName.toLowerCase().includes(query),
      )
    );
  }

  private ensureActorHasAnyRole(
    membership: StaffMembership,
    roles: StaffRole[],
  ): void {
    if (!this.hasAnyRole(membership, roles)) {
      throw new ForbiddenException(
        'Rôle insuffisant pour ce type de conversation',
      );
    }
  }

  private canModerateConversation(
    requester: StaffMembership,
    participant: StaffConversationParticipant,
  ): boolean {
    return (
      participant.participantRole === StaffConversationParticipantRole.OWNER ||
      participant.participantRole ===
        StaffConversationParticipantRole.MODERATOR ||
      this.hasAnyRole(requester, STAFF_MESSAGING_MODERATOR_ROLES)
    );
  }

  private hasAnyRole(membership: StaffMembership, roles: StaffRole[]): boolean {
    const activeRoles =
      typeof membership.getActiveRoles === 'function'
        ? membership.getActiveRoles().map((role) => role.role)
        : (membership.roles ?? []).map((role) => role.role);

    return roles.some((role) => activeRoles.includes(role));
  }

  private getDisplayName(membership?: StaffMembership | null): string {
    return (
      membership?.identity?.fullName?.trim() ||
      membership?.identity?.email ||
      membership?.identityId ||
      membership?.id ||
      'Membre du staff'
    );
  }

  private getPrimaryRole(
    membership?: StaffMembership | null,
  ): string | undefined {
    if (!membership) {
      return undefined;
    }

    const activeRoles =
      typeof membership.getActiveRoles === 'function'
        ? membership.getActiveRoles()
        : (membership.roles ?? []);

    return activeRoles[0]?.role ?? membership.positionTitle ?? undefined;
  }

  private buildPreview(text: string): string {
    return text.replace(/\s+/g, ' ').trim().slice(0, 280);
  }
}
