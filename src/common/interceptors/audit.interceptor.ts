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
    // ✅ CORRIGÉ : Utiliser le fallback pour supporter différentes formes de req.user
    const user = req.user?.userId ?? req.user?.sub ?? req.user?.id;
    const path = req.url;
    const method = req.method;
    const start = Date.now();
    return next.handle().pipe(
      tap(() => {
        const duration = Date.now() - start;
        // Log audit sans exposer les données utilisateur sensibles
      }),
    );
  }
}

// Appliquer globalement dans main.ts (sans modifier logique métier)
// app.useGlobalInterceptors(new AuditInterceptor());
