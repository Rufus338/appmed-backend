import { Module } from '@nestjs/common';
import { DlpService } from './dlp.service';
import { AuditModule } from '../../audit/audit.module';

/**
 * Phase 6 — Data Loss Prevention (DLP)
 */
@Module({
  imports: [AuditModule],
  providers: [DlpService],
  exports: [DlpService],
})
export class DlpModule {}
