import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger, Injectable } from '@nestjs/common';
import { CacheInvalidationEventDto } from '../dtos/error-response.dto';
import { RedisCacheService } from '../../cache/redis-cache.service';

/**
 * Clinical Context WebSocket Gateway
 *
 * Provides real-time cache invalidation for clinical data.
 * When backend updates clinical data (vitals, allergies, problems, etc.),
 * the gateway broadcasts invalidation events to connected clients.
 *
 * This eliminates the 5-minute stale window in client caches.
 *
 * Usage:
 * - Client connects: ws://backend/ws/clinical-context
 * - Client subscribes: socket.emit('subscribe_clinical_context', { patientId, tenantId })
 * - Backend publishes: gateway.broadcastContextUpdate({ patientId, contextVersion, ... })
 * - Client receives: socket.on('context_updated', (event) => { cache.invalidate() })
 */
@WebSocketGateway({
  namespace: 'ws/clinical-context',
  path: '/api/socket.io', // ✅ CRITIQUE: même chemin que les autres gateways (préfixe /api)
  cors: {
    origin: [
      ...(process.env.FRONTEND_URL || 'http://localhost:3000')
        .split(',')
        .map((s) => s.trim()),
      'http://tauri.localhost', // ✅ Tauri desktop (WebView2)
      'https://tauri.localhost',
    ],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
})
@Injectable()
export class ClinicalContextWebSocketGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(ClinicalContextWebSocketGateway.name);

  /**
   * Map of connected sockets to their subscriptions
   * Structure: { socketId: { patientId, tenantId, userId } }
   */
  private clientSubscriptions = new Map<
    string,
    { patientId: string; tenantId: string; userId: string }
  >();

  constructor(private readonly cacheService: RedisCacheService) {}

  /**
   * Initialize WebSocket gateway
   */
  afterInit(server: Server) {
    this.logger.log('Clinical Context WebSocket Gateway initialized');
  }

  /**
   * Handle client connection
   */
  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);
    client.emit('connected', { message: 'Connected to Clinical Context updates' });
  }

  /**
   * Handle client disconnection
   */
  handleDisconnect(client: Socket) {
    this.logger.log(`Client disconnected: ${client.id}`);
    this.clientSubscriptions.delete(client.id);
  }

  /**
   * Subscribe to clinical context updates for a patient
   *
   * @param data - { patientId: string, tenantId: string }
   * @param client - Connected socket
   */
  @SubscribeMessage('subscribe_clinical_context')
  handleSubscribe(
    @MessageBody() data: { patientId: string; tenantId: string; userId: string },
    @ConnectedSocket() client: Socket,
  ) {
    try {
      const { patientId, tenantId, userId } = data;

      if (!patientId || !tenantId || !userId) {
        client.emit('error', { message: 'Missing required fields: patientId, tenantId, userId' });
        return;
      }

      // Store subscription
      this.clientSubscriptions.set(client.id, { patientId, tenantId, userId });

      // Join room for broadcasts
      const roomId = `clinical-context-${tenantId}-${patientId}`;
      client.join(roomId);

      this.logger.log(`Client ${client.id} subscribed to clinical context: ${roomId}`);

      client.emit('subscribed', {
        roomId,
        message: `Subscribed to updates for patient ${patientId}`,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Subscription error: ${errorMessage}`);
      client.emit('error', { message: 'Failed to subscribe' });
    }
  }

  /**
   * Unsubscribe from clinical context updates
   *
   * @param data - { patientId: string, tenantId: string }
   * @param client - Connected socket
   */
  @SubscribeMessage('unsubscribe_clinical_context')
  handleUnsubscribe(
    @MessageBody() data: { patientId: string; tenantId: string },
    @ConnectedSocket() client: Socket,
  ) {
    try {
      const { patientId, tenantId } = data;
      const roomId = `clinical-context-${tenantId}-${patientId}`;

      client.leave(roomId);
      this.clientSubscriptions.delete(client.id);

      this.logger.log(`Client ${client.id} unsubscribed from ${roomId}`);

      client.emit('unsubscribed', { roomId });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Unsubscription error: ${errorMessage}`);
      client.emit('error', { message: 'Failed to unsubscribe' });
    }
  }

  /**
   * Broadcast clinical context update to all subscribed clients
   *
   * Called by clinical context services when data changes (vitals, allergies, etc.)
   *
   * @param event - Cache invalidation event
   */
  broadcastContextUpdate(event: CacheInvalidationEventDto) {
    try {
      const { patientId, type } = event;

      // Extract tenantId from context if available, otherwise skip broadcast
      const tenantId = (event as any).tenantId;
      if (!tenantId) {
        this.logger.warn('Cannot broadcast: tenantId missing from event');
        return;
      }

      const roomId = `clinical-context-${tenantId}-${patientId}`;

      this.logger.debug(
        `Broadcasting ${type} update to room ${roomId}: version=${event.contextVersion}`,
      );

      this.server.to(roomId).emit('context_updated', {
        ...event,
        receivedAt: new Date().toISOString(),
      });

      // Track broadcast in Redis for debugging
      this.cacheService
        .set(
          `broadcast:${roomId}:${event.contextVersion}`,
          event,
          { ttl: 3600 }, // 1 hour TTL
        )
        .catch((error) => {
          const errorMessage = error instanceof Error ? error.message : String(error);
          this.logger.error(`Failed to track broadcast: ${errorMessage}`);
        });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Broadcast error: ${errorMessage}`);
    }
  }

  /**
   * Broadcast feature flag change to all clients
   *
   * Called when backend updates feature flags
   *
   * @param tenantId - Tenant ID
   * @param flagName - Feature flag name
   * @param enabled - New enabled state
   */
  broadcastFeatureFlagChange(tenantId: string, flagName: string, enabled: boolean) {
    try {
      const roomId = `feature-flags-${tenantId}`;

      this.logger.log(`Broadcasting feature flag change: ${flagName}=${enabled}`);

      this.server.to(roomId).emit('feature_flag_changed', {
        type: 'FEATURE_FLAG_CHANGED',
        flagName,
        enabled,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Feature flag broadcast error: ${errorMessage}`);
    }
  }

  /**
   * Broadcast alert update to all subscribed clients
   *
   * @param tenantId - Tenant ID
   * @param patientId - Patient ID
   * @param alertId - Alert ID
   */
  broadcastAlertUpdate(tenantId: string, patientId: string, alertId: string) {
    try {
      const roomId = `clinical-context-${tenantId}-${patientId}`;

      this.server.to(roomId).emit('alert_updated', {
        type: 'ALERT_UPDATED',
        alertId,
        patientId,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`Alert broadcast error: ${errorMessage}`);
    }
  }

  /**
   * Get currently connected client count
   */
  getConnectedClientCount(): number {
    return this.server.engine.clientsCount;
  }

  /**
   * Get subscriptions for a specific patient
   */
  getPatientSubscriptions(tenantId: string, patientId: string): string[] {
    const roomId = `clinical-context-${tenantId}-${patientId}`;
    const sockets = this.server.sockets.adapter.rooms.get(roomId);
    return sockets ? Array.from(sockets) : [];
  }
}
