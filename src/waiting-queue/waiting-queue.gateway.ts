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
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffMembership } from '../staff/entities/staff-membership.entity';

@WebSocketGateway({
  cors: {
    origin: [
      ...(
        process.env.CORS_ORIGIN ||
        process.env.FRONTEND_URL ||
        'http://localhost:5173'
      )
        .split(',')
        .map((s) => s.trim()),
      'http://tauri.localhost', // ✅ Tauri desktop (WebView2)
      'https://tauri.localhost',
    ],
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
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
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
  async handleJoinRoom(client: Socket, room: string) {
    const user = client.data.user;
    if (!user) {
      client.emit('error', { message: 'Non authentifié' });
      return;
    }

    // WaitingQueue rooms follow the pattern "department-N"
    const departmentMatch = /^department-(\d+)$/.exec(room);

    if (departmentMatch) {
      const departmentId = Number(departmentMatch[1]);
      const allowed = await this.canAccessDepartmentRoom(user, departmentId);
      if (!allowed) {
        this.logger.warn(
          `Access denied: staff ${user.sub} tried to join queue room ${room}`,
        );
        client.emit('error', { message: 'Accès refusé à ce département' });
        return;
      }
    } else {
      // Unknown room pattern — deny by default (fail-closed)
      this.logger.warn(
        `Access denied: staff ${user.sub} tried to join unknown queue room: ${room}`,
      );
      client.emit('error', { message: 'Room inconnue' });
      return;
    }

    client.join(room);
    this.logger.log(
      `Client ${client.id} (staff ${user.sub}) joined queue room ${room}`,
    );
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

  /**
   * Returns true if the authenticated staff can access the given department room.
   * Staff without a departmentId restriction (global scope) always pass.
   */
  private async canAccessDepartmentRoom(
    user: { sub: string },
    departmentId: number,
  ): Promise<boolean> {
    try {
      const membership = await this.membershipRepository.findOne({
        where: { id: user.sub },
        relations: ['roles'],
      });
      if (!membership) return false;
      return membership.canAccessDepartment(departmentId);
    } catch {
      return false;
    }
  }
}
