import { Module, Global } from '@nestjs/common';
import { CursorPaginationService } from './cursor-pagination.service';

/**
 * ✅ 4.4: Module global pour la pagination cursor-based
 */
@Global()
@Module({
  providers: [CursorPaginationService],
  exports: [CursorPaginationService],
})
export class PaginationModule {}

