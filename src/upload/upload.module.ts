import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { UploadService } from './upload.service';
import { CloudflareR2Module } from '../cloudflare-r2/cloudflare-r2.module';

@Module({
  imports: [ConfigModule, CloudflareR2Module],
  providers: [UploadService],
  exports: [UploadService],
})
export class UploadModule {}
