import { Controller, Get, UseGuards } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
  HttpHealthIndicator,
  TypeOrmHealthIndicator,
  DiskHealthIndicator as NestDiskHealthIndicator,
  MemoryHealthIndicator as NestMemoryHealthIndicator,
} from '@nestjs/terminus';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UserRole } from '../user/user.entity';
import { DatabaseHealthIndicator } from './indicators/database.health';
import { RedisHealthIndicator } from './indicators/redis.health';
import { DiskHealthIndicator } from './indicators/disk.health';
import { MemoryHealthIndicator } from './indicators/memory.health';
import { EmailHealthIndicator } from './indicators/email.health';
import { SecurityHealthIndicator } from './indicators/security.health';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private health: HealthCheckService,
    private http: HttpHealthIndicator,
    private typeOrm: TypeOrmHealthIndicator,
    private nestDisk: NestDiskHealthIndicator,
    private nestMemory: NestMemoryHealthIndicator,
    private database: DatabaseHealthIndicator,
    private redis: RedisHealthIndicator,
    private disk: DiskHealthIndicator,
    private memory: MemoryHealthIndicator,
    private email: EmailHealthIndicator,
    private security: SecurityHealthIndicator,
  ) {}

  /**
   * Health check basique (public)
   */
  @Get()
  @ApiOperation({ summary: 'Health check ultra-basique' })
  check() {
    // Rendons cela totalement indépendant de Terminus pour forcer le 200 OK
    return {
      status: 'ok',
      debug_version: '0.0.7-DRAGONS',
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Health check complet (authentifié)
   */
  @Get('complete')
  @HealthCheck()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Health check complet (admin uniquement)' })
  async checkComplete() {
    return this.health.check([
      // Base de données
      () => this.typeOrm.pingCheck('database'),
      () => this.database.checkDatabasePerformance('database-performance'),
      () => this.database.checkDatabaseConnections('database-connections'),

      // Redis
      () => this.redis.checkRedisConnection('redis'),
      () => this.redis.checkRedisMemory('redis-memory'),

      // Système
      () =>
        this.nestDisk.checkStorage('storage', {
          path: '/',
          thresholdPercent: 0.9,
        }),
      () => this.nestMemory.checkHeap('memory-heap', 300 * 1024 * 1024), // 300MB
      () => this.nestMemory.checkRSS('memory-rss', 1024 * 1024 * 1024), // 1GB
      () => this.disk.checkDiskUsage('disk-usage'),
      () => this.memory.checkMemoryUsage('memory-usage'),

      // Services
      () => this.email.checkEmailService('email-service'),

      // Sécurité
      () => this.security.checkSecurityHeaders('security-headers'),
      () => this.security.checkSSLCertificate('ssl-certificate'),
    ]);
  }

  /**
   * Health check détaillé (alias pour complete)
   */
  @Get('detailed')
  @HealthCheck()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Health check détaillé (admin uniquement)' })
  async checkDetailed() {
    return this.checkComplete();
  }

  /**
   * Health check pour la base de données uniquement
   */
  @Get('database')
  @HealthCheck()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Health check de la base de données (admin)' })
  checkDatabase() {
    return this.health.check([
      () => this.typeOrm.pingCheck('database'),
      () => this.database.checkDatabasePerformance('database-performance'),
      () => this.database.checkDatabaseConnections('database-connections'),
    ]);
  }

  /**
   * Health check pour Redis uniquement
   */
  @Get('redis')
  @HealthCheck()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Health check de Redis (admin)' })
  checkRedis() {
    return this.health.check([
      () => this.redis.checkRedisConnection('redis'),
      () => this.redis.checkRedisMemory('redis-memory'),
      () => this.redis.checkRedisPerformance('redis-performance'),
    ]);
  }

  /**
   * Health check système
   */
  @Get('system')
  @HealthCheck()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Health check du système (admin)' })
  checkSystem() {
    return this.health.check([
      () => this.disk.checkDiskUsage('disk-usage'),
      () => this.memory.checkMemoryUsage('memory-usage'),
      () => this.memory.checkCPUUsage('cpu-usage'),
    ]);
  }

  /**
   * Health check sécurité
   */
  @Get('security')
  @HealthCheck()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Health check de sécurité (admin uniquement)' })
  checkSecurity() {
    return this.health.check([
      () => this.security.checkSecurityHeaders('security-headers'),
      () => this.security.checkSSLCertificate('ssl-certificate'),
      () => this.security.checkRateLimiting('rate-limiting'),
      () => this.security.checkAuthTokens('auth-tokens'),
    ]);
  }

  /**
   * Health check personnalisé pour les déploiements
   */
  @Get('readiness')
  @HealthCheck()
  @ApiOperation({ summary: 'Readiness probe pour Kubernetes' })
  readiness() {
    return this.health.check([
      () => this.typeOrm.pingCheck('database'),
      () => this.redis.checkRedisConnection('redis'),
    ]);
  }

  /**
   * Health check de vivacité
   */
  @Get('liveness')
  @HealthCheck()
  @ApiOperation({ summary: 'Liveness probe pour Kubernetes' })
  liveness() {
    return { status: 'ok' };
  }
}
