// src/staff/staff.module.ts
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule'; // ✅ NOUVEAU: CronJobs
import { Staff } from './staff.entity';
import { User } from '../user/user.entity';
import { Department } from '../department/department.entity';
import { AuthAccount } from '../auth/entities/auth-account.entity';
import { Identity } from '../auth/entities/identity.entity';
import { ProfessionalCredential } from '../auth/entities/professional-credential.entity';
import { StaffMembership } from './entities/staff-membership.entity';
import { MembershipRole } from './entities/membership-role.entity';
import { MembershipCapability } from './entities/membership-capability.entity';
import { RoleChangeRequest } from './entities/role-change-request.entity';
import { StaffIdentityMapping } from './entities/staff-identity-mapping.entity';
import { IdentityMergeLog } from '../auth/entities/identity-merge-log.entity';
import { StaffService } from './staff.service';
import { StaffController } from './staff.controller';
import { StaffGuard } from './staff.guard';
import { StaffJwtAuthGuard } from './guards/staff-jwt-auth.guard';
import { JwtStrategyStaff } from './jwt/jwt.strategy.staff';
import { DepartmentScopeGuard } from './guards/department-scope.guard';
import { RolesInternesGuard } from './guards/roles-internes.guard';
import { InvitationService } from './services/invitation.service';
import { StaffMigrationService } from './services/staff-migration.service';
import { PendingInvitationService } from './services/pending-invitation.service';
import { MembershipRoleService } from './services/membership-role.service';
// ✅ NOUVEAUX SERVICES (Phase 6 Security)
import { RedisInvitationStore } from './services/redis-invitation.store';
import { RateLimitingService } from './services/rate-limiting.service';
import { EmailDomainWhitelistService } from './services/email-domain-whitelist.service';
import { DeviceFingerprintService } from './services/device-fingerprint.service';
import { PhoneNormalizationService } from './services/phone-normalization.service';
import { IdentityResolverService } from './services/identity-resolver.service';
import { IdentityMergeService } from './services/identity-merge.service';
import { SmsService } from './services/sms.service';
import { StaffOtpService } from './services/staff-otp.service';
import { StaffOnboardingService } from './services/staff-onboarding.service';
import { CapabilityService } from './services/capability.service';
import { RoleChangeWorkflowService } from './services/role-change-workflow.service';
import { CapabilityGuard } from './guards/capability.guard';
import { RolesOrCapabilitiesGuard } from './guards/roles-or-capabilities.guard';
import { UserModule } from '../user/user.module';
import { SecurityModule } from '../security/security.module';
import { AuditModule } from '../audit/audit.module';
import { JwtService } from '@nestjs/jwt';
import { NotificationModule } from '../notification/notification.module';
import { EmailModule } from '../email/email.module';
import { CloudflareR2Module } from '../cloudflare-r2/cloudflare-r2.module';
import { QuotaModule } from '../quota/quota.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Staff,
      User,
      Department,
      AuthAccount,
      Identity,
      ProfessionalCredential,
      StaffMembership,
      MembershipRole,
      MembershipCapability,
      RoleChangeRequest,
      StaffIdentityMapping,
      IdentityMergeLog,
    ]),
    // ✅ NOTE: CacheModule is globally registered in app.module.ts - do not re-register here
    // Using global CacheModule for consistent Redis/in-memory cache across all services

    // ✅ NOUVEAU: Schedule Module pour CronJobs
    ScheduleModule.forRoot(),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => ({
        secret:
          cs.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: {
          expiresIn: cs.get<string>('JWT_EXPIRES_IN') || '3600s',
        } as any,
      }),
      inject: [ConfigService],
    }),
    CloudflareR2Module,
    QuotaModule,
    forwardRef(() => UserModule),
    forwardRef(() => SecurityModule),
    forwardRef(() => AuditModule),
    forwardRef(() => NotificationModule),
    forwardRef(() => EmailModule),
  ],
  controllers: [StaffController],
  providers: [
    StaffService,
    InvitationService,
    PendingInvitationService,
    MembershipRoleService,
    StaffGuard,
    StaffJwtAuthGuard,
    JwtStrategyStaff,
    DepartmentScopeGuard,
    RolesInternesGuard,
    StaffMigrationService,
    // ✅ NOUVEAUX SERVICES (Phase 6 Security)
    RedisInvitationStore,
    RateLimitingService,
    EmailDomainWhitelistService,
    DeviceFingerprintService,
    PhoneNormalizationService,
    IdentityResolverService,
    IdentityMergeService,
    SmsService,
    StaffOtpService,
    StaffOnboardingService,
    CapabilityService,
    CapabilityGuard,
    RolesOrCapabilitiesGuard,
    RoleChangeWorkflowService,
  ],
  exports: [
    StaffService,
    InvitationService,
    PendingInvitationService,
    MembershipRoleService,
    StaffGuard,
    StaffJwtAuthGuard,
    DepartmentScopeGuard,
    RolesInternesGuard,
    StaffMigrationService,
    // ✅ EXPORTER nouveaux services pour autres modules
    RedisInvitationStore,
    RateLimitingService,
    EmailDomainWhitelistService,
    DeviceFingerprintService,
    PhoneNormalizationService,
    IdentityResolverService,
    IdentityMergeService,
    SmsService,
    StaffOtpService,
    StaffOnboardingService,
    CapabilityService,
    CapabilityGuard,
    RolesOrCapabilitiesGuard,
    RoleChangeWorkflowService,
    TypeOrmModule,
    JwtModule,
  ],
})
export class StaffModule {}
