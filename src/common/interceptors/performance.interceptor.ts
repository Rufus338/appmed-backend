import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request } from 'express';

/**
 * PerformanceInterceptor — Logs slow HTTP requests and tracks per-route latency.
 *
 * - Requests slower than SLOW_THRESHOLD_MS are logged as WARN
 * - Every request is DEBUG-logged with method, path and duration
 * - No external dependency; works even when Redis is disabled
 */
@Injectable()
export class PerformanceInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Performance');
  /** Requests slower than this threshold are flagged as slow (ms) */
  private static readonly SLOW_THRESHOLD_MS = 500;

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest<Request>();
    const start = Date.now();
    const label = `${req.method} ${req.url}`;

    return next.handle().pipe(
      tap({
        next: () => this.logDuration(label, start),
        error: () => this.logDuration(label, start, true),
      }),
    );
  }

  private logDuration(label: string, start: number, isError = false): void {
    const ms = Date.now() - start;
    if (isError || ms >= PerformanceInterceptor.SLOW_THRESHOLD_MS) {
      this.logger.warn(`🐢 SLOW [${ms}ms] ${label}`);
    } else {
      this.logger.debug(`[${ms}ms] ${label}`);
    }
  }
}
