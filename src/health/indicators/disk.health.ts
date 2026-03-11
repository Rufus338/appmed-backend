import { Injectable, Logger } from '@nestjs/common';
import { HealthIndicator, HealthIndicatorResult } from '@nestjs/terminus';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';

@Injectable()
export class DiskHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(DiskHealthIndicator.name);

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
   * Vérifie l'utilisation du disque
   */
  async checkDiskUsage(key: string): Promise<HealthIndicatorResult> {
    try {
      const stats = await this.getDiskStats();
      const usagePercent = ((stats.total - stats.free) / stats.total) * 100;
      const isHealthy = usagePercent < 80; // Moins de 80% d'utilisation

      return this.createStatus(key, isHealthy, {
        total: this.formatBytes(stats.total),
        used: this.formatBytes(stats.total - stats.free),
        free: this.formatBytes(stats.free),
        usagePercent: Math.round(usagePercent),
        threshold: '80%',
        mountPoint: process.cwd(),
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Could not check disk usage',
      });
    }
  }

  /**
   * Vérifie les performances I/O du disque
   */
  async checkDiskIO(key: string): Promise<HealthIndicatorResult> {
    try {
      const testFile = path.join(os.tmpdir(), `health_check_${Date.now()}.tmp`);
      const testData = Buffer.alloc(1024 * 1024, 'a'); // 1MB de données test

      const start = Date.now();

      // Test d'écriture
      await fs.writeFile(testFile, testData);
      const writeTime = Date.now() - start;

      // Test de lecture
      const readStart = Date.now();
      await fs.readFile(testFile);
      const readTime = Date.now() - readStart;

      // Nettoyage
      await fs.unlink(testFile);

      const totalTime = Date.now() - start;
      const isHealthy = writeTime < 1000 && readTime < 500; // Seuils de performance

      return this.createStatus(key, isHealthy, {
        writeTime: `${writeTime}ms`,
        readTime: `${readTime}ms`,
        totalTime: `${totalTime}ms`,
        throughput: `${Math.round(1024 / (totalTime / 1000))} KB/s`,
        testSize: '1MB',
        isHealthy,
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, false, {
        error: errorMessage,
        message: 'Disk I/O performance test failed',
      });
    }
  }

  /**
   * Vérifie l'espace disque pour les logs
   */
  async checkLogDiskSpace(key: string): Promise<HealthIndicatorResult> {
    try {
      const logPath = process.env.LOG_PATH || './logs';
      let logSize = 0;

      try {
        logSize = await this.getDirectorySize(logPath);
      } catch {
        // Le répertoire de logs n'existe pas encore
      }

      const stats = await this.getDiskStats();
      const logSizePercent = (logSize / stats.total) * 100;
      const isHealthy = logSizePercent < 5; // Les logs ne doivent pas dépasser 5% du disque

      return this.createStatus(key, isHealthy, {
        logSize: this.formatBytes(logSize),
        logSizePercent: Math.round(logSizePercent * 100) / 100,
        logPath,
        diskTotal: this.formatBytes(stats.total),
        threshold: '5%',
      });
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      return this.createStatus(key, true, {
        message: 'Log disk space check not available',
        error: errorMessage,
      });
    }
  }

  /**
   * Obtient les statistiques du disque
   */
  private async getDiskStats(): Promise<{ total: number; free: number }> {
    try {
      const stats = await fs.statfs(process.cwd());
      return {
        total: stats.bavail * stats.bsize,
        free: stats.bavail * stats.bsize,
      };
    } catch {
      // Fallback pour les systèmes qui ne supportent pas statfs
      // Utilise une estimation basée sur l'espace libre du système
      const freeSpace = 1024 * 1024 * 1024 * 10; // 10GB par défaut
      const totalSpace = 1024 * 1024 * 1024 * 100; // 100GB par défaut

      return {
        total: totalSpace,
        free: freeSpace,
      };
    }
  }

  /**
   * Calcule la taille d'un répertoire
   */
  private async getDirectorySize(dirPath: string): Promise<number> {
    let size = 0;

    try {
      const files = await fs.readdir(dirPath, { withFileTypes: true });

      for (const file of files) {
        const fullPath = path.join(dirPath, file.name);

        if (file.isDirectory()) {
          size += await this.getDirectorySize(fullPath);
        } else {
          const stats = await fs.stat(fullPath);
          size += stats.size;
        }
      }
    } catch {
      // Ignore les erreurs de lecture de répertoire
    }

    return size;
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
