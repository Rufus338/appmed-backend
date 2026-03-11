import {
  Injectable,
  CanActivate,
  ExecutionContext,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { IntrusionDetectionService } from '../intrusion-detection.service';

/**
 * ✅ HAUTE #12: Guard de détection d'intrusion
 * 
 * Intègre la détection d'intrusion dans le pipeline de sécurité
 */
@Injectable()
export class IntrusionDetectionGuard implements CanActivate {
  private readonly logger = new Logger(IntrusionDetectionGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly intrusionDetectionService: IntrusionDetectionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const handler = context.getHandler();
    const controller = context.getClass();

    // Vérifier si la route est marquée comme publique (skip IDS)
    const isPublic = this.reflector.getAllAndOverride<boolean>('isPublic', [
      handler,
      controller,
    ]);

    if (isPublic) {
      return true;
    }

    const ip = request.ip || request.socket?.remoteAddress || 'unknown';
    const userAgent = request.get('User-Agent');
    const user = (request as any).user;
    const staff = (request as any).staff;
    const userId = user?.id || user?.userId;
    const staffId = staff?.id;

    // Détecter les anomalies de manière asynchrone (ne bloque pas la requête)
    setImmediate(async () => {
      try {
        const event = await this.intrusionDetectionService.detectAnomalies(
          userId,
          staffId,
          ip,
          request.method,
          true, // On assume succès pour l'instant (sera mis à jour par le guard d'auth)
          userAgent,
        );

        if (event) {
          this.logger.warn(`Intrusion détectée: ${event.type}`, {
            severity: event.severity,
            ip,
            userId,
            staffId,
          });
        }
      } catch (error) {
        // Ne pas bloquer la requête en cas d'erreur dans la détection
        this.logger.error('Erreur dans la détection d\'intrusion', error);
      }
    });

    return true; // Ne bloque jamais la requête, seulement détecte
  }
}

