import { Module, Global } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { BullModule } from '@nestjs/bull';

// Security Services
import { EncryptionService } from './encryption/encryption.service';
import { HashService } from './hash.service';
import { FileUploadService } from './file-upload.service';
import { PermissionCacheService } from './permissions/permission-cache.service';
import { JwtRotationService } from './jwt-rotation.service';
import { IntrusionDetectionService } from './intrusion-detection.service';

// Audit
import { AuditLog } from '../audit/audit.entity';
import { AuditInterceptor } from '../audit/audit.interceptor';
// Security-specific audit service
import { SecurityAuditService } from './audit.service';

// Rate Limiting
import { RateLimitingModule } from './rate-limiting/rate-limiting.module';
import { RedisCacheModule } from '../cache/redis-cache.module';

// Guards
import { EnhancedStaffGuard } from '../staff/staff.guard.enhanced';
import { TokenRevocationGuard } from './guards/token-revocation.guard';
import { CsrfGuard } from './guards/csrf.guard';
import { IntrusionDetectionGuard } from './guards/intrusion-detection.guard';

// Policies
import { BasePolicy } from './policies/base.policy';
import { PatientPolicy } from './policies/patient.policy';
import { RedisCacheModule } from '../cache/redis-cache.module';

@Global()
@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([AuditLog]),
    CacheModule.register({
      ttl: 300, // 5 minutes
      max: 1000, // Maximum number of items in cache
    }),
    // BullModule.registerQueue({
    //   name: 'audit',
    //   redis: {
    //     host: process.env.REDIS_HOST || 'localhost',
    //     port: parseInt(process.env.REDIS_PORT || '6379'),
    //     password: process.env.REDIS_PASSWORD,
    //   },
    // }),
    RateLimitingModule,    RedisCacheModule, // ✅ HIGH-02: RedisCacheService pour IDS multi-instances  ],
  providers: [
    // Core Security Services
    EncryptionService,
    HashService,
    FileUploadService,
    PermissionCacheService,
    JwtRotationService, // ✅ HAUTE #11: Service de rotation JWT
    IntrusionDetectionService, // ✅ HAUTE #12: Service de détection d'intrusion

  // Audit Services
  SecurityAuditService,
  AuditInterceptor,

    // Guards
    EnhancedStaffGuard,
    TokenRevocationGuard,
    CsrfGuard, // ✅ HAUTE #5: Guard CSRF
    IntrusionDetectionGuard, // ✅ HAUTE #12: Guard de détection d'intrusion

    // Policies
    {
      provide: BasePolicy,
      useClass: PatientPolicy,
    },
    PatientPolicy,

    // Audit Queue Processor
    {
      provide: 'AUDIT_PROCESSOR',
      useFactory: (auditService: SecurityAuditService) => {
        // This would be the Bull processor for audit queue
        return async (job: any) => {
          try {
            // security audit service exposes logSecurityEvent; for queued raw payloads
            // we attempt to call logSecurityEvent if payload matches AuditEvent shape
            if (typeof auditService.logSecurityEvent === 'function') {
              await auditService.logSecurityEvent(job.data);
            }
          } catch (error) {
            // Logger sera injecté si nécessaire, l'erreur est déjà throw
            throw error;
          }
        };
      },
      inject: [SecurityAuditService],
    },
  ],
  exports: [
    EncryptionService,
    HashService,
    FileUploadService,
    PermissionCacheService,
    JwtRotationService, // ✅ HAUTE #11
    IntrusionDetectionService, // ✅ HAUTE #12
    SecurityAuditService,
    AuditInterceptor,
    EnhancedStaffGuard,
    TokenRevocationGuard,
    CsrfGuard, // ✅ HAUTE #5
    IntrusionDetectionGuard, // ✅ HAUTE #12
    BasePolicy,
    PatientPolicy,
  ],
})
export class SecurityEnhancedModule {
  /**
   * Configure encryption service on module initialization
   */
  static configure(encryptionService: EncryptionService) {
    // Set up encryption transformer
    const {
      EncryptionTransformer,
    } = require('./encryption/encryption.service');
    EncryptionTransformer.setEncryptionService(encryptionService);
  }
}
