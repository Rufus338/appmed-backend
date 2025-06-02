import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const user = req.user?.userId;
    const path = req.url;
    const method = req.method;
    const start = Date.now();
    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - start;
        console.log(`[AUDIT] User:${user} ${method} ${path} ${duration}ms`);
      }),
    );
  }
}

// Appliquer globalement dans main.ts (sans modifier logique métier)
// app.useGlobalInterceptors(new AuditInterceptor());
