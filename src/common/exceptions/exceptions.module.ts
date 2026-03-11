import { Module, Global } from '@nestjs/common';

/**
 * ✅ 5.2: Module global pour les exceptions structurées
 */
@Global()
@Module({
  providers: [],
  exports: [],
})
export class ExceptionsModule {}

