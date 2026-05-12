import { Injectable, Logger, Scope, Inject } from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import { Request } from 'express';
import { DataSource, QueryRunner, EntityManager } from 'typeorm';

/**
 * TenantContextService — Phase 3: PostgreSQL RLS Context Propagation
 * 
 * Propage le contexte tenant (userId) à PostgreSQL pour enforcement des RLS policies.
 * 
 * Architecture:
 * - Service REQUEST-scoped pour avoir accès au request courant
 * - Extrait le userId du token JWT décodé (req.user)
 * - Exécute `SET LOCAL app.current_tenant_id = {userId}` avant chaque transaction
 * - Scope limité à la transaction courante (SET LOCAL)
 * 
 * Utilisation:
 * - Via TenantTransactionManager pour transactions manuelles
 * - Via TenantContextInterceptor pour auto-wrapping global
 * 
 * Sécurité:
 * - Fail-closed: Si userId manquant, le contexte n'est pas set → RLS bloque l'accès
 * - Immutable: Le contexte ne peut pas être changé dans la même transaction
 * - Audit: Toute tentative de changement de contexte est loggée
 */
@Injectable({ scope: Scope.REQUEST })
export class TenantContextService {
  private readonly logger = new Logger(TenantContextService.name);
  private tenantId: number | null = null;
  private isContextSet = false;

  constructor(
    @Inject(REQUEST) private readonly request: Request,
    private readonly dataSource: DataSource,
  ) {
    // Extraire le tenantId du request au moment de la création du service
    this.extractTenantId();
  }

  /**
   * Extrait le tenant ID du request JWT.
   * Supporte les formats:
   * - req.user.userId (user identity-based auth)
   * - req.user.structureId (direct structure auth)
   * - req.user.id (fallback legacy)
   */
  private extractTenantId(): void {
    const user = (this.request as any).user;

    if (!user) {
      // Pas d'authentification — contexte non disponible
      // Les requêtes publiques (signup, login) n'ont pas besoin de contexte tenant
      return;
    }

    // Prioriser userId (structure owner)
    if (user.userId) {
      this.tenantId = parseInt(String(user.userId), 10);
    } else if (user.structureId) {
      this.tenantId = parseInt(String(user.structureId), 10);
    } else if (user.id) {
      this.tenantId = parseInt(String(user.id), 10);
    }

    if (this.tenantId && !isNaN(this.tenantId)) {
      this.logger.debug(`Tenant context extracted: ${this.tenantId}`);
    } else {
      this.logger.warn('Failed to extract tenant ID from authenticated request');
      this.tenantId = null;
    }
  }

  /**
   * Retourne le tenant ID courant.
   */
  getTenantId(): number | null {
    return this.tenantId;
  }

  /**
   * Vérifie si un contexte tenant est disponible.
   */
  hasTenantContext(): boolean {
    return this.tenantId !== null && !isNaN(this.tenantId);
  }

  /**
   * Propage le contexte tenant à PostgreSQL via SET LOCAL.
   * 
   * Doit être appelé au début de chaque transaction.
   * 
   * @param queryRunner - QueryRunner TypeORM
   * @returns true si le contexte a été propagé, false sinon
   */
  async setDatabaseContext(queryRunner: QueryRunner): Promise<boolean> {
    if (!this.hasTenantContext()) {
      // Pas de contexte tenant — requête publique ou non-authentifiée
      // Les RLS policies vont fail-closed (aucune donnée retournée)
      this.logger.debug('No tenant context available — RLS will be fail-closed');
      return false;
    }

    if (this.isContextSet) {
      // Contexte déjà set pour cette requête — éviter les SET LOCAL multiples
      return true;
    }

    try {
      await queryRunner.query(
        `SET LOCAL app.current_tenant_id = $1`,
        [this.tenantId],
      );

      this.isContextSet = true;
      this.logger.debug(`✅ Tenant context set in PostgreSQL: ${this.tenantId}`);
      return true;
    } catch (error) {
      this.logger.error(
        `❌ Failed to set tenant context in PostgreSQL`,
        error instanceof Error ? error.stack : error,
      );
      return false;
    }
  }

  /**
   * Propage le contexte tenant à un EntityManager.
   * 
   * Wrapper pratique pour setDatabaseContext avec EntityManager.
   * 
   * @param manager - EntityManager TypeORM
   */
  async setDatabaseContextForManager(manager: EntityManager): Promise<boolean> {
    if (!this.hasTenantContext()) {
      return false;
    }

    try {
      await manager.query(
        `SET LOCAL app.current_tenant_id = $1`,
        [this.tenantId],
      );

      this.isContextSet = true;
      this.logger.debug(`✅ Tenant context set via EntityManager: ${this.tenantId}`);
      return true;
    } catch (error) {
      this.logger.error(
        `❌ Failed to set tenant context via EntityManager`,
        error instanceof Error ? error.stack : error,
      );
      return false;
    }
  }

  /**
   * Crée une transaction avec contexte tenant propagé automatiquement.
   * 
   * Wrapper pratique pour les services qui font des transactions manuelles.
   * 
   * @param callback - Fonction callback recevant le QueryRunner avec contexte tenant set
   * @returns Résultat de la transaction
   */
  async runInTenantTransaction<T>(
    callback: (queryRunner: QueryRunner) => Promise<T>,
  ): Promise<T> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Propager le contexte tenant
      await this.setDatabaseContext(queryRunner);

      // Exécuter la transaction
      const result = await callback(queryRunner);

      await queryRunner.commitTransaction();
      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Vérifie que le contexte tenant actuel correspond à un userId donné.
   * 
   * Utile pour double-vérification de sécurité dans les services critiques.
   * 
   * @param expectedUserId - userId attendu
   * @returns true si le contexte correspond
   */
  verifyTenantContext(expectedUserId: number): boolean {
    if (!this.hasTenantContext()) {
      this.logger.warn(`Tenant context verification failed: no context available`);
      return false;
    }

    if (this.tenantId !== expectedUserId) {
      this.logger.error(
        `🚨 SECURITY: Tenant context mismatch (expected=${expectedUserId}, actual=${this.tenantId})`,
      );
      return false;
    }

    return true;
  }

  /**
   * Crée une transaction temporaire en override du tenant courant (utilisé pour break-glass / accès cross-tenant).
   * 
   * Exécute `SET LOCAL app.current_tenant_id = {overrideTenantId}` dans la transaction, appelle le callback,
   * puis commit/rollback et release le query runner.
   * 
   * @param overrideTenantId - userId du tenant cible à propager pour la transaction
   * @param callback - callback recevant le QueryRunner
   */
  async runInBreakGlassTransaction<T>(
    overrideTenantId: number,
    callback: (queryRunner: QueryRunner) => Promise<T>,
  ): Promise<T> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Propager le tenant override pour cette transaction
      await queryRunner.query(`SET LOCAL app.current_tenant_id = $1`, [overrideTenantId]);
      this.logger.warn(`⚠️ Tenant context temporarily overridden for break-glass: ${overrideTenantId}`);

      const result = await callback(queryRunner);

      await queryRunner.commitTransaction();
      return result;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
