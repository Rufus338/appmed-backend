import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PaginatedResponse } from '../dto/pagination-query.dto';

@Injectable()
export class PaginationInterceptor<T>
  implements NestInterceptor<T, PaginatedResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<PaginatedResponse<T>> {
    return next.handle().pipe(
      map((data) => {
        if (!data || !data.items || !data.meta) {
          return data;
        }

        return {
          data: data.items,
          meta: {
            total: data.meta.total,
            page: data.meta.page,
            limit: data.meta.limit,
            totalPages: Math.ceil(data.meta.total / data.meta.limit),
          },
        };
      }),
    );
  }
}
