import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { randomUUID } from 'crypto';
import { ApiLogsService } from './api-logs.service';
import { UsageService } from './usage.service';
import { DeveloperEnvironment } from '../entities/api-key.entity';
import { PrometheusMetricsService } from '../../../observability/prometheus-metrics.service';

@Injectable()
export class ApiLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ApiLoggingInterceptor.name);

  constructor(
    private readonly apiLogsService: ApiLogsService,
    private readonly usageService: UsageService,
    private readonly prometheusMetrics: PrometheusMetricsService,
  ) {}

  private resolveAuthSystem(
    req: any,
  ): 'staff' | 'user' | 'oauth_client' | 'api_key' | 'anonymous' | 'unknown' {
    if (req?.apiKey?.id) return 'api_key';

    const user = req?.user;
    if (user?.membershipId || user?.membership || user?.staffId) return 'staff';
    if (user?.userId || user?.role === 'user' || req?.user_type === 'user')
      return 'user';

    if ((req?.originalUrl || req?.url || '').includes('/developer/oauth')) {
      return 'oauth_client';
    }

    if (!user) return 'anonymous';
    return 'unknown';
  }

  private resolveActorType(req: any): string {
    const user = req?.user;
    if (!user) return 'anonymous';
    if (user?.membership?.role) return String(user.membership.role);
    if (user?.role) return String(user.role);
    if (user?.user_type) return String(user.user_type);
    return 'authenticated';
  }

  private static readonly SENSITIVE_KEY_PATTERN =
    /(password|passwd|token|refreshtoken|accesstoken|authorization|secret|apikey|api_key|otp|mfa|cvv|cardnumber|iban|diagnostic|diagnosis|observation|allergies|antecedent)/i;

  /**
   * ✅ SÉCURITÉ: masque récursivement les champs sensibles/PHI avant stockage
   * du corps de requête/réponse (la fonctionnalité de logs reste inchangée).
   */
  private maskSensitive(value: any, depth = 0): any {
    if (depth > 6 || value === null || value === undefined) {
      return value;
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.maskSensitive(item, depth + 1));
    }
    if (typeof value !== 'object') {
      return value;
    }
    const result: Record<string, any> = {};
    for (const [key, nested] of Object.entries(value)) {
      result[key] = ApiLoggingInterceptor.SENSITIVE_KEY_PATTERN.test(key)
        ? '***'
        : this.maskSensitive(nested, depth + 1);
    }
    return result;
  }

  private resolveActorId(req: any): string | undefined {    const user = req?.user;
    if (!user) return undefined;

    const rawActorId =
      user?.membershipId ||
      user?.membership?.id ||
      user?.userId ||
      user?.id ||
      user?.publicId ||
      user?.email;

    if (rawActorId === undefined || rawActorId === null) return undefined;
    const actorId = String(rawActorId).trim();
    return actorId || undefined;
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const res = context.switchToHttp().getResponse();
    const start = Date.now();

    if (!req || !res || !req.url || req.url.includes('/api/docs')) {
      return next.handle();
    }

    const traceId =
      req.headers['x-correlation-id'] ||
      req.headers['x-trace-id'] ||
      randomUUID();
    req.traceId = traceId;

    return next.handle().pipe(
      tap((responseBody) => {
        void this.logRequestSafely(req, res, start, traceId, responseBody);
      }),
    );
  }

  private async logRequestSafely(
    req: any,
    res: any,
    start: number,
    traceId: string,
    responseBody: unknown,
  ): Promise<void> {
    try {
      const latencyMs = Date.now() - start;
      const environment =
        req.headers['x-mediqora-env'] === 'production'
          ? DeveloperEnvironment.PRODUCTION
          : DeveloperEnvironment.SANDBOX;

      const statusCode = Number(res.statusCode || 200);
      const apiKeyId = req.apiKey?.id;
      const authSystem = this.resolveAuthSystem(req);
      const actorType = this.resolveActorType(req);
      const actorId = this.resolveActorId(req);

      await this.apiLogsService.logRequest({
        endpoint: req.originalUrl || req.url,
        method: req.method,
        statusCode,
        latencyMs,
        traceId,
        apiKeyId,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        requestBody: this.maskSensitive(req.body),
        responseBody: this.maskSensitive(
          responseBody as Record<string, any> | undefined,
        ),
        environment,
        metadata: {
          authSystem,
          actorType,
          actorId,
          userType: req?.user?.type || req?.user_type || null,
          userEmail: req?.user?.email || null,
        },
      });

      await this.usageService.trackRequest({
        apiKeyId,
        environment,
        latencyMs,
        statusCode,
      });

      const endpoint = req.originalUrl || req.url || '';
      if (endpoint.includes('/developer')) {
        this.prometheusMetrics.recordDeveloperApiRequest({
          endpoint,
          method: req.method,
          statusCode,
          latencyMs,
          environment,
          authSystem,
          actorType,
        });
      }
    } catch (error) {
      this.logger.error(
        `[ApiLoggingInterceptor] Non-fatal logging failure on ${req?.method || 'UNKNOWN'} ${req?.originalUrl || req?.url || ''}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
