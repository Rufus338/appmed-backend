// ---------- src/auth/auth.module.ts ----------
import { Module, Logger } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller'; // ✅ Controller fusionné uniquement
import { EnhancedAuthService } from './auth.service.enhanced';
import { AuthSecureService } from './services/auth-secure.service';
import { AuthContextService } from './services/auth-context.service';
import { JwtStrategy } from './strategies/jwt.strategy';
import { RefreshStrategy } from './strategies/refresh-token.strategy';
import { ContextJwtStrategy } from './strategies/context-jwt.strategy';
import { TokenRevocationGuard } from '../security/guards/token-revocation.guard';
import { ContextJwtGuard } from './guards/context-jwt.guard';
import { User } from '../user/user.entity';
import { AuthAccount } from './entities/auth-account.entity';
import { Identity } from './entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { CareTeam } from '../staff/entities/care-team.entity';
import { UserModule } from '../user/user.module';
import { StaffModule } from '../staff/staff.module';
import { SecurityModule } from '../security/security.module';
import { AccessDecisionService } from '../security/access-decision.service';
import { LoggerModule } from '../common/logger/logger.module';
import { TwoFactorAuthModule } from './2fa/2fa.module';
import { EmailModule } from '../email/email.module';
import { NotificationModule } from '../notification/notification.module';
import { AuditModule } from '../audit/audit.module';
import { AppLogger } from '../common/logger/logger.service';
import { JwtRotationService } from '../security/jwt-rotation.service'; // ✅ CRITIQUE #2
import { RedisCacheModule } from '../cache/redis-cache.module';
import { UploadModule } from '../upload/upload.module';

@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt', session: false }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cs: ConfigService) => {
        // ✅ CRITIQUE #2: Vérification stricte JWT_SECRET
        const jwtSecret = cs.get<string>('JWT_SECRET');
        const nodeEnv = cs.get<string>('NODE_ENV', 'development');

        if (!jwtSecret) {
          if (nodeEnv === 'production') {
            throw new Error('JWT_SECRET is required in production');
          }
          // En développement uniquement, utiliser un secret par défaut (mais logger un avertissement)
          new Logger('AuthModule').warn(
            "⚠️ JWT_SECRET non défini - utilisation d'un secret de développement. NE PAS UTILISER EN PRODUCTION!",
          );
        }

        return {
          secret: jwtSecret || 'dev-secret-change-in-production',
          signOptions: {
            expiresIn:
              cs.get<string>('JWT_EXPIRES_IN') ||
              cs.get<string>('JWT_EXPIRATION') ||
              '3600s',
          } as any,
        };
      },
      inject: [ConfigService],
    }),
    TypeOrmModule.forFeature([
      User,
      AuthAccount,
      Identity,
      StaffMembership,
      CareTeam,
    ]),
    UserModule,
    StaffModule,
    SecurityModule,
    TwoFactorAuthModule,
    EmailModule,
    NotificationModule,
    AuditModule,
    UploadModule,
    LoggerModule,
    RedisCacheModule, // ✅ Pour blacklist tokens
  ],
  controllers: [AuthController], // ✅ Controller fusionné uniquement
  providers: [
    AuthService, // ✅ Service original
    EnhancedAuthService, // ✅ Service enhanced (complémentaire)
    AuthSecureService, // ✅ Service sécurisé SIH
    AuthContextService, // ✅ NEW: Structure selection service
    AccessDecisionService, // ✅ Service de décision d'accès
    JwtStrategy,
    RefreshStrategy,
    ContextJwtStrategy, // ✅ NEW: JWT strategy with structure context
    TokenRevocationGuard,
    ContextJwtGuard, // ✅ NEW: Guard for structure-scoped endpoints
    AppLogger,
    JwtRotationService, // ✅ CRITIQUE #2: Rotation automatique JWT
  ],
  exports: [
    AuthService,
    EnhancedAuthService,
    AuthSecureService,
    AuthContextService,
    JwtRotationService,
    ContextJwtStrategy,
    ContextJwtGuard,
  ], // ✅ Export des services + JwtRotationService
})
export class AuthModule {}
