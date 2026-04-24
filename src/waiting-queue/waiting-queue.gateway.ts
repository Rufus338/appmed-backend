import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Inject, forwardRef } from '@nestjs/common';
import { WaitingQueueService } from './waiting-queue.service';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@WebSocketGateway({
  cors: {
    origin: (
      process.env.CORS_ORIGIN ||
      process.env.FRONTEND_URL ||
      'http://localhost:5173'
    )
      .split(',')
      .map((s) => s.trim()),
    credentials: true,
  },
  namespace: 'waiting-queue',
  path: '/api/socket.io',
})
export class WaitingQueueGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(WaitingQueueGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    @Inject(forwardRef(() => WaitingQueueService))
    private readonly waitingQueueService: WaitingQueueService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
    try {
      const token = client.handshake.auth.token;
      if (!token) {
        this.logger.warn(`Client ${client.id} has no token, disconnecting`);
        client.disconnect();
        return;
      }

      // ✅ CRITIQUE: Vérifier JWT avec le secret
      const jwtSecret = this.configService.get<string>('JWT_SECRET');
      if (!jwtSecret) {
        this.logger.error(
          "JWT_SECRET non défini - impossible d'authentifier les WebSockets",
        );
        client.disconnect();
        return;
      }

      const payload = await this.jwtService.verifyAsync(token, {
        secret: jwtSecret,
      });

      client.data.user = payload;
    } catch (error: any) {
      this.logger.error(
        `Authentication error: ${error?.message || 'Unknown error'}`,
      );
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    // Log minimal pour sécurité
  }

  @SubscribeMessage('joinRoom')
  handleJoinRoom(client: Socket, room: string) {
    client.join(room);
    this.logger.log(`Client ${client.id} joined room ${room}`);
    return { event: 'joinedRoom', data: room };
  }

  @SubscribeMessage('leaveRoom')
  handleLeaveRoom(client: Socket, room: string) {
    client.leave(room);
    this.logger.log(`Client ${client.id} left room ${room}`);
    return { event: 'leftRoom', data: room };
  }

  notifyQueueUpdate(departmentId: number, data: any) {
    this.server.to(`department-${departmentId}`).emit('queueUpdate', data);
    this.logger.log(`Queue update sent to department-${departmentId}`);
  }
}
