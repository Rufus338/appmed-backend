import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DepartmentSeeder } from './department.seeder';

@Injectable()
export class DepartmentInitService implements OnModuleInit {
  private readonly logger = new Logger(DepartmentInitService.name);

  constructor(private readonly departmentSeeder: DepartmentSeeder) {}

  /**
   * Initialisation automatique au démarrage du module
   * ✅ Fix: Ne pas bloquer le démarrage si l'initialisation échoue
   */
  async onModuleInit() {
    const shouldSkipSeeding =
      process.env.NODE_ENV === 'test' || process.env.SKIP_DEPARTMENT_SEEDING === 'true';
    if (shouldSkipSeeding) {
      this.logger.warn('Department seeding skipped (test mode or flag).');
      return;
    }

    // ✅ Fix: Exécuter en arrière-plan pour ne pas bloquer le démarrage
    setImmediate(async () => {
      try {
        // Vérifier et créer les départements par défaut (silencieux pour sécurité)
        await this.departmentSeeder.seed();
        await this.departmentSeeder.getStatus();
      } catch (error) {
        this.logger.error('Erreur lors de l\'initialisation des départements:', (error as Error).message);
        // Ne pas bloquer le démarrage si l'initialisation échoue
      }
    });
  }
} 