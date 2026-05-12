import { Injectable, Logger, forwardRef, Inject } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog, AuditAction, AuditResourceType } from './audit.entity';
import { ForensicAuditService } from './forensic-audit.service';

/**
 * Entité AuditLog (à créer si n'existe pas)
 *
 * @Entity('audit_log')
 * export class AuditLog {
 *   @PrimaryGeneratedColumn()
 *   id: number;
 *
 *   @Column()
 *   action: string; // 'STRUCTURE_UPDATED', 'USER_CREATED', etc.
 *
 *   @Column({ nullable: true })
 *   staffId?: number; // ID du staff qui a effectué l'action
 *
 *   @Column({ nullable: true })
 *   userId?: number; // ID du user concerné
 *
 *   @Column({ type: 'jsonb', nullable: true })
 *   changes?: any; // Détails des modifications
 *
 *   @Column({ type: 'jsonb', nullable: true })
 *   metadata?: any; // Données contextuelles
 *
 *   @Column()
 *   ipAddress: string;
 *
 *   @Column({ nullable: true })
 *   userAgent?: string;
 *
 *   @CreateDateColumn()
 *   createdAt: Date;
 * }
 */

/**
 * Interface pour les logs d'audit
 */
export interface AuditLogData {
  action: string;
  membershipId?: string;
  userId?: number;
  changes?: Record<string, any>;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export type CreateAuditLogInput = {
  identityId?: string;
  membershipId?: string;
  userId?: number;
  action: AuditAction;
  resourceType: AuditResourceType;
  resourceId?: string | number;
  endpoint?: string;
  httpMethod?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, any>;
  oldValues?: Record<string, any>;
  newValues?: Record<string, any>;
  success?: boolean;
  errorMessage?: string;
  responseTime?: number;
  traceId?: string;
  correlationId?: string;
  containsSensitiveData?: boolean;
  dataClassification?: string;
  requestBody?: any;
  responseStatus?: number;
} & Record<string, any>;

export type AuditLogFilters = {
  userId?: number;
  membershipId?: string;
  module?: string;
  action?: AuditAction;
  resourceType?: AuditResourceType;
  resourceId?: string | number;
  success?: boolean;
  startDate?: Date;
  endDate?: Date;
  search?: string;
};

/**
 * Service d'audit pour enregistrer les actions critiques
 *
 * Utilisations:
 * - Modifications de structure
 * - Création/suppression d'utilisateurs
 * - Changements de permissions
 * - Accès aux données sensibles
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @Inject(forwardRef(() => ForensicAuditService))
    private readonly forensicAuditService: ForensicAuditService,
  ) {}

  /**
   * Enregistrer un log d'audit
   *
   * @param data - Données du log
   */
  async log(data: AuditLogData): Promise<void> {
    try {
      const logEntry = {
        ...data,
        timestamp: new Date().toISOString(),
      };

      // 1. Logger dans la console (développement)
      this.logger.log(
        `[AUDIT] ${data.action}`,
        JSON.stringify(logEntry, null, 2),
      );

      // 2. Sauvegarder en base de données (si AuditLog entity existe)
      // Décommentez si vous avez créé l'entité:
      /*
      const auditLog = this.auditLogRepository.create({
        action: data.action,
        membershipId: data.membershipId,
        userId: data.userId,
        changes: data.changes,
        metadata: data.metadata,
        ipAddress: data.ipAddress || 'unknown',
        userAgent: data.userAgent,
      });

      await this.auditLogRepository.save(auditLog);
      this.logger.log(`✅ Audit log sauvegardé: ${data.action}`);
      */

      // 3. Envoyer à un service externe (optionnel)
      // Ex: DataDog, Sentry, CloudWatch, etc.
      // await this.sendToExternalService(logEntry);
    } catch (error) {
      this.logger.error(
        `❌ Erreur lors de l'enregistrement du log d'audit:`,
        error,
      );
    }
  }

  /**
   * Enregistre un log d'audit de manière asynchrone dans la base de données.
   * Utilisé par l'intercepteur afin de tracer toutes les requêtes critiques.
   */
  async logAsync(data: CreateAuditLogInput): Promise<AuditLog> {
    try {
      const metadata: Record<string, any> = {
        ...(data.metadata || {}),
      };

      if (data.requestBody !== undefined) {
        metadata.requestBody = data.requestBody;
      }

      if (data.responseStatus !== undefined) {
        metadata.responseStatus = data.responseStatus;
      }

      const endpoint = data.endpoint ?? 'system';
      const httpMethod = data.httpMethod ?? 'SYSTEM';

      let auditLogData: Partial<AuditLog> = {
        userId: data.userId,
        identityId: data.identityId,
        membershipId: data.membershipId,
        action: data.action,
        resourceType: data.resourceType,
        resourceId:
          data.resourceId !== undefined && data.resourceId !== null
            ? String(data.resourceId)
            : undefined,
        endpoint,
        httpMethod,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        oldValues: data.oldValues,
        newValues: data.newValues,
        metadata,
        success: data.success ?? true,
        errorMessage: data.errorMessage,
        responseTime: data.responseTime,
        traceId: data.traceId,
        correlationId: data.correlationId,
        containsSensitiveData: data.containsSensitiveData ?? false,
        dataClassification: data.dataClassification,
      };

      // Phase 2: Ajouter les champs forensic (hash chain + signature)
      auditLogData =
        await this.forensicAuditService.addForensicFields(auditLogData);

      const auditLog = this.auditLogRepository.create(auditLogData) as AuditLog;

      const saved = await this.auditLogRepository.save(auditLog);
      this.logger.debug(
        `✅ Audit log sauvegardé (action=${saved.action}, id=${saved.id}, hash=${saved.currentHash?.substring(0, 8)}...)`,
      );
      return saved;
    } catch (error) {
      this.logger.error(
        '❌ Erreur lors de la sauvegarde du log d’audit',
        error instanceof Error ? error.stack : error,
      );
      throw error;
    }
  }

