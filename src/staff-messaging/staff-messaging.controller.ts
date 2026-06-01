import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { SecureAuthGuard } from '../security/guards/secure-auth.guard';
import {
  RequiredRoles,
  RoleBasedGuard,
} from '../security/guards/role-based.guard';
import { MembershipGuard } from '../staff/guards/membership.guard';
import { STAFF_MESSAGING_ROLES } from '../staff/permissions/role-groups';
import { AddConversationParticipantDto } from './dto/add-participant.dto';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { ListConversationsDto } from './dto/list-conversations.dto';
import { ListMessagesDto } from './dto/list-messages.dto';
import { MarkConversationReadDto } from './dto/mark-read.dto';
import { SendMessageDto } from './dto/send-message.dto';
import {
  type ConversationView,
  type MessageView,
  type StaffMessagingActor,
  StaffMessagingService,
} from './staff-messaging.service';
import { StaffMessagingGuard, RequireStaffMessagingAccess } from '../subscription/guards/staff-messaging.guard';

@Controller('staff-messages')
@UseGuards(SecureAuthGuard, MembershipGuard, RoleBasedGuard, StaffMessagingGuard)
@RequiredRoles(...STAFF_MESSAGING_ROLES)
@RequireStaffMessagingAccess()
export class StaffMessagingController {
  constructor(private readonly staffMessagingService: StaffMessagingService) {}

  @Get('conversations')
  async getConversations(
    @Req() request: any,
    @Query() query: ListConversationsDto,
  ): Promise<{ items: ConversationView[]; unreadCount: number }> {
    return this.staffMessagingService.getConversations(
      this.getActor(request),
      query,
    );
  }

  @Post('conversations')
  async createConversation(
    @Req() request: any,
    @Body() body: CreateConversationDto,
  ): Promise<ConversationView> {
    return this.staffMessagingService.createConversation(
      this.getActor(request),
      body,
    );
  }

  @Get('conversations/:conversationId')
  async getConversation(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
  ): Promise<ConversationView> {
    return this.staffMessagingService.getConversation(
      this.getActor(request),
      conversationId,
    );
  }

  @Get('conversations/:conversationId/messages')
  async getMessages(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Query() query: ListMessagesDto,
  ): Promise<{ items: MessageView[]; hasMore: boolean }> {
    return this.staffMessagingService.getMessages(
      this.getActor(request),
      conversationId,
      query,
    );
  }

  @Post('conversations/:conversationId/messages')
  async sendMessage(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() body: SendMessageDto,
  ): Promise<MessageView> {
    return this.staffMessagingService.sendMessage(
      this.getActor(request),
      conversationId,
      body,
    );
  }

  @Post('conversations/:conversationId/read')
  async markConversationAsRead(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() body: MarkConversationReadDto,
  ): Promise<{ lastReadSequence: number; unreadCount: number }> {
    return this.staffMessagingService.markConversationAsRead(
      this.getActor(request),
      conversationId,
      body,
    );
  }

  @Post('conversations/:conversationId/archive')
  async archiveConversation(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
  ): Promise<{ archived: boolean }> {
    return this.staffMessagingService.archiveConversation(
      this.getActor(request),
      conversationId,
    );
  }

  @Post('conversations/:conversationId/participants')
  async addParticipant(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Body() body: AddConversationParticipantDto,
  ): Promise<ConversationView> {
    return this.staffMessagingService.addParticipant(
      this.getActor(request),
      conversationId,
      body,
    );
  }

  @Delete('conversations/:conversationId/participants/:membershipId')
  async removeParticipant(
    @Req() request: any,
    @Param('conversationId', new ParseUUIDPipe()) conversationId: string,
    @Param('membershipId', new ParseUUIDPipe()) membershipId: string,
  ): Promise<ConversationView> {
    return this.staffMessagingService.removeParticipant(
      this.getActor(request),
      conversationId,
      membershipId,
    );
  }

  @Get('unread-count')
  async getUnreadCount(@Req() request: any): Promise<{ count: number }> {
    return {
      count: await this.staffMessagingService.getUnreadCount(
        this.getActor(request),
      ),
    };
  }

  private getActor(request: any): StaffMessagingActor {
    const membership = request?.user?.membership;

    if (!membership?.id || !membership?.structureId) {
      throw new UnauthorizedException(
        'Contexte membership requis pour la messagerie sécurisée',
      );
    }

    return {
      membershipId: membership.id,
      structureId: membership.structureId,
      userId: request?.user?.id,
    };
  }
}
