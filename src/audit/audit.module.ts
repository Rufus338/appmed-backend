import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './audit.entity';
import { AuditService } from './audit.service';
import { ForensicAuditService } from './forensic-audit.service';
import { AuditIntegrityService } from './audit-integrity.service';
import { AuditController } from './audit.controller';
import { AuditInterceptor } from './audit.interceptor';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([AuditLog, Identity, StaffMembership]),
    forwardRef(() => StaffModule),
    forwardRef(() => SecurityModule), // ✅ Pour AccessDecisionService et BreakGlassService utilisés par SecureAuthGuard
  ],
  providers: [
    AuditService,
    ForensicAuditService,
    AuditIntegrityService,
    AuditInterceptor,
    LegacyCompatibilityService,
  ],
  controllers: [AuditController],
  exports: [
    AuditService,
    ForensicAuditService,
    AuditIntegrityService,
    AuditInterceptor,
    LegacyCompatibilityService,
  ],
})
export class AuditModule {}
