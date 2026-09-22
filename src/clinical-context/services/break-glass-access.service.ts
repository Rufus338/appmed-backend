// src/clinical-context/services/break-glass-access.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { BreakGlassSessionEntity, BreakGlassReason } from '../entities/break-glass-session.entity';

export interface BreakGlassSession {
  id: string;
  userId: string;
  tenantId: string;
  patientId: number;
  reason: BreakGlassReason;
  justification: string;
  authorizedBy?: string;
  createdAt: Date;
  expiresAt: Date;
  revokedAt?: Date;
  accessedRecords: Array<{
    timestamp: Date;
    fieldAccessed: string;
    dataRetrieved: boolean;
  }>;
}

/**
 * BREAK GLASS ACCESS SERVICE
 * ==========================
 * Emergency access control system for clinical data.
 *
 * Philosophy:
 * - Exceptional access only with proper justification
 * - Every access is critically audited
 * - Time-limited and revocable
 * - Medico-legally defensible
 *
 * Use cases:
 * 1. Life-threatening emergency - immediate access
 * 2. Inter-department consultation - limited time
 * 3. Guard physician handoff - 24-hour window
 * 4. Surgical emergency - OR access
 * 5. Legal/compliance requirements - formal documentation
 *
 * CRITICAL: Every byte accessed is logged with forensic detail.
 */
@Injectable()
export class BreakGlassAccessService {
  private readonly logger = new Logger(BreakGlassAccessService.name);

  // In-memory sessions (production: use database)
  private sessions = new Map<string, BreakGlassSession>();

  constructor(
    @InjectRepository(BreakGlassSessionEntity)
    private sessionRepository?: Repository<BreakGlassSessionEntity>,
  ) {
    this.logger.log('[BREAK_GLASS] Service initialized');
  }

  /**
   * Request emergency access to patient data
   * Returns session ID for all subsequent access
   */
  async requestBreakGlassAccess(
    userId: string,
    tenantId: string,
    patientId: number,
    reason: BreakGlassReason,
    justification: string,
    authorizedBy?: string,
  ): Promise<{ sessionId: string; expiresAt: Date }> {
    try {
      const sessionId = `bg_${Date.now()}_${randomBytes(6).toString('hex')}`;

      // Duration depends on reason
      const durationMs = this.getDurationForReason(reason);
      const expiresAt = new Date(Date.now() + durationMs);

      const session: BreakGlassSession = {
        id: sessionId,
        userId,
        tenantId,
        patientId,
        reason,
        justification,
        authorizedBy,
        createdAt: new Date(),
        expiresAt,
        accessedRecords: [],
      };

      this.sessions.set(sessionId, session);

      // Critical forensic logging
      this.logger.warn(
        `[BREAK_GLASS] Access granted: sessionId=${sessionId}, ` +
          `user=${userId}, patient=${patientId}, reason=${reason}, ` +
          `expires=${expiresAt.toISOString()}`,
        {
          justification,
          authorizedBy,
        },
      );

      return { sessionId, expiresAt };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[BREAK_GLASS] Failed to grant access: ${errorMessage}`,
      );
      throw error;
    }
  }

  /**
   * Validate if session is active and not expired
   */
  isSessionActive(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return false;
    }

    if (session.revokedAt) {
      return false;
    }

    if (new Date() > session.expiresAt) {
      this.logger.warn(`[BREAK_GLASS] Session expired: ${sessionId}`);
      return false;
    }

    return true;
  }

  /**
   * Record field access for forensic audit
   */
  recordAccess(
    sessionId: string,
    fieldAccessed: string,
    dataRetrieved: boolean,
  ): void {
    try {
      const session = this.sessions.get(sessionId);
      if (!session) {
        this.logger.error(
          `[BREAK_GLASS] Invalid session for access recording: ${sessionId}`,
        );
        return;
      }

      session.accessedRecords.push({
        timestamp: new Date(),
        fieldAccessed,
        dataRetrieved,
      });

      this.logger.warn(
        `[BREAK_GLASS] Field accessed: sessionId=${sessionId}, ` +
          `field=${fieldAccessed}, retrieved=${dataRetrieved}`,
      );
    } catch (error) {
      this.logger.error(`[BREAK_GLASS] Failed to record access`, error);
    }
  }

  /**
   * Revoke break glass session
   */
  async revokeSession(sessionId: string, reason: string): Promise<void> {
    try {
      const session = this.sessions.get(sessionId);
      if (!session) {
        this.logger.warn(
          `[BREAK_GLASS] Attempt to revoke non-existent session: ${sessionId}`,
        );
        return;
      }

      session.revokedAt = new Date();

      this.logger.warn(
        `[BREAK_GLASS] Session revoked: sessionId=${sessionId}, ` +
          `reason=${reason}, accessRecords=${session.accessedRecords.length}`,
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `[BREAK_GLASS] Failed to revoke session: ${errorMessage}`,
      );
    }
  }

  /**
   * Get forensic audit trail for session
   */
  getSessionAuditTrail(sessionId: string): BreakGlassSession | null {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return null;
    }

    // Return complete forensic record
    return session;
  }

  /**
   * Private: Determine session duration based on reason
   */
  private getDurationForReason(reason: BreakGlassReason): number {
    switch (reason) {
      case 'LIFE_THREATENING_EMERGENCY':
        return 1 * 60 * 60 * 1000; // 1 hour
      case 'SURGICAL_EMERGENCY':
        return 4 * 60 * 60 * 1000; // 4 hours
      case 'GUARD_PHYSICIAN_HANDOFF':
        return 24 * 60 * 60 * 1000; // 24 hours
      case 'INTER_DEPARTMENT_CONSULTATION':
        return 8 * 60 * 60 * 1000; // 8 hours
      case 'LEGAL_REQUIREMENT':
        return 7 * 24 * 60 * 60 * 1000; // 7 days
      case 'COMPLIANCE_AUDIT':
        return 30 * 24 * 60 * 60 * 1000; // 30 days
      default:
        return 1 * 60 * 60 * 1000; // Default 1 hour
    }
  }
}
