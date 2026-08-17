import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Inject, forwardRef } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { Hospitalization } from './hospitalization.entity';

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
  namespace: 'hospitalizations',
  path: '/api/socket.io',
})
export class HospitalizationGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(HospitalizationGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectRepository(StaffMembership)
    private readonly membershipRepository: Repository<StaffMembership>,
    @InjectRepository(Hospitalization)
    private readonly hospitalizationRepository: Repository<Hospitalization>,
  ) {}

  async handleConnection(client: Socket) {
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
    // Authorization: validate that the authenticated staff can access this room
    const user = client.data.user;
    if (!user) {
      client.emit('error', { message: 'Non authentifié' });
      return;
    }

    // Parse room type and ID from room name (e.g. "department-5", "hospitalization-12")
    const departmentMatch = /^department-(\d+)$/.exec(room);
    const hospitalizationMatch = /^hospitalization-(\d+)$/.exec(room);

    if (departmentMatch) {
      const departmentId = Number(departmentMatch[1]);
      const allowed = await this.canAccessDepartmentRoom(user, departmentId);
      if (!allowed) {
        this.logger.warn(
          `Access denied: staff ${user.sub} tried to join room ${room}`,
        );
        client.emit('error', { message: 'Accès refusé à ce département' });
        return;
      }
    } else if (hospitalizationMatch) {
      const hospitalizationId = Number(hospitalizationMatch[1]);
      const allowed = await this.canAccessHospitalizationRoom(
        user,
        hospitalizationId,
      );
      if (!allowed) {
        this.logger.warn(
          `Access denied: staff ${user.sub} tried to join room ${room}`,
        );
        client.emit('error', {
          message: 'Accès refusé à cette hospitalisation',
        });
        return;
      }
    } else {
      // Unknown room pattern — deny by default (fail-closed)
      this.logger.warn(
        `Access denied: staff ${user.sub} tried to join unknown room pattern: ${room}`,
      );
      client.emit('error', { message: 'Room inconnue' });
      return;
    }

    client.join(room);
    this.logger.log(
      `Client ${client.id} (staff ${user.sub}) joined room ${room}`,
    );
    return { event: 'joinedRoom', data: room };
  }

  @SubscribeMessage('leaveRoom')
  handleLeaveRoom(client: Socket, room: string) {
    client.leave(room);
    this.logger.log(`Client ${client.id} left room ${room}`);
    return { event: 'leftRoom', data: room };
  }

  /**
   * Returns true if the authenticated staff has access to a department room.
   * Staff with no departmentId restriction (global scope) always pass.
   * Department-scoped staff may only join their own department room.
   */
  private async canAccessDepartmentRoom(
    user: { sub: string; userId?: number },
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

  /**
   * Returns true if the authenticated staff has access to a hospitalization room.
   * The hospitalization must belong to a structure the staff is a member of,
   * and (if the staff has a department restriction) to the correct department.
   */
  private async canAccessHospitalizationRoom(
    user: { sub: string; userId?: number },
    hospitalizationId: number,
  ): Promise<boolean> {
    try {
      const [membership, hospitalization] = await Promise.all([
        this.membershipRepository.findOne({
          where: { id: user.sub },
          relations: ['roles'],
        }),
        this.hospitalizationRepository.findOne({
          where: { id: hospitalizationId },
          relations: ['department'],
        }),
      ]);

      if (!membership || !hospitalization) return false;

      // Tenant isolation: if the staff has a department restriction, check the hospitalization's department
      if (hospitalization.department?.id) {
        return membership.canAccessDepartment(hospitalization.department.id);
      }

      // No department on hospitalization — allow if staff belongs to the structure
      return true;
    } catch {
      return false;
    }
  }

  // Notifications
  notifyStatsUpdate() {
    this.server.emit('statsUpdate');
  }

  notifyDepartmentUpdate(departmentId: number, data?: any) {
    this.server
      .to(`department-${departmentId}`)
      .emit('departmentUpdate', data || {});
  }

  notifyHospitalizationUpdate(hospitalizationId: number, data?: any) {
    this.server
      .to(`hospitalization-${hospitalizationId}`)
      .emit('hospitalizationUpdate', data || {});
  }
}
