import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { StaffConversationParticipant } from './staff-conversation-participant.entity';

interface MessagingSocketAuthPayload {
  token?: string;
  deviceFingerprint?: string;
  sessionId?: string;
}

interface MessagingSocketState {
  membershipId?: string;
  structureId?: string;
  userId?: number;
}

@Injectable()
@WebSocketGateway({
  cors: {
    origin: [
      ...(process.env.FRONTEND_URL || 'https://app.mediqora.org')
        .split(',')
        .map((s) => s.trim()),
      'http://tauri.localhost', // ✅ Tauri desktop (WebView2)
      'https://tauri.localhost',
    ],
    credentials: true,
  },
  namespace: 'messages',
  path: '/api/socket.io',
  transports: ['websocket', 'polling'],
})
export class StaffMessagingGateway {
  private readonly logger = new Logger(StaffMessagingGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(StaffConversationParticipant)
    private readonly participantRepository: Repository<StaffConversationParticipant>,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const authPayload = client.handshake.auth as MessagingSocketAuthPayload;
      const token =
        authPayload?.token ||
        client.handshake.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        throw new UnauthorizedException('Jeton WebSocket manquant');
      }

      const jwtSecret = this.configService.get<string>('JWT_SECRET');
      if (!jwtSecret) {
        throw new UnauthorizedException('JWT_SECRET manquant');
      }

      const payload = await this.jwtService.verifyAsync<any>(token, {
        secret: jwtSecret,
      });

      const deviceFingerprint =
        authPayload?.deviceFingerprint ||
        (client.handshake.headers['x-device-fingerprint'] as
          | string
          | undefined);
      const sessionId =
        authPayload?.sessionId ||
        (client.handshake.headers['x-session-id'] as string | undefined);

      if (
        payload.deviceFingerprint &&
        deviceFingerprint &&
        payload.deviceFingerprint !== deviceFingerprint
      ) {
        throw new UnauthorizedException('Device fingerprint invalide');
      }

      if (payload.sessionId && sessionId && payload.sessionId !== sessionId) {
        throw new UnauthorizedException('Session WebSocket invalide');
      }

      if (!payload.membershipId || !payload.structureId) {
        throw new UnauthorizedException(
          'Contexte membership WebSocket manquant',
        );
      }

      const membership = await this.membershipRepository.findOne({
        where: {
          id: payload.membershipId,
          structureId: payload.structureId,
        },
        relations: ['roles'],
      });

      if (!membership || typeof membership.isCurrentlyActive !== 'function') {
        throw new UnauthorizedException('Membership invalide');
      }

      if (!membership.isCurrentlyActive()) {
        throw new UnauthorizedException('Membership inactif');
      }

      const socketState: MessagingSocketState = {
        membershipId: payload.membershipId,
        structureId: payload.structureId,
        userId: payload.userId || payload.sub,
      };

      client.data = {
        ...client.data,
        ...socketState,
      };

      client.join(this.getMembershipRoom(payload.membershipId));
      this.logger.log(
        `Client messaging ${client.id} authentifié pour membership ${payload.membershipId}`,
      );
    } catch (error) {
      this.logger.warn(
        `Connexion messaging refusée pour ${client.id}: ${error instanceof Error ? error.message : 'erreur inconnue'}`,
      );
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.debug(`Client messaging déconnecté: ${client.id}`);
  }

  @SubscribeMessage('conversation.join')
  async handleConversationJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody('conversationId') conversationId: string,
  ) {
    const membershipId = client.data.membershipId as string | undefined;
    if (!membershipId || !conversationId) {
      return { ok: false };
    }

    const canAccess = await this.canAccessConversation(
      conversationId,
      membershipId,
    );
    if (!canAccess) {
      return { ok: false };
    }

    client.join(this.getConversationRoom(conversationId));
    return { ok: true };
  }

  @SubscribeMessage('conversation.leave')
  handleConversationLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody('conversationId') conversationId: string,
  ) {
    if (!conversationId) {
      return { ok: false };
    }

    client.leave(this.getConversationRoom(conversationId));
    return { ok: true };
  }

  @SubscribeMessage('typing.start')
  async handleTypingStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const membershipId = client.data.membershipId as string | undefined;
    if (!membershipId || !payload?.conversationId) {
      return { ok: false };
    }

    const canAccess = await this.canAccessConversation(
      payload.conversationId,
      membershipId,
    );
    if (!canAccess) {
      return { ok: false };
    }

    client
      .to(this.getConversationRoom(payload.conversationId))
      .emit('typing.started', {
        conversationId: payload.conversationId,
        membershipId,
      });

    return { ok: true };
  }

  @SubscribeMessage('typing.stop')
  async handleTypingStop(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { conversationId?: string },
  ) {
    const membershipId = client.data.membershipId as string | undefined;
    if (!membershipId || !payload?.conversationId) {
      return { ok: false };
    }

    const canAccess = await this.canAccessConversation(
      payload.conversationId,
      membershipId,
    );
    if (!canAccess) {
      return { ok: false };
    }

    client
      .to(this.getConversationRoom(payload.conversationId))
      .emit('typing.stopped', {
        conversationId: payload.conversationId,
        membershipId,
      });

    return { ok: true };
  }

  emitConversationCreated(membershipId: string, payload: any) {
    this.server
      .to(this.getMembershipRoom(membershipId))
      .emit('conversation.created', payload);
  }

  emitConversationUpdated(membershipId: string, payload: any) {
    this.server
      .to(this.getMembershipRoom(membershipId))
      .emit('conversation.updated', payload);
  }

  emitMessageCreated(conversationId: string, payload: any) {
    this.server
      .to(this.getConversationRoom(conversationId))
      .emit('message.created', payload);
  }

  emitReceiptRead(conversationId: string, payload: any) {
    this.server
      .to(this.getConversationRoom(conversationId))
      .emit('receipt.read', payload);
  }

  emitUnreadCountUpdated(membershipId: string, count: number) {
    this.server
      .to(this.getMembershipRoom(membershipId))
      .emit('unread.count.updated', { count });
  }

  private async canAccessConversation(
    conversationId: string,
    membershipId: string,
  ): Promise<boolean> {
    const participant = await this.participantRepository.findOne({
      where: {
        conversationId,
        membershipId,
      },
      relations: ['conversation'],
    });

    return Boolean(participant && !participant.leftAt);
  }

  private getMembershipRoom(membershipId: string): string {
    return `membership-${membershipId}`;
  }

  private getConversationRoom(conversationId: string): string {
    return `conversation-${conversationId}`;
  }
}
