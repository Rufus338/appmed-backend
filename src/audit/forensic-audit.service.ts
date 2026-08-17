import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { AuditLog } from './audit.entity';
import { ConfigService } from '@nestjs/config';

/**
 * ForensicAuditService — Phase 2: Immutable Forensic Audit Logs
 *
 * Implémente un hash chain cryptographique pour rendre les audit logs:
 * - Tamper-evident (toute modification casse la chaîne)
 * - Forensic-grade (détection garantie des altérations)
 * - Append-only (enforcement au niveau application)
 * - Signed (authentification cryptographique)
 *
 * Architecture:
 * 1. Chaque log contient le hash du log précédent (hash chain)
 * 2. Le hash est calculé à partir du contenu canonique + previousHash
 * 3. Le hash est signé avec HMAC-SHA256 pour authentification
 * 4. Toute modification d'un log invalide tous les logs suivants
 *
 * Exemple de chaîne:
 * Log N-1: hash="abc123", signature="xyz789"
 * Log N:   previousHash="abc123", hash="def456" (calculé à partir de contenu + "abc123")
 * Log N+1: previousHash="def456", hash="ghi789" (calculé à partir de contenu + "def456")
 *
 * Si un attaquant modifie Log N, le hash ne correspond plus et la chaîne est brisée.
 */
