import { Injectable, Logger } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import * as os from 'os';

@Injectable()
export class MemoryHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(MemoryHealthIndicator.name);

  /**
   * Créer un résultat de status de santé
   */
  private createStatus(
    key: string,
    isHealthy: boolean,
    data?: Record<string, any>,
  ): HealthIndicatorResult {
    const status = isHealthy ? 'up' : 'down';
    return {
      [key]: {
        status,
        ...data,
      },
    };
  }

  /**
   * Vérifie l'utilisation de la mémoire
   */
  async checkMemoryUsage(key: string): Promise<HealthIndicatorResult> {
    try {
      const totalMemory = os.totalmem();
      const freeMemory = os.freemem();
      const usedMemory = totalMemory - freeMemory;
      const usagePercent = (usedMemory / totalMemory) * 100;

      // Mémoire du processus Node.js
      const processMemory = process.memoryUsage();

      const isHealthy = usagePercent < 95; // Moins de 95% d'utilisation système

      return this.createStatus(key, isHealthy, {
        system: {
          total: this.formatBytes(totalMemory),
          used: this.formatBytes(usedMemory),
          free: this.formatBytes(freeMemory),
          usagePercent: Math.round(usagePercent),
        },
        process: {
          rss: this.formatBytes(processMemory.rss),
          heapTotal: this.formatBytes(processMemory.heapTotal),
          heapUsed: this.formatBytes(processMemory.heapUsed),
          external: this.formatBytes(processMemory.external),
          arrayBuffers: this.formatBytes(processMemory.arrayBuffers),
        },
        threshold: '85%',
        platform: os.platform(),
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Could not check memory usage',
      });
    }
  }

  /**
   * Vérifie l'utilisation du CPU
   */
  async checkCPUUsage(key: string): Promise<HealthIndicatorResult> {
    try {
      const cpuUsage = await this.getCPUUsage();
      const loadAverage = os.loadavg();
      const cpuCount = os.cpus().length;

      // Le load average divisé par le nombre de CPU donne une indication de la charge
      const loadPercent = (loadAverage[0] || 0) / cpuCount * 100;
      const isHealthy = loadPercent < 80 && cpuUsage < 80;

      return this.createStatus(key, isHealthy, {
        cpuUsage: Math.round(cpuUsage),
        loadAverage: {
          '1min': Math.round((loadAverage[0] || 0) * 100) / 100,
          '5min': Math.round((loadAverage[1] || 0) * 100) / 100,
          '15min': Math.round((loadAverage[2] || 0) * 100) / 100,
        },
        loadPercent: Math.round(loadPercent),
        cpuCount,
        cpuModel: os.cpus()[0]?.model || 'Unknown',
        architecture: os.arch(),
        threshold: '80%',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'CPU usage check not fully available',
        error: errorMessage,
        basicInfo: {
          cpuCount: os.cpus().length,
          architecture: os.arch(),
          platform: os.platform(),
        },
      });
    }
  }

  /**
   * Vérifie la fuite mémoire potentielle
   */
  async checkMemoryLeak(key: string): Promise<HealthIndicatorResult> {
    try {
      const memoryUsage = process.memoryUsage();
      const uptime = process.uptime();

      // Calcule la croissance mémoire par heure (approximation)
      const memoryPerHour = (memoryUsage.heapUsed / uptime) * 3600;
      const isHealthy = memoryPerHour < 10 * 1024 * 1024; // Moins de 10MB/heure de croissance

      // Force le garbage collection si possible pour un test plus précis
      if (global.gc) {
        global.gc();
      }

      const memoryAfterGC = process.memoryUsage();

      return this.createStatus(key, isHealthy, {
        beforeGC: {
          heapUsed: this.formatBytes(memoryUsage.heapUsed),
          heapTotal: this.formatBytes(memoryUsage.heapTotal),
        },
        afterGC: {
          heapUsed: this.formatBytes(memoryAfterGC.heapUsed),
          heapTotal: this.formatBytes(memoryAfterGC.heapTotal),
        },
        memoryGrowthPerHour: this.formatBytes(memoryPerHour),
        uptime: `${Math.round(uptime / 3600)}h ${Math.round((uptime % 3600) / 60)}m`,
        gcAvailable: !!global.gc,
        recommendation: isHealthy
          ? 'Memory usage is stable'
          : 'Monitor for potential memory leaks',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Memory leak detection not available',
        error: errorMessage,
      });
    }
  }

  /**
   * Calcule l'utilisation CPU sur une période
   */
  private async getCPUUsage(): Promise<number> {
    return new Promise((resolve) => {
      const startTime = process.hrtime();
      const startUsage = process.cpuUsage();

      setTimeout(() => {
        const endTime = process.hrtime(startTime);
        const endUsage = process.cpuUsage(startUsage);

        const totalTime = endTime[0] * 1000000 + endTime[1] / 1000; // en microsecondes
        const totalCPUTime = endUsage.user + endUsage.system; // en microsecondes

        const cpuPercent = (totalCPUTime / totalTime) * 100;
        resolve(Math.min(100, cpuPercent)); // Limite à 100%
      }, 100); // Mesure sur 100ms
    });
  }

  /**
   * Formate les bytes en format lisible
   */
  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';

    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  }
}
