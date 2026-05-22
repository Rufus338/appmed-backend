// src/clinical-context/services/clinical-context-audit.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between } from 'typeorm';
import * as crypto from 'crypto';
import { ClinicalContextAccessLog } from '../entities/clinical-context-access-log.entity';
import { ClinicalContextAccessAuditDto } from '../dto/clinical-context-audit.dto';

/**
 * MEDICO-LEGAL AUDIT SERVICE
 * ===========================
 * Provides immutable, forensic-safe traceability of all clinical context reads.
 * Required for regulatory compliance (HIPAA, GDPR, CNIL, etc.)
 *
 * Fail-open: Audit failures NEVER block clinical workflows
 */
@Injectable()
export class ClinicalContextAuditService {
  private readonly logger = new Logger(ClinicalContextAuditService.name);

  constructor(
    @InjectRepository(ClinicalContextAccessLog)
    private readonly accessLogRepository: Repository<ClinicalContextAccessLog>,
  ) {}

  /**
   * Logs a clinical context access in an immutable, append-only manner.
   * Failures are logged but never throw (fail-open).
   */
  async logContextAccess(
    audit: ClinicalContextAccessAuditDto,
  ): Promise<ClinicalContextAccessLog | null> {
    try {
      // Compute forensic hash chain
      const lastEntry = await this.accessLogRepository.findOne({
        where: { chainId: audit.chainId },
        order: { sequenceNumber: 'DESC' },
      });

      const previousHash = lastEntry?.currentHash ?? null;
      const currentHash = this.computeContextHash({
        tenantId: audit.tenantId,
        userId: audit.userId,
        patientId: audit.patientId,
        sourceType: audit.sourceType,
        contextVersion: audit.contextVersion,
        freshnessStatus: audit.freshnessStatus,
        dataSource: audit.dataSource,
        timestamp: new Date(),
        previousHash,
      });

      const signature = this.signHash(currentHash, audit.tenantId);

      const logEntry = this.accessLogRepository.create({
        tenantId: audit.tenantId,
        userId: audit.userId,
        patientId: String(audit.patientId),
        sourceType: audit.sourceType,
        contextVersion: audit.contextVersion,
        accessedAt: new Date(),
        previousHash,
        currentHash,
        signature,
        chainId: audit.chainId,
        isChainStart: !lastEntry,
      });

      const saved = await this.accessLogRepository.save(logEntry);

      // Structured logging for forensic analysis
      this.logger.debug(
        `[AUDIT] Context access logged: tenant=${audit.tenantId}, user=${audit.userId}, ` +
          `patient=${audit.patientId}, source=${audit.sourceType}, version=${audit.contextVersion}`,
        { chainId: audit.chainId, sequenceNumber: saved.sequenceNumber },
      );

      return saved;
    } catch (error) {
      // FAIL-OPEN: Audit errors never block clinical access
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `[AUDIT] Failed to log context access (fail-open): ${errorMessage}`,
        errorStack,
      );
      return null;
    }
  }

  /**
   * Verifies integrity of audit chain from a specific point
   * Returns true if chain is valid, false if divergence detected
   */
  async verifyChainIntegrity(chainId: string): Promise<boolean> {
    try {
      const entries = await this.accessLogRepository.find({
        where: { chainId },
        order: { sequenceNumber: 'ASC' },
      });

      if (entries.length === 0) {
        return true; // No entries to verify
      }

      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (!entry) continue;

        if (entry.isChainStart) {
          // First entry should have no previous hash
          if (entry.previousHash !== null) {
            this.logger.warn(
              `[AUDIT] Chain start integrity violation: chainId=${chainId}`,
            );
            return false;
          }
        } else {
          // Verify link to previous entry
          const previousEntry = entries[i - 1];
          if (!previousEntry || !entry.previousHash || !previousEntry.currentHash) {
            this.logger.warn(
              `[AUDIT] Chain link missing data: chainId=${chainId}, seq=${entry.sequenceNumber}`,
            );
            return false;
          }
          if (entry.previousHash !== previousEntry.currentHash) {
            this.logger.warn(
              `[AUDIT] Chain link integrity violation: chainId=${chainId}, seq=${entry.sequenceNumber}`,
            );
            return false;
          }
        }

        // Verify signature if present
        if (entry.signature && entry.currentHash) {
          const isSignatureValid = this.verifySignature(
            entry.currentHash,
            entry.signature,
            entry.tenantId,
          );
          if (!isSignatureValid) {
            this.logger.warn(
              `[AUDIT] Signature verification failed: chainId=${chainId}, seq=${entry.sequenceNumber}`,
            );
            return false;
          }
        }
      }

      return true;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `[AUDIT] Chain verification failed: ${errorMessage}`,
        errorStack,
      );
      return false;
    }
  }

  /**
   * Detects divergences in clinical context by comparing consecutive reads
   */
  async detectDivergence(
    chainId: string,
    threshold: number = 2, // Sequences to check
  ): Promise<{ diverged: boolean; details: any[] }> {
    try {
      const entries = await this.accessLogRepository.find({
        where: { chainId },
        order: { sequenceNumber: 'DESC' },
        take: threshold,
      });

      const divergences: any[] = [];

      for (let i = 0; i < entries.length - 1; i++) {
        const current = entries[i];
        const next = entries[i + 1];
        
        if (!current || !next) continue;

        // Check for unexpected version changes
        if (current.contextVersion !== next.contextVersion) {
          divergences.push({
            type: 'VERSION_CHANGE',
            from: next.contextVersion,
            to: current.contextVersion,
            seqFrom: next.sequenceNumber,
            seqTo: current.sequenceNumber,
          });
        }

        // Check for unexpected source changes
        if (current.sourceType !== next.sourceType) {
          divergences.push({
            type: 'SOURCE_CHANGE',
            from: next.sourceType,
            to: current.sourceType,
            seqFrom: next.sequenceNumber,
            seqTo: current.sequenceNumber,
          });
        }

        // Check for time anomalies
        const timeDiff =
          current.accessedAt.getTime() - next.accessedAt.getTime();
        if (timeDiff > 5000) {
          // > 5 seconds
          divergences.push({
            type: 'TIME_ANOMALY',
            timeDiffMs: timeDiff,
            seqFrom: next.sequenceNumber,
            seqTo: current.sequenceNumber,
          });
        }
      }

      if (divergences.length > 0) {
        this.logger.warn(
          `[AUDIT] Divergence detected: chainId=${chainId}, count=${divergences.length}`,
          divergences,
        );
      }

      return {
        diverged: divergences.length > 0,
        details: divergences,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `[AUDIT] Divergence detection failed: ${errorMessage}`,
        errorStack,
      );
      return { diverged: false, details: [] };
    }
  }

  /**
   * Retrieves audit trail for a specific patient within a time window
   * Used for medico-legal investigations
   */
  async getAuditTrail(
    patientId: number,
    tenantId: string,
    startDate: Date,
    endDate: Date,
    limit: number = 1000,
  ): Promise<ClinicalContextAccessLog[]> {
    try {
      return await this.accessLogRepository.find({
        where: {
          patientId: patientId.toString(),
          tenantId,
          accessedAt: Between(startDate, endDate),
        },
        order: { sequenceNumber: 'DESC' },
        take: limit,
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `[AUDIT] Failed to retrieve audit trail: ${errorMessage}`,
        errorStack,
      );
      return [];
    }
  }

  /**
   * Private: Compute deterministic hash of context access
   */
  private computeContextHash(data: any): string {
    const jsonStr = JSON.stringify(data, Object.keys(data).sort());
    return crypto.createHash('sha256').update(jsonStr).digest('hex');
  }

  /**
   * Private: Sign hash with tenant key
   * In production, use HSM or KMS
   */
  private signHash(hash: string, tenantId: string): string {
    const secret = `tenant-${tenantId}-audit-key`; // TODO: Replace with KMS
    return crypto.createHmac('sha256', secret).update(hash).digest('hex');
  }

  /**
   * Private: Verify hash signature
   */
  private verifySignature(
    hash: string,
    signature: string,
    tenantId: string,
  ): boolean {
    const expectedSignature = this.signHash(hash, tenantId);
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature),
    );
  }
}
