import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { randomBytes, createHmac } from 'crypto';
import { authenticator } from 'otplib';
import * as QRCode from 'qrcode';

/**
 * Phase 5 — MFA & Session Security Enterprise
 *
 * Service: MfaEnterpriseService
 *
 * Gère TOTP, backup codes, admin-enforced MFA, high-risk re-auth.
 *
 * Compliance:
 * - HIPAA 164.312(d) — Person or entity authentication
 * - NIST SP 800-63B — Digital Identity Guidelines
 * - PCI DSS 8.3 — Multi-factor authentication
 */

export interface MfaSetupResult {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
  backupCodes: string[];
}

export interface MfaVerifyResult {
  valid: boolean;
  usedBackupCode?: boolean;
  remainingBackupCodes?: number;
}

// In-memory store simulant une table mfa_configs
// En production: InjectRepository avec entité dédiée
interface MfaConfig {
  userId: number;
  secret: string;
  enabled: boolean;
  backupCodes: string[]; // Hashed
  lastVerifiedAt?: Date;
  enforcedByAdmin: boolean;
  highRiskReauthAt?: Date;
}

@Injectable()
export class MfaEnterpriseService {
  private readonly logger = new Logger(MfaEnterpriseService.name);

  // TTL for high-risk re-auth window (15 minutes)
  private readonly HIGH_RISK_REAUTH_TTL_MS = 15 * 60 * 1000;

  // Number of backup codes
  private readonly BACKUP_CODE_COUNT = 10;

  // In-memory fallback (production: use TypeORM entity)
  private readonly mfaConfigs = new Map<number, MfaConfig>();

  /**
   * Generate TOTP secret + QR code + backup codes
   */
  async setupMfa(userId: number, userEmail: string): Promise<MfaSetupResult> {
    const secret = authenticator.generateSecret(32);
    const otpauthUrl = authenticator.keyuri(userEmail, 'Mediqora', secret);

    let qrCodeDataUrl: string;
    try {
      qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl);
    } catch {
      qrCodeDataUrl = '';
    }

    const backupCodes = this.generateBackupCodes();
    const hashedBackupCodes = backupCodes.map((c) => this.hashBackupCode(c));

    // Store config (not yet enabled — awaiting first verification)
    this.mfaConfigs.set(userId, {
      userId,
      secret,
      enabled: false,
      backupCodes: hashedBackupCodes,
      enforcedByAdmin: false,
    });

    this.logger.log(`MFA setup initiated for user ${userId}`);

    return { secret, otpauthUrl, qrCodeDataUrl, backupCodes };
  }

  /**
   * Verify TOTP code and activate MFA
   */
  async activateMfa(userId: number, totpCode: string): Promise<void> {
    const config = this.mfaConfigs.get(userId);
    if (!config) {
      throw new UnauthorizedException(
        'MFA setup not initiated. Call setupMfa first.',
      );
    }

    const valid = authenticator.verify({
      token: totpCode,
      secret: config.secret,
    });
    if (!valid) {
      throw new UnauthorizedException('Invalid TOTP code');
    }

    config.enabled = true;
    config.lastVerifiedAt = new Date();
    this.mfaConfigs.set(userId, config);

    this.logger.log(`✅ MFA activated for user ${userId}`);
  }

  /**
   * Verify MFA (TOTP or backup code)
   */
  async verifyMfa(userId: number, code: string): Promise<MfaVerifyResult> {
    const config = this.mfaConfigs.get(userId);
    if (!config || !config.enabled) {
      // MFA not enabled — pass through (unless admin-enforced)
      if (config?.enforcedByAdmin) {
        throw new UnauthorizedException('MFA is required for this account');
      }
      return { valid: true };
    }

    // Try TOTP first
    const totpValid = authenticator.verify({
      token: code,
      secret: config.secret,
    });
    if (totpValid) {
      config.lastVerifiedAt = new Date();
      this.mfaConfigs.set(userId, config);
      return { valid: true };
    }

    // Try backup code
    const backupCodeIndex = config.backupCodes.findIndex(
      (hashed) => hashed === this.hashBackupCode(code),
    );

    if (backupCodeIndex !== -1) {
      // Consume backup code (one-time use)
      config.backupCodes.splice(backupCodeIndex, 1);
      config.lastVerifiedAt = new Date();
      this.mfaConfigs.set(userId, config);

      this.logger.warn(
        `⚠️ Backup code used for user ${userId}. Remaining: ${config.backupCodes.length}`,
      );

      return {
        valid: true,
        usedBackupCode: true,
        remainingBackupCodes: config.backupCodes.length,
      };
    }

    return { valid: false };
  }

  /**
   * Require high-risk re-authentication (before sensitive operations)
   */
  async requireHighRiskReauth(userId: number): Promise<boolean> {
    const config = this.mfaConfigs.get(userId);
    if (!config || !config.enabled) return true; // No MFA → allow (downstream guard decides)

    if (!config.highRiskReauthAt) return false;

    const elapsed = Date.now() - config.highRiskReauthAt.getTime();
    return elapsed <= this.HIGH_RISK_REAUTH_TTL_MS;
  }

  /**
   * Mark high-risk re-auth completed
   */
  markHighRiskReauthCompleted(userId: number): void {
    const config = this.mfaConfigs.get(userId);
    if (config) {
      config.highRiskReauthAt = new Date();
      this.mfaConfigs.set(userId, config);
    }
  }

  /**
   * Admin: enforce MFA on user
   */
  adminEnforceMfa(targetUserId: number): void {
    const config = this.mfaConfigs.get(targetUserId) ?? {
      userId: targetUserId,
      secret: '',
      enabled: false,
      backupCodes: [],
      enforcedByAdmin: false,
    };
    config.enforcedByAdmin = true;
    this.mfaConfigs.set(targetUserId, config);
    this.logger.log(`🔒 MFA enforced by admin for user ${targetUserId}`);
  }

  /**
   * Regenerate backup codes
   */
  async regenerateBackupCodes(userId: number): Promise<string[]> {
    const config = this.mfaConfigs.get(userId);
    if (!config || !config.enabled) {
      throw new UnauthorizedException('MFA must be enabled first');
    }

    const newCodes = this.generateBackupCodes();
    config.backupCodes = newCodes.map((c) => this.hashBackupCode(c));
    this.mfaConfigs.set(userId, config);

    this.logger.log(`🔄 Backup codes regenerated for user ${userId}`);
    return newCodes;
  }

  /**
   * Check if MFA is enabled for a user
   */
  isMfaEnabled(userId: number): boolean {
    const config = this.mfaConfigs.get(userId);
    return config?.enabled ?? false;
  }

  /**
   * Check if MFA is admin-enforced for a user
   */
  isMfaEnforced(userId: number): boolean {
    const config = this.mfaConfigs.get(userId);
    return config?.enforcedByAdmin ?? false;
  }

  // ========================================
  // PRIVATE HELPERS
  // ========================================

  private generateBackupCodes(): string[] {
    return Array.from({ length: this.BACKUP_CODE_COUNT }, () =>
      randomBytes(5).toString('hex').toUpperCase(),
    );
  }

  private hashBackupCode(code: string): string {
    return createHmac('sha256', 'mediqora-backup-code-hmac')
      .update(code.toUpperCase().trim())
      .digest('hex');
  }
}