  /**
   * Log spécifique pour les modifications de structure
   */
  async logStructureUpdate(
    membershipId: string,
    userId: number,
    oldData: Record<string, any>,
    newData: Record<string, any>,
    ipAddress?: string,
    userAgent?: string,
  ): Promise<void> {
    // Calculer les différences
    const changes: Record<string, { old: any; new: any }> = {};

    for (const key in newData) {
      if (newData[key] !== oldData[key]) {
        changes[key] = {
          old: oldData[key],
          new: newData[key],
        };
      }
    }

    await this.log({
      action: 'STRUCTURE_UPDATED',
      membershipId,
      userId,
      changes,
      metadata: {
        changedFields: Object.keys(changes),
        changeCount: Object.keys(changes).length,
      },
      ipAddress,
      userAgent,
    });
  }

  /**
   * Log pour les tentatives d'accès refusées
   */
  async logAccessDenied(
    action: string,
    membershipId?: string,
    userId?: number,
    reason?: string,
    ipAddress?: string,
  ): Promise<void> {
    await this.log({
      action: 'ACCESS_DENIED',
      membershipId,
      userId,
      metadata: {
        attemptedAction: action,
        reason: reason || 'Permission denied',
      },
      ipAddress,
    });
  }

  /**
   * Log pour les créations d'entités importantes
   */
  async logEntityCreated(
    entityType: string,
    entityId: number,
    createdByMembershipId?: string,
    data?: Record<string, any>,
  ): Promise<void> {
    await this.log({
      action: `${entityType.toUpperCase()}_CREATED`,
      membershipId: createdByMembershipId,
      metadata: {
        entityType,
        entityId,
        data,
      },
    });
  }

  /**
   * Log pour les suppressions d'entités importantes
   */
  async logEntityDeleted(
    entityType: string,
    entityId: number,
    deletedByMembershipId?: string,
  ): Promise<void> {
    await this.log({
      action: `${entityType.toUpperCase()}_DELETED`,
      membershipId: deletedByMembershipId,
      metadata: {
        entityType,
        entityId,
      },
    });
  }

  /**
   * Log spécifique pour les violations d'isolation tenant
   */
  async logTenantIsolationViolation(
    userId: number,
    membershipId: string | undefined,
    violationData: {
      message: string;
      expectedTenantId: number;
      ipAddress?: string;
      userAgent?: string;
      endpoint?: string;
      method?: string;
    },
  ): Promise<AuditLog> {
    return await this.logAsync({
      userId,
      membershipId,
      action: AuditAction.SECURITY_VIOLATION,
      resourceType: AuditResourceType.SECURITY,
      endpoint: violationData.endpoint || 'unknown',
      httpMethod: violationData.method || 'unknown',
      ipAddress: violationData.ipAddress,
      userAgent: violationData.userAgent,
      metadata: {
        message: violationData.message,
        expectedTenantId: violationData.expectedTenantId,
      },
      success: false,
    });
  }

  /**
   * Récupérer les logs d'audit pour un utilisateur
   * (Utile pour l'administration)
   */
  async getLogsForUser(userId: number, limit: number = 50): Promise<any[]> {
    try {
      // Si vous avez l'entité AuditLog:
      /*
      return await this.auditLogRepository.find({
        where: { userId },
        order: { createdAt: 'DESC' },
        take: limit,
      });
      */

      this.logger.log(
        `Récupération des logs pour user ${userId} (limite: ${limit})`,
      );
      return [];
    } catch (error) {
      this.logger.error('Erreur lors de la récupération des logs:', error);
      return [];
    }
  }

  /**
   * Récupérer les logs d'audit pour un staff
   */
  async getLogsForStaff(staffId: number, limit: number = 50): Promise<any[]> {
    try {
      // Si vous avez l'entité AuditLog:
      /*
      return await this.auditLogRepository.find({
        where: { staffId },
        order: { createdAt: 'DESC' },
        take: limit,
      });
      */

      this.logger.log(
        `Récupération des logs pour staff ${staffId} (limite: ${limit})`,
      );
      return [];
    } catch (error) {
      this.logger.error('Erreur lors de la récupération des logs:', error);
      return [];
    }
  }

