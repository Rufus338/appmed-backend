import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { classToPlain } from 'class-transformer';

/**
 * Intercepteur qui transforme les réponses de l'API
 * - Supprime les champs sensibles (@Exclude())
 * - Transforme les entités en objets simples
 * - Ajoute une structure standard aux réponses
 */
@Injectable()
export class ResponseTransformInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      map((data) => {
        // Si la réponse est un tableau avec count (pagination)
        if (Array.isArray(data) && data.length === 2 && typeof data[1] === 'number') {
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
    );
  }
} 