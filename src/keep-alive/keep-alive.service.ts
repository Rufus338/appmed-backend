import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/**
 * Service qui empêche la base Neon de se mettre en veille (scale-to-zero).
 * Exécute un SELECT 1 toutes les 4 minutes.
 */
@Injectable()
export class KeepAliveService implements OnModuleInit {
  private readonly logger = new Logger(KeepAliveService.name);
  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  onModuleInit(): void {
    // Ping toutes les 4 minutes (240 000 ms) — Neon s'endort après ~5 min
    this.intervalId = setInterval(() => this.pingDatabase(), 240_000);

    // Premier ping immédiat
    this.pingDatabase();

    this.logger.log('⏰ Keep-alive activé — ping Neon toutes les 4 minutes');
  }

  private async pingDatabase(): Promise<void> {
    try {
      if (!this.dataSource.isInitialized) {
        this.logger.warn('DataSource non initialisé, tentative de connexion...');
        await this.dataSource.initialize();
      }
      await this.dataSource.query('SELECT 1 AS keep_alive');
      this.logger.debug('✅ Neon keep-alive OK');
    } catch (error) {
      this.logger.warn(
        `⚠️ Keep-alive échec: ${error instanceof Error ? error.message : error}`,
      );
    }
  }

  onModuleDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
  }
}
