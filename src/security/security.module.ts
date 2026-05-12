// src/security/security.module.ts
import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PassportModule } from '@nestjs/passport';
import { JwtModule } from '@nestjs/jwt';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserModule } from '../user/user.module';
import { AuditModule } from '../audit/audit.module';
import { EncryptionService } from './encryption/encryption.service';
import { PhiEncryptionSubscriber } from './encryption/phi-encryption.subscriber';
import { HashService } from './hash.service';
import { SecurityAuditService } from './audit.service';
import { SecurityValidationService } from './security-validation.service';
import { GranularPermissionsService } from './granular-permissions.service';
import { CacheService } from './cache.service';
import { TokenRevocationGuard } from './guards/token-revocation.guard';
import { JwtRotationService } from './jwt-rotation.service'; // ✅ MOYENNE #9: Rotation secrets JWT (ancien)
import { JwtRotationEnhancedService } from './jwt-rotation-enhanced.service'; // ✅ AMÉLIORATION: Rotation secrets JWT avec sécurité renforcée
import { IntrusionDetectionEnhancedService } from './intrusion-detection-enhanced.service'; // ✅ FAIBLE #14: Détection intrusion
import { TenantIsolationMonitoringModule } from './monitoring/tenant-isolation-monitoring.module'; // ✅ LONG TERME #3: Monitoring isolation tenant
import { AccessDecisionService } from './access-decision.service';
import { BreakGlassService } from './break-glass.service';
import { SecureAuthGuard } from './guards/secure-auth.guard';
import { User } from '../user/user.entity';
import { AuditLog } from '../audit/audit.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { CareTeam } from '../staff/entities/care-team.entity';
import { ScheduleModule } from '@nestjs/schedule'; // Pour @Cron dans les services

@Module({
  imports: [
    ConfigModule,
    // ✅ ScheduleModule.forRoot() est déjà dans app.module.ts, pas besoin de le dupliquer
    // ScheduleModule.forRoot(), // ❌ Supprimé pour éviter duplication
    PassportModule.register({ defaultStrategy: 'jwt' }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => ({
        secret:
          cs.get<string>('JWT_SECRET') ??
          (() => {
            throw new Error('JWT_SECRET is required');
          })(),
        signOptions: {
          expiresIn: cs.get<string>('JWT_EXPIRATION') || '3600s',
        } as any,
      }),
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([
      User,
      AuditLog,
      Identity,
      StaffMembership,
      CareTeam,
    ]),
    forwardRef(() => UserModule),
    AuditModule,
    TenantIsolationMonitoringModule, // ✅ LONG TERME #3: Monitoring isolation tenant
  ],
  providers: [
    EncryptionService,
    PhiEncryptionSubscriber,
    HashService,
    SecurityAuditService,
    SecurityValidationService,
    GranularPermissionsService,
    CacheService,
    AccessDecisionService, // ✅ Pour SecureAuthGuard
    BreakGlassService, // ✅ Pour SecureAuthGuard
    SecureAuthGuard, // ✅ Ajouté pour résoudre la dépendance
    JwtRotationService, // ✅ MOYENNE #9: Rotation automatique secrets JWT (ancien - à déprécier)
    JwtRotationEnhancedService, // ✅ AMÉLIORATION: Rotation secrets JWT avec sécurité renforcée
    IntrusionDetectionEnhancedService, // ✅ FAIBLE #14: Détection intrusion avancée
    {
      provide: APP_GUARD,
      useClass: TokenRevocationGuard,
    },
  ],
  exports: [
    EncryptionService,
    HashService,
    SecurityAuditService,
    SecurityValidationService,
    GranularPermissionsService,
    CacheService,
    AccessDecisionService, // ✅ Export pour SecureAuthGuard utilisé dans d'autres modules
    BreakGlassService, // ✅ Export pour SecureAuthGuard utilisé dans d'autres modules
    SecureAuthGuard, // ✅ Export pour SecureAuthGuard utilisé dans d'autres modules
    JwtRotationService, // ✅ Export pour utilisation dans auth.module.ts (ancien - à déprécier)
    JwtRotationEnhancedService, // ✅ Export pour utilisation dans auth.module.ts (recommandé)
    IntrusionDetectionEnhancedService, // ✅ Export pour utilisation dans guards/middlewares
  ],
})
export class SecurityModule {}
