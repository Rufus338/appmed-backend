import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  HttpException,
  Logger,
  StreamableFile,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { map, catchError } from 'rxjs/operators';
import { classToPlain } from 'class-transformer';

/**
 * Intercepteur qui transforme les réponses de l'API
 * - Supprime les champs sensibles (@Exclude())
 * - Transforme les entités en objets simples
 * - Ajoute une structure standard aux réponses
 * - Gère les erreurs JWT correctement
 */
@Injectable()
export class ResponseTransformInterceptor implements NestInterceptor {
  private readonly logger = new Logger(ResponseTransformInterceptor.name);

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => {
        // ⚠️ IMPORTANT: Ne jamais envelopper les réponses binaires/stream
        if (data instanceof StreamableFile || Buffer.isBuffer(data)) {
          return data;
        }

        // Si la réponse est un tableau avec count (pagination)
        if (
          Array.isArray(data) &&
          data.length === 2 &&
          typeof data[1] === 'number'
        ) {
          const [items, count] = data;
          return {
            status: context.switchToHttp().getResponse().statusCode,
            data: {
              items: classToPlain(items),
              total: count,
            },
            timestamp: new Date().toISOString(),
          };
        }

        // Réponse standard
        return {
          status: context.switchToHttp().getResponse().statusCode,
          data: classToPlain(data),
          timestamp: new Date().toISOString(),
        };
      }),
      // 🔒 NOUVEAU : Gestion des erreurs JWT et autres
      catchError((error) => {
        // Ne pas tenter de transformer les erreurs, les laisser passer au filtre
        return throwError(() => error);
      }),
    );
  }
}
