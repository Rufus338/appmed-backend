import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SiemExporterService } from './siem-exporter.service';

/**
 * Phase 8 — SIEM & Security Operations
 */
@Module({
  imports: [ConfigModule],
  providers: [SiemExporterService],
  exports: [SiemExporterService],
})
export class SiemModule {}
