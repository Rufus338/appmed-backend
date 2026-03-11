// ✅ LONG TERME #3: Cron job pour analyser les violations d'isolation tenant régulièrement
import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { TenantIsolationMonitoringService } from './tenant-isolation-monitoring.service';

@Injectable()
export class TenantIsolationMonitoringCronService {
  private readonly logger = new Logger(TenantIsolationMonitoringCronService.name);

  constructor(
    private readonly monitoringService: TenantIsolationMonitoringService,
  ) {}

  /**
   * Analyse les violations toutes les 15 minutes
   * Syntaxe cron: toutes les 15 minutes
   */
  @Cron('0,15,30,45 * * * *')
  async analyzeViolationsEvery15Minutes() {
    this.logger.log('🔍 Analyse des violations d\'isolation tenant (toutes les 15 minutes)');
    
    try {
      const alerts = await this.monitoringService.analyzeViolations(15);
      
      if (alerts.length > 0) {
        this.logger.warn(`🚨 ${alerts.length} alerte(s) générée(s) pour violations d'isolation tenant`);
        alerts.forEach((alert) => {
          this.logger.warn(
            `  - [${alert.severity}] UserId: ${alert.userId}, Count: ${alert.count}, Resource: ${alert.attemptedResourceType}`,
          );
        });
      } else {
        this.logger.debug('✅ Aucune violation détectée dans les 15 dernières minutes');
      }
    } catch (error) {
      this.logger.error(`❌ Erreur lors de l'analyse des violations: ${error}`);
    }
  }

  /**
   * Analyse les violations toutes les heures (analyse plus approfondie)
   * Syntaxe cron: 0 * * * * (toutes les heures à minute 0)
   */
  @Cron('0 * * * *')
  async analyzeViolationsEveryHour() {
    this.logger.log('🔍 Analyse approfondie des violations d\'isolation tenant (toutes les heures)');
    
    try {
      const alerts = await this.monitoringService.analyzeViolations(60);
      
      if (alerts.length > 0) {
        this.logger.warn(`🚨 ${alerts.length} alerte(s) générée(s) pour violations d'isolation tenant (analyse horaire)`);
      }
    } catch (error) {
      this.logger.error(`❌ Erreur lors de l'analyse horaire des violations: ${error}`);
    }
  }

  /**
   * Rapport quotidien des violations
   * Syntaxe cron: 0 0 * * * (tous les jours à minuit)
   */
  @Cron('0 0 * * *')
  async dailyViolationReport() {
    this.logger.log('📊 Génération du rapport quotidien des violations d\'isolation tenant');
    
    try {
      const alerts = await this.monitoringService.analyzeViolations(24 * 60);
      
      this.logger.log(`📈 Rapport quotidien: ${alerts.length} alerte(s) générée(s) dans les dernières 24 heures`);
      
      // TODO: Envoyer un rapport par email aux administrateurs
    } catch (error) {
      this.logger.error(`❌ Erreur lors de la génération du rapport quotidien: ${error}`);
    }
  }
}