@Injectable()
export class ForensicAuditService {
  private readonly logger = new Logger(ForensicAuditService.name);
  private readonly hmacSecret: string;
  private readonly isForensicEnabled: boolean;

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    private readonly configService: ConfigService,
  ) {
    // Clé HMAC pour signature des hashes
    // En production, devrait provenir d'un secret management system (Vault, AWS Secrets Manager)
    this.hmacSecret = this.configService.get<string>(
      'AUDIT_HMAC_SECRET',
      'mediqora-audit-hmac-secret-change-me-in-production',
    );

    // Feature flag pour activer/désactiver le système forensic
    this.isForensicEnabled =
      this.configService.get<string>('NODE_ENV') !== 'test' ||
      this.configService.get<boolean>('FORENSIC_AUDIT_ENABLED', true);

    if (this.isForensicEnabled) {
      this.logger.log('🔒 Forensic Audit System ENABLED — Hash chain active');
    } else {
      this.logger.warn(
        '⚠️ Forensic Audit System DISABLED — Logs not cryptographically protected',
      );
    }
  }

  /**
   * Calcule le hash canonique d'un audit log.
   *
   * Le hash est calculé à partir d'une représentation stable et canonique
   * du contenu du log pour éviter les variations dues à l'ordre des propriétés.
   *
   * @param log - L'audit log à hasher
   * @param previousHash - Le hash du log précédent (null pour le premier log)
   * @returns Le hash SHA-256 en hexadécimal
   */
  private computeLogHash(
    log: Partial<AuditLog>,
    previousHash: string | null,
  ): string {
    // Créer une représentation canonique du log
    // Ordre des champs fixe pour garantir un hash stable
    const canonicalData = {
      // Identité et contexte
      userId: log.userId ?? null,
      identityId: log.identityId ?? null,
      membershipId: log.membershipId ?? null,

      // Action et ressource
      action: log.action,
      resourceType: log.resourceType,
      resourceId: log.resourceId ?? null,

      // Requête
      endpoint: log.endpoint,
      httpMethod: log.httpMethod,
      ipAddress: log.ipAddress ?? null,
      userAgent: log.userAgent ?? null,

      // Données sensibles (déjà chiffrées si Phase 1 active)
      oldValues: log.oldValues ?? null,
      newValues: log.newValues ?? null,
      metadata: log.metadata ?? null,

      // Résultat
      success: log.success ?? true,
      errorMessage: log.errorMessage ?? null,
      responseTime: log.responseTime ?? null,

      // Traçabilité
      traceId: log.traceId ?? null,
      correlationId: log.correlationId ?? null,
      createdAt: log.createdAt
        ? log.createdAt.toISOString()
        : new Date().toISOString(),

      // Classification
      containsSensitiveData: log.containsSensitiveData ?? false,
      dataClassification: log.dataClassification ?? null,

      // Hash chain
      previousHash: previousHash,
      chainId: log.chainId ?? 'main-chain',
    };

    // Sérialisation stable (JSON avec clés triées)
    const canonicalJson = JSON.stringify(
      canonicalData,
      Object.keys(canonicalData).sort(),
    );

    // Calcul du hash SHA-256
    const hash = crypto
      .createHash('sha256')
      .update(canonicalJson, 'utf8')
      .digest('hex');

    return hash;
  }

  /**
   * Signe un hash avec HMAC-SHA256 pour authentification.
   *
   * @param hash - Le hash à signer
   * @returns La signature HMAC en hexadécimal
   */
  private signHash(hash: string): string {
    const hmac = crypto.createHmac('sha256', this.hmacSecret);
    hmac.update(hash);
    return hmac.digest('hex');
  }

  /**
   * Récupère le dernier log de la chaîne pour obtenir le previousHash.
   *
   * @param chainId - L'identifiant de la chaîne
   * @returns Le dernier log de la chaîne, ou null si la chaîne est vide
   */
  private async getLastLogInChain(chainId: string): Promise<AuditLog | null> {
    const lastLog = await this.auditLogRepository.findOne({
      select: [
        'id',
        'sequenceNumber',
        'currentHash',
        'chainId',
        'isChainStart',
      ] as Array<keyof AuditLog>,
      where: { chainId },
      order: { sequenceNumber: 'DESC' },
    });

    return lastLog ?? null;
  }

  /**
   * Ajoute les champs forensic (hash chain + signature) à un audit log.
   *
   * Cette méthode doit être appelée AVANT la sauvegarde du log en base.
   *
   * @param log - L'audit log à enrichir
   * @param chainId - L'identifiant de la chaîne (par défaut 'main-chain')
   * @returns L'audit log enrichi avec les champs forensic
   */
  async addForensicFields(
    log: Partial<AuditLog>,
    chainId: string = 'main-chain',
  ): Promise<Partial<AuditLog>> {
    if (!this.isForensicEnabled) {
      // Si le système forensic est désactivé, retourner le log sans modification
      return log;
    }

    try {
      // 1. Récupérer le dernier log de la chaîne
      const lastLog = await this.getLastLogInChain(chainId);

      // 2. Déterminer le previousHash
      const previousHash = lastLog?.currentHash ?? null;
      const isChainStart = previousHash === null;

      // 3. Définir le chainId
      log.chainId = chainId;
      log.isChainStart = isChainStart;

      // 3b. ✅ NONCE UNIQUE — garantit un hash distinct même pour des contenus
      // identiques insérés en concurrence (évite la violation de la contrainte
      // unique `audit_logs_current_hash_key`). Le nonce est stocké dans metadata
      // (qui fait partie du hash canonique) → la vérification d'intégrité peut le
      // relire et recalculer le même hash.
      log.metadata = {
        ...(log.metadata || {}),
        forensicNonce: crypto.randomUUID(),
      };

      // 4. Calculer le hash du log actuel
      const currentHash = this.computeLogHash(log, previousHash);

      // 5. Signer le hash
      const signature = this.signHash(currentHash);

      // 6. Enrichir le log avec les champs forensic
      log.previousHash = previousHash;
      log.currentHash = currentHash;
      log.signature = signature;

      // Note: sequenceNumber sera auto-généré par la DB (BIGSERIAL)

      if (isChainStart) {
        this.logger.log(`🔗 Starting new forensic chain: ${chainId}`);
      }

      return log;
    } catch (error) {
      this.logger.error(
        '❌ Failed to add forensic fields to audit log',
        error instanceof Error ? error.stack : error,
      );
      // En cas d'erreur, retourner le log sans champs forensic
      // Ceci évite de bloquer le logging d'audit en cas de problème technique
      return log;
    }
  }

  /**
   * Vérifie l'intégrité d'un audit log individuel.
   *
   * Valide:
   * 1. Le hash correspond au contenu + previousHash
   * 2. La signature est valide
   *
   * @param log - L'audit log à vérifier
   * @returns true si le log est intègre, false sinon
   */
  async verifyLogIntegrity(log: AuditLog): Promise<boolean> {
    if (!log.currentHash || !log.signature) {
      this.logger.warn(
        `⚠️ Log ${log.id} has no forensic fields — cannot verify`,
      );
      return false;
    }

    try {
      // 1. Recalculer le hash à partir du contenu
      const recomputedHash = this.computeLogHash(log, log.previousHash ?? null);

      // 2. Vérifier que le hash correspond
      if (recomputedHash !== log.currentHash) {
        this.logger.error(
          `🚨 TAMPERING DETECTED — Log ${log.id}: Hash mismatch (expected=${log.currentHash}, got=${recomputedHash})`,
        );
        return false;
      }

      // 3. Vérifier la signature
      const expectedSignature = this.signHash(log.currentHash);
      if (expectedSignature !== log.signature) {
        this.logger.error(
          `🚨 TAMPERING DETECTED — Log ${log.id}: Signature mismatch`,
        );
        return false;
      }

      return true;
    } catch (error) {
      this.logger.error(
        `❌ Failed to verify log ${log.id}`,
        error instanceof Error ? error.stack : error,
      );
      return false;
    }
  }

  /**
   * Vérifie l'intégrité de toute une chaîne d'audit logs.
   *
   * Parcourt la chaîne dans l'ordre séquentiel et vérifie:
   * 1. Chaque log individuellement (hash + signature)
   * 2. La continuité de la chaîne (previousHash du log N+1 = currentHash du log N)
   * 3. L'absence de gaps dans les sequenceNumber
   *
   * @param chainId - L'identifiant de la chaîne à vérifier
   * @returns Un rapport de vérification détaillé
   */
  async verifyChainIntegrity(chainId: string = 'main-chain'): Promise<{
    isValid: boolean;
    totalLogs: number;
    verifiedLogs: number;
    tamperedLogs: number[];
    brokenLinks: Array<{ from: number; to: number }>;
    gaps: Array<{ after: number; before: number }>;
  }> {
    this.logger.log(`🔍 Verifying forensic chain: ${chainId}`);

    const logs = await this.auditLogRepository.find({
      where: { chainId },
      order: { sequenceNumber: 'ASC' },
    });

    const result = {
      isValid: true,
      totalLogs: logs.length,
      verifiedLogs: 0,
      tamperedLogs: [] as number[],
      brokenLinks: [] as Array<{ from: number; to: number }>,
      gaps: [] as Array<{ after: number; before: number }>,
    };

    if (logs.length === 0) {
      this.logger.log(`ℹ️ Chain ${chainId} is empty`);
      return result;
    }

    let previousLog: AuditLog | null = null;

    for (const log of logs) {
      // 1. Vérifier l'intégrité du log individuel
      const isIntact = await this.verifyLogIntegrity(log);
      if (!isIntact) {
        result.tamperedLogs.push(log.id);
        result.isValid = false;
      } else {
        result.verifiedLogs++;
      }

      // 2. Vérifier la continuité de la chaîne
      if (previousLog) {
        if (log.previousHash !== previousLog.currentHash) {
          this.logger.error(
            `🚨 CHAIN BREAK — Log ${log.id}: previousHash mismatch (expected=${previousLog.currentHash}, got=${log.previousHash})`,
          );
          result.brokenLinks.push({ from: previousLog.id, to: log.id });
          result.isValid = false;
        }

        // 3. Vérifier l'absence de gaps dans les sequenceNumber
        if (log.sequenceNumber && previousLog.sequenceNumber) {
          const expectedSequence = Number(previousLog.sequenceNumber) + 1;
          if (Number(log.sequenceNumber) !== expectedSequence) {
            this.logger.error(
              `🚨 SEQUENCE GAP — Expected ${expectedSequence}, got ${log.sequenceNumber}`,
            );
            result.gaps.push({
              after: Number(previousLog.sequenceNumber),
              before: Number(log.sequenceNumber),
            });
            result.isValid = false;
          }
        }
      } else {
        // Premier log de la chaîne
        if (!log.isChainStart) {
          this.logger.warn(`⚠️ Log ${log.id} is first but isChainStart=false`);
        }
        if (log.previousHash !== null) {
          this.logger.warn(
            `⚠️ Log ${log.id} is first but has previousHash=${log.previousHash}`,
          );
        }
      }

      previousLog = log;
    }

    if (result.isValid) {
      this.logger.log(
        `✅ Chain ${chainId} is INTACT — ${result.verifiedLogs}/${result.totalLogs} logs verified`,
      );
    } else {
      this.logger.error(
        `🚨 Chain ${chainId} is COMPROMISED — ${result.tamperedLogs.length} tampered logs, ${result.brokenLinks.length} broken links, ${result.gaps.length} gaps`,
      );
    }

    return result;
  }
}
