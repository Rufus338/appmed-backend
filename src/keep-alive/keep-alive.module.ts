import { Module, Global } from '@nestjs/common';
import { KeepAliveService } from './keep-alive.service';

@Global()
@Module({
  providers: [KeepAliveService],
  exports: [KeepAliveService],
})
export class KeepAliveModule {}
