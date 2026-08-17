import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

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
  namespace: 'notifications',
  path: '/api/socket.io', // ✅ CRITIQUE: Forcer le chemin avec le préfixe pour Railway/Frontend
  transports: ['websocket', 'polling'], // ✅ SÉCURITÉ: Priorité au websocket
})
export class NotificationGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(NotificationGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  afterInit(server: Server) {
    this.logger.log('Notification Gateway initialized');
  }

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth.token || client.handshake.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        this.logger.warn(`Client ${client.id} has no token, disconnecting`);
        client.disconnect();
        return;
      }

      // ✅ CRITIQUE: Vérifier JWT avec le secret
      const jwtSecret = this.configService.get<string>('JWT_SECRET');
      if (!jwtSecret) {
        this.logger.error('JWT_SECRET non défini - impossible d\'authentifier les WebSockets');
        client.disconnect();
        return;
      }

      const payload = await this.jwtService.verifyAsync(token, {
        secret: jwtSecret,
      });
      
      client.data.userId = payload.userId || payload.sub;
      client.data.membershipId = payload.membershipId;
      client.data.role = payload.role;

      // Joindre la room de l'utilisateur/membership
      const room = payload.membershipId ? `membership-${payload.membershipId}` : `user-${payload.userId || payload.sub}`;
      client.join(room);

      // Log minimal pour sécurité (sans exposer les IDs)
      this.logger.log(`Client ${client.id} authenticated and joined room`);
    } catch (error: any) {
      this.logger.error(`Authentication error: ${error?.message || 'Unknown error'}`);
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
  }

  /**
   * Envoyer une notification à un utilisateur
   */
  notifyUser(userId: number, notification: any) {
    this.server.to(`user-${userId}`).emit('notification', notification);
    // Log minimal pour sécurité
  }

  /**
   * Envoyer une notification à un membership
   */
  notifyMembership(membershipId: string, notification: any) {
    this.server.to(`membership-${membershipId}`).emit('notification', notification);
    // Log minimal pour sécurité
  }

  /**
   * Envoyer une notification à un utilisateur ou membership
   */
  notify(userId?: number, membershipId?: string, notification?: any) {
    // Si on a les deux, envoyer aux deux rooms pour s'assurer que la notification arrive
    if (membershipId && userId) {
      this.notifyMembership(membershipId, notification);
      this.notifyUser(userId, notification);
      this.logger.log(`Notification envoyée à user-${userId} ET membership-${membershipId}`);
    } else if (membershipId) {
      this.notifyMembership(membershipId, notification);
    } else if (userId) {
      this.notifyUser(userId, notification);
    }
  }

  /**
   * Notifier le nombre de notifications non lues
   */
  notifyUnreadCount(userId?: number, membershipId?: string, count?: number) {
    const room = membershipId ? `membership-${membershipId}` : `user-${userId}`;
    this.server.to(room).emit('unreadCount', { count: count || 0 });
  }
}

