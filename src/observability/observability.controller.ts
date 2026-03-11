import { Controller, Get, Query, UseGuards, Res } from '@nestjs/common';
import { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { RequiredRoles } from '../security/guards/role-based.guard';
import { UseStaffGuards } from '../staff/decorators/use-staff-guards.decorator';
import { OBSERVABILITY_ROLES } from '../staff/permissions/role-groups';
import { LegacyCompatibilityService } from '../staff/services/legacy-compatibility.service';
import { PerformanceMonitorService } from './performance-monitor.service';
import { PrometheusMetricsService } from './prometheus-metrics.service';

@ApiTags('Observability')
@Controller('observability')
@UseStaffGuards()
@ApiBearerAuth('JWT')
@RequiredRoles(...OBSERVABILITY_ROLES)
export class ObservabilityController {
  constructor(
    private readonly performanceMonitor: PerformanceMonitorService,
    private readonly prometheusMetrics: PrometheusMetricsService,
    private readonly legacyService: LegacyCompatibilityService,
  ) {}

  @Get('health')
  @ApiOperation({ summary: 'État de santé du système' })
  async getSystemHealth() {
    return this.performanceMonitor.getSystemHealth();
  }

  @Get('metrics/summary')
  @ApiOperation({ summary: 'Résumé des métriques de performance' })
  @ApiQuery({ name: 'hours', required: false, type: Number, description: 'Nombre d\'heures à analyser (défaut: 24)' })
  async getMetricsSummary(@Query('hours') hours?: number) {
    const hoursToAnalyze = hours ? Number(hours) : 24;
    return this.performanceMonitor.getMetricsSummary(hoursToAnalyze);
  }

  @Get('metrics/history')
  @ApiOperation({ summary: 'Historique des métriques' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Nombre de métriques à retourner (défaut: 100)' })
  async getMetricsHistory(@Query('limit') limit?: number) {
    const limitCount = limit ? Number(limit) : 100;
    // Récupérer les métriques récentes depuis le service
    const metrics = await this.performanceMonitor.getMetricsHistory(limitCount);
    return {
      status: 200,
      data: {
        items: metrics,
        total: metrics.length,
      },
    };
  }

  @Get('prometheus')
  @ApiOperation({ summary: 'Métriques Prometheus (format texte)' })
  async getPrometheusMetrics(@Res() res: Response) {
    const metrics = await this.prometheusMetrics.getMetrics();
    res.set('Content-Type', 'text/plain; version=0.0.4');
    res.send(metrics);
  }

  @Get('system')
  @ApiOperation({ summary: 'Métriques système (mémoire, CPU, etc.)' })
  async getSystemMetrics() {
    // Utiliser le service de métriques pour obtenir les métriques système
    const memUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    
    return {
      status: 200,
      data: {
        memory: {
          rss: memUsage.rss,
          heapTotal: memUsage.heapTotal,
          heapUsed: memUsage.heapUsed,
          external: memUsage.external,
          rssMB: Math.round(memUsage.rss / 1024 / 1024),
          heapTotalMB: Math.round(memUsage.heapTotal / 1024 / 1024),
          heapUsedMB: Math.round(memUsage.heapUsed / 1024 / 1024),
        },
        cpu: {
          user: cpuUsage.user,
          system: cpuUsage.system,
        },
        uptime: process.uptime(),
        nodeVersion: process.version,
        platform: process.platform,
      },
    };
  }

  @Get('errors')
  @ApiOperation({ summary: 'Erreurs récentes' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Nombre d\'erreurs à retourner (défaut: 20)' })
  async getRecentErrors(@Query('limit') limit?: number) {
    const limitCount = limit ? Number(limit) : 20;
    const errors = await this.performanceMonitor.getRecentErrors(limitCount);
    return {
      status: 200,
      data: {
        items: errors,
        total: errors.length,
      },
    };
  }

  @Get('slow-queries')
  @ApiOperation({ summary: 'Requêtes lentes récentes' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Nombre de requêtes à retourner (défaut: 20)' })
  async getSlowQueries(@Query('limit') limit?: number) {
    const limitCount = limit ? Number(limit) : 20;
    const slowQueries = await this.performanceMonitor.getSlowQueries(limitCount);
    return {
      status: 200,
      data: {
        items: slowQueries,
        total: slowQueries.length,
      },
    };
  }

  @Get('security-events')
  @ApiOperation({ summary: 'Événements de sécurité récents' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Nombre d\'événements à retourner (défaut: 20)' })
  async getSecurityEvents(@Query('limit') limit?: number) {
    const limitCount = limit ? Number(limit) : 20;
    const events = await this.performanceMonitor.getRecentSecurityEvents(limitCount);
    return {
      status: 200,
      data: {
        items: events,
        total: events.length,
      },
    };
  }
}