  /**
   * Récupère les logs d'audit avec pagination et filtres dynamiques.
   */
  async getAuditLogs(
    filters: AuditLogFilters = {},
    page: number = 1,
    limit: number = 50,
  ): Promise<{ data: AuditLog[]; total: number }> {
    const currentPage = Math.max(page, 1);
    const currentLimit = Math.max(limit, 1);

    // Vérifier d'abord le nombre total de logs dans la base
    const totalLogsInDb = await this.auditLogRepository.count();
    this.logger.log(`[AuditService] Total logs in database: ${totalLogsInDb}`);

    const queryBuilder = this.auditLogRepository
      .createQueryBuilder('audit')
      .leftJoinAndSelect('audit.user', 'user')
      .leftJoinAndSelect('audit.membership', 'membership')
      .leftJoinAndSelect('membership.identity', 'membershipIdentity')
      .orderBy('audit.createdAt', 'DESC')
      .skip((currentPage - 1) * currentLimit)
      .take(currentLimit);

    if (filters.membershipId) {
      queryBuilder.andWhere('audit.membershipId = :membershipId', {
        membershipId: filters.membershipId,
      });
    }

    if (filters.module) {
      const normalizedModule = filters.module.trim().replace(/^\/+|\/+$/g, '');
      queryBuilder.andWhere(
        '(audit.endpoint ILIKE :moduleExact OR audit.endpoint ILIKE :moduleNested)',
        {
          moduleExact: `/api/${normalizedModule}`,
          moduleNested: `/api/${normalizedModule}/%`,
        },
      );
    }

    if (filters.userId) {
      queryBuilder.andWhere('audit.userId = :userId', {
        userId: filters.userId,
      });
    }

    if (filters.action) {
      queryBuilder.andWhere('audit.action = :action', {
        action: filters.action,
      });
    }

    if (filters.resourceType) {
      queryBuilder.andWhere('audit.resourceType = :resourceType', {
        resourceType: filters.resourceType,
      });
    }

    if (filters.resourceId) {
      queryBuilder.andWhere('audit.resourceId = :resourceId', {
        resourceId: String(filters.resourceId),
      });
    }

    if (filters.success !== undefined) {
      queryBuilder.andWhere('audit.success = :success', {
        success: filters.success,
      });
    }

    if (filters.startDate) {
      queryBuilder.andWhere('audit.createdAt >= :startDate', {
        startDate: filters.startDate,
      });
    }

    if (filters.endDate) {
      queryBuilder.andWhere('audit.createdAt <= :endDate', {
        endDate: filters.endDate,
      });
    }

    if (filters.search) {
      const searchTerm = `%${filters.search}%`;
      queryBuilder.andWhere(
        '(audit.endpoint ILIKE :search OR audit.metadata::text ILIKE :search OR audit.errorMessage ILIKE :search)',
        { search: searchTerm },
      );
    }

    // Exécuter la requête sans filtres d'abord pour voir si des logs existent
    const testQuery = this.auditLogRepository
      .createQueryBuilder('audit')
      .leftJoinAndSelect('audit.user', 'user')
      .leftJoinAndSelect('audit.membership', 'membership')
      .leftJoinAndSelect('membership.identity', 'membershipIdentity')
      .orderBy('audit.createdAt', 'DESC')
      .take(5);
    const testLogs = await testQuery.getMany();
    this.logger.log(
      `[AuditService] Test query (no filters, limit 5): Found ${testLogs.length} logs`,
    );
    if (testLogs.length > 0 && testLogs[0]) {
      const firstLog = testLogs[0];
      this.logger.log(`[AuditService] Sample log:`, {
        id: firstLog.id,
        action: firstLog.action,
        resourceType: firstLog.resourceType,
        endpoint: firstLog.endpoint,
        createdAt: firstLog.createdAt,
      });
    }

    const [data, total] = await queryBuilder.getManyAndCount();

    // Logger uniquement le nombre de résultats (sans données sensibles)
    this.logger.log(
      `[AuditService] getAuditLogs - Found ${total} total logs, returning ${data.length} items`,
    );

    // Si aucun log n'est trouvé, vérifier s'il y a des logs dans la base sans filtres
    if (total === 0) {
      const totalLogsCount = await this.auditLogRepository.count();
      this.logger.warn(
        `[AuditService] No logs found with filters, but total logs in DB: ${totalLogsCount}`,
      );
      if (totalLogsCount > 0) {
        this.logger.warn(
          `[AuditService] Filters might be too restrictive. Total logs without filters: ${totalLogsCount}`,
        );
      }
    }

    return { data, total };
  }

  /**
   * Envoyer à un service externe (exemple)
   */
  private async sendToExternalService(logEntry: any): Promise<void> {
    // Exemple avec un service externe (à adapter selon vos besoins)
    /*
    try {
      await fetch('https://your-logging-service.com/api/logs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${process.env.LOGGING_API_KEY}`,
        },
        body: JSON.stringify(logEntry),
      });
    } catch (error) {
      this.logger.error('Erreur envoi log externe:', error);
    }
    */
  }
}
