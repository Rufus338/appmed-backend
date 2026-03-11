import { Injectable, Inject, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

/**
 * ✅ Service centralisé pour l'invalidation du cache du dashboard
 * Utilisé par tous les modules qui affectent les statistiques du dashboard
 */
@Injectable()
export class DashboardCacheService {
  private readonly logger = new Logger(DashboardCacheService.name);

  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
  ) {}

  /**
   * ✅ Invalide tous les caches liés au dashboard et aux statistiques
   * Note: cache-manager ne supporte pas les wildcards (*), donc on invalide les clés les plus courantes
   * Pour une invalidation complète avec Redis, utiliser redis.keys() directement
   */
  async invalidateDashboardCache(userId: number): Promise<void> {
    try {
      // Calculer les dates courantes pour les périodes
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const sevenDaysAgo = new Date(today);
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const thirtyDaysAgo = new Date(today);
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      
      const todayStr = today.toISOString().split('T')[0];
      const sevenDaysAgoStr = sevenDaysAgo.toISOString().split('T')[0];
      const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0];
      
      // Invalider les caches de patients (liste) - patterns courants
      const patientCacheKeys = [
        `patients:${userId}:first`,
        `patients:${userId}:all`,
      ];
      
      // Invalider les caches du dashboard avec toutes les périodes possibles
      const dashboardCacheKeys = [
        // Global stats - toutes les périodes
        `dashboard:stats:${userId}:global:all`,
        `dashboard:stats:${userId}:global:${todayStr}:${todayStr}`, // Aujourd'hui
        `dashboard:stats:${userId}:global:${sevenDaysAgoStr}:${todayStr}`, // 7 jours
        `dashboard:stats:${userId}:global:${thirtyDaysAgoStr}:${todayStr}`, // 30 jours
        // Stats par rôle
        `dashboard:stats:${userId}:role:all`,
        `dashboard:stats:${userId}:role:${todayStr}:${todayStr}`,
        `dashboard:stats:${userId}:role:${sevenDaysAgoStr}:${todayStr}`,
        `dashboard:stats:${userId}:role:${thirtyDaysAgoStr}:${todayStr}`,
        // Hospitalisations
        `dashboard:stats:${userId}:hospitalization:all`,
        `dashboard:stats:${userId}:hospitalization:${todayStr}:${todayStr}`,
        `dashboard:stats:${userId}:hospitalization:${sevenDaysAgoStr}:${todayStr}`,
        `dashboard:stats:${userId}:hospitalization:${thirtyDaysAgoStr}:${todayStr}`,
        // Stats patients
        `patient:stats:${userId}:${todayStr}`,
        // Stats consultations
        `dashboard:stats:${userId}:consultations:all`,
        `dashboard:stats:${userId}:consultations:${todayStr}:${todayStr}`,
        `dashboard:stats:${userId}:consultations:${sevenDaysAgoStr}:${todayStr}`,
        `dashboard:stats:${userId}:consultations:${thirtyDaysAgoStr}:${todayStr}`,
        // Stats examens
        `dashboard:stats:${userId}:examens:all`,
        `dashboard:stats:${userId}:examens:${todayStr}:${todayStr}`,
        `dashboard:stats:${userId}:examens:${sevenDaysAgoStr}:${todayStr}`,
        `dashboard:stats:${userId}:examens:${thirtyDaysAgoStr}:${todayStr}`,
        // Stats ordonnances
        `dashboard:stats:${userId}:ordonnances:all`,
        `dashboard:stats:${userId}:ordonnances:${todayStr}:${todayStr}`,
        `dashboard:stats:${userId}:ordonnances:${sevenDaysAgoStr}:${todayStr}`,
        `dashboard:stats:${userId}:ordonnances:${thirtyDaysAgoStr}:${todayStr}`,
      ];
      
      // Invalider tous les caches en parallèle
      await Promise.all([
        ...patientCacheKeys.map(key => this.cacheManager.del(key).catch(err => 
          this.logger.warn(`Failed to delete cache key ${key}: ${err}`)
        )),
        ...dashboardCacheKeys.map(key => this.cacheManager.del(key).catch(err => 
          this.logger.warn(`Failed to delete cache key ${key}: ${err}`)
        )),
      ]);
      
      this.logger.debug(`✅ Cache invalidated for dashboard and all related stats: userId=${userId}`);
    } catch (error) {
      this.logger.error(`❌ Error invalidating dashboard cache: ${error instanceof Error ? error.stack : error}`);
    }
  }
}






































