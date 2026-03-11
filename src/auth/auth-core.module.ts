import { Module, Global } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { TypeOrmModule } from '@nestjs/typeorm';

// Core entities
import { User } from '../user/user.entity';
import { Staff } from '../staff/staff.entity';

// Core auth services (unified)
import { AuthService } from './auth.service.unified';
import { HashService } from '../security/hash.service';

// Core strategies
import { JwtStrategy } from './strategies/jwt.strategy.unified';
import { RefreshStrategy } from './strategies/refresh-token.strategy';

// Core guards
import { JwtAuthGuard } from './guards/jwt-auth.guard.unified';

/**
 * AuthCoreModule - Module d'authentification unifié
 * 
 * Ce module centralise tous les services d'authentification essentiels
 * pour éviter les dépendances circulaires entre UserModule, StaffModule et SecurityModule
 */
@Global()
@Module({
  imports: [
    // Configuration globale
    ConfigModule,
    
    // Passport configuration
    PassportModule.register({ 
      defaultStrategy: 'jwt',
      session: false 
    }),
    
    // JWT configuration unifiée
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        secret: configService.get<string>('JWT_SECRET'),
        signOptions: { 
          expiresIn: configService.get<string>('JWT_EXPIRES_IN', '8h'),
          issuer: 'appmed-api',
          audience: 'appmed-client'
        } as any,
      }),
      inject: [ConfigService],
    }),
    
    // Entities core pour auth
    TypeOrmModule.forFeature([User, Staff]),
  ],
  providers: [
    // Service d'authentification unifié
    AuthService,
    
    // Service de hachage (déplacé de security)
    HashService,
    
    // Stratégies Passport
    JwtStrategy,
    RefreshStrategy,
    
    // Guards d'authentification
    JwtAuthGuard,
  ],
  exports: [
    // Services essentiels
    AuthService,
    HashService,
    
    // JWT Module pour utilisation dans d'autres modules
    JwtModule,
    
    // Guards
    JwtAuthGuard,
    
    // Repositories pour éviter les re-imports
    TypeOrmModule,
  ],
})
export class AuthCoreModule {} 