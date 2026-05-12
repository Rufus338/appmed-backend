import { Injectable, Logger } from '@nestjs/common';
import { ForensicAuditService } from './forensic-audit.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './audit.entity';

type ChainIntegrityReport = Awaited<
  ReturnType<ForensicAuditService['verifyChainIntegrity']>
>;

/**
 * AuditIntegrityService — Phase 2: Forensic Audit Verification API
 *
 * Fournit des méthodes de vérification d'intégrité pour les audits forensic.
 * Peut être exposé via un endpoint protégé pour les audits de sécurité.
 *
 * Cas d'usage :
 * - Audits de sécurité périodiques
 * - Investigations forensic
 * - Compliance audits
 * - Incident response
 * - Export forensic packages
 */
@Injectable()
export class AuditIntegrityService {
  private readonly logger = new Logger(AuditIntegrityService.name);

  constructor(
    private readonly forensicAuditService: ForensicAuditService,
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  /**
   * Vérifie l'intégrité complète de toutes les chaînes d'audit.
   *
   * @returns Rapport global de vérification
   */
  async verifyAllChains(): Promise<{
    overallStatus: 'INTACT' | 'COMPROMISED';
    chains: Array<{
      chainId: string;
      status: 'INTACT' | 'COMPROMISED';
      totalLogs: number;
      verifiedLogs: number;
      tamperedLogs: number[];
      brokenLinks: Array<{ from: number; to: number }>;
      gaps: Array<{ after: number; before: number }>;
    }>;
    summary: {
      totalChains: number;
      intactChains: number;
      compromisedChains: number;
      totalLogs: number;
      totalTamperedLogs: number;
    };
  }> {
    this.logger.log('🔍 Starting global forensic audit integrity verification');

    // Récupérer tous les chainIds distincts
    const chainIds = await this.auditLogRepository
      .createQueryBuilder('audit')
      .select('DISTINCT audit.chainId', 'chainId')
      .getRawMany();

    const chains: Array<{
      chainId: string;
      status: 'INTACT' | 'COMPROMISED';
      totalLogs: number;
      verifiedLogs: number;
      tamperedLogs: number[];
      brokenLinks: Array<{ from: number; to: number }>;
      gaps: Array<{ after: number; before: number }>;
    }> = [];

    let totalLogs = 0;
    let totalTamperedLogs = 0;
    let intactChains = 0;
    let compromisedChains = 0;

    for (const { chainId } of chainIds) {
      const result =
        await this.forensicAuditService.verifyChainIntegrity(chainId);

      const chainStatus = result.isValid ? 'INTACT' : 'COMPROMISED';
      chains.push({
        chainId,
        status: chainStatus,
        totalLogs: result.totalLogs,
        verifiedLogs: result.verifiedLogs,
        tamperedLogs: result.tamperedLogs,
        brokenLinks: result.brokenLinks,
        gaps: result.gaps,
      });

      totalLogs += result.totalLogs;
      totalTamperedLogs += result.tamperedLogs.length;

      if (chainStatus === 'INTACT') {
        intactChains++;
      } else {
        compromisedChains++;
      }
    }

    const overallStatus = compromisedChains > 0 ? 'COMPROMISED' : 'INTACT';

    if (overallStatus === 'INTACT') {
      this.logger.log(
        `✅ FORENSIC AUDIT PASSED — All ${chains.length} chains are intact (${totalLogs} logs verified)`,
      );
    } else {
      this.logger.error(
        `🚨 FORENSIC AUDIT FAILED — ${compromisedChains}/${chains.length} chains compromised (${totalTamperedLogs} tampered logs detected)`,
      );
    }

    return {
      overallStatus,
      chains,
      summary: {
        totalChains: chains.length,
        intactChains,
        compromisedChains,
        totalLogs,
        totalTamperedLogs,
      },
    };
  }

  /**
   * Génère un package forensic exportable pour un incident de sécurité.
   *
   * @param options - Filtres d'export (date range, users, resources)
   * @returns Package forensic avec logs, vérification d'intégrité, et metadata
   */
  async generateForensicExportPackage(options: {
    startDate?: Date;
    endDate?: Date;
    userIds?: number[];
    resourceTypes?: string[];
    includeOnlyTamperedLogs?: boolean;
  }): Promise<{
    exportId: string;
    exportDate: Date;
    filters: typeof options;
    logs: AuditLog[];
    integrityReport: ChainIntegrityReport;
    signature: string;
  }> {
    this.logger.log('📦 Generating forensic export package');

    // Construire la requête avec filtres
    const queryBuilder = this.auditLogRepository.createQueryBuilder('audit');

    if (options.startDate) {
      queryBuilder.andWhere('audit.createdAt >= :startDate', {
        startDate: options.startDate,
      });
    }

    if (options.endDate) {
      queryBuilder.andWhere('audit.createdAt <= :endDate', {
        endDate: options.endDate,
      });
    }

    if (options.userIds && options.userIds.length > 0) {
      queryBuilder.andWhere('audit.userId IN (:...userIds)', {
        userIds: options.userIds,
      });
    }

    if (options.resourceTypes && options.resourceTypes.length > 0) {
      queryBuilder.andWhere('audit.resourceType IN (:...resourceTypes)', {
        resourceTypes: options.resourceTypes,
      });
    }

    queryBuilder.orderBy('audit.sequenceNumber', 'ASC');

    const logs = await queryBuilder.getMany();

    // Vérifier l'intégrité de la chaîne complète (on suppose main-chain)
    const integrityReport =
      await this.forensicAuditService.verifyChainIntegrity('main-chain');

    // Filtrer si demandé
    const exportedLogs = options.includeOnlyTamperedLogs
      ? logs.filter((log) => integrityReport.tamperedLogs.includes(log.id))
      : logs;

    // Générer une signature du package
    const crypto = await import('crypto');
    const packageData = JSON.stringify({
      logs: exportedLogs.length,
      filters: options,
      integrityReport,
    });
    const signature = crypto
      .createHash('sha256')
      .update(packageData)
      .digest('hex');

    const exportId = `forensic-${Date.now()}-${signature.substring(0, 8)}`;

    this.logger.log(
      `✅ Forensic package generated: ${exportId} (${exportedLogs.length} logs, integrity=${integrityReport.isValid ? 'INTACT' : 'COMPROMISED'})`,
    );

    return {
      exportId,
      exportDate: new Date(),
      filters: options,
      logs: exportedLogs,
      integrityReport,
      signature,
    };
  }

  /**
   * Vérifie l'intégrité d'un log spécifique.
   *
   * @param logId - ID du log à vérifier
   * @returns Résultat de vérification
   */
  async verifyLog(logId: number): Promise<{
    logId: number;
    isIntact: boolean;
    log: AuditLog | null;
    issues: string[];
  }> {
    const log = await this.auditLogRepository.findOne({ where: { id: logId } });

    if (!log) {
      return {
        logId,
        isIntact: false,
        log: null,
        issues: ['Log not found'],
      };
    }

    const issues: string[] = [];

    if (!log.currentHash || !log.signature) {
      issues.push('Missing forensic fields (not protected by hash chain)');
    }

    const isIntact = await this.forensicAuditService.verifyLogIntegrity(log);

    if (!isIntact && log.currentHash && log.signature) {
      issues.push('Hash or signature mismatch — log has been tampered with');
    }

    return {
      logId,
      isIntact,
      log,
      issues,
    };
  }

  /**
   * Récupère les statistiques forensic globales.
   *
   * @returns Statistiques de santé du système d'audit
   */
  async getForensicStats(): Promise<{
    totalAuditLogs: number;
    protectedLogs: number;
    legacyLogs: number;
    chains: number;
    oldestLog: Date | null;
    newestLog: Date | null;
    protectionRate: number;
  }> {
    const totalLogs = await this.auditLogRepository.count();

    const protectedLogs = await this.auditLogRepository
      .createQueryBuilder('audit')
      .where('audit.currentHash IS NOT NULL')
      .getCount();

    const legacyLogs = totalLogs - protectedLogs;

    const chains = await this.auditLogRepository
      .createQueryBuilder('audit')
      .select('COUNT(DISTINCT audit.chainId)', 'count')
      .getRawOne();

    const oldestLog = await this.auditLogRepository.findOne({
      order: { createdAt: 'ASC' },
      select: ['createdAt'],
    });

    const newestLog = await this.auditLogRepository.findOne({
      order: { createdAt: 'DESC' },
      select: ['createdAt'],
    });

    const protectionRate =
      totalLogs > 0 ? (protectedLogs / totalLogs) * 100 : 0;

    return {
      totalAuditLogs: totalLogs,
      protectedLogs,
      legacyLogs,
      chains: parseInt(chains?.count ?? '0', 10),
      oldestLog: oldestLog?.createdAt ?? null,
      newestLog: newestLog?.createdAt ?? null,
      protectionRate: Math.round(protectionRate * 100) / 100,
    };
  }
}
