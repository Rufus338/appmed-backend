import {
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { AuthAccount } from '../auth/entities/auth-account.entity';
import { Identity } from '../auth/entities/identity.entity';
import { StaffMembership } from '../staff/entities/staff-membership.entity';
import { ItSetting } from './entities/it-setting.entity';
import { AuditService } from '../audit/audit.service';
import { AuditAction, AuditResourceType } from '../audit/audit.entity';

export interface ItOverview {
  structureId: string;
  totalStaff: number;
  activeStaff: number;
  lockedAccounts: number;
  mfaEnabled: number;
  generatedAt: string;
}

/**
 * 🖥️ ItService — Espace informatique DE L'HÔPITAL (scopé structure).
 *
 * L'informaticien agit uniquement sur les comptes de SA structure.
 * Aucune donnée clinique ni financière n'est exposée ici.
 */
@Injectable()
export class ItService {
  private readonly logger = new Logger(ItService.name);

  constructor(
    @InjectRepository(StaffMembership)
    private readonly membershipRepo: Repository<StaffMembership>,
    @InjectRepository(Identity)
    private readonly identityRepo: Repository<Identity>,
    @InjectRepository(AuthAccount)
    private readonly authAccountRepo: Repository<AuthAccount>,
    @InjectRepository(ItSetting)
    private readonly settingRepo: Repository<ItSetting>,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  async getOverview(structureId: string): Promise<ItOverview> {
    const memberships = await this.membershipRepo.find({
      where: { structureId, deletedAt: IsNull() },
      relations: ['identity', 'identity.authAccount'],
    });

    let activeStaff = 0;
    let lockedAccounts = 0;
    let mfaEnabled = 0;

    for (const membership of memberships) {
      if (membership.status === 'ACTIVE') activeStaff += 1;
      const account = membership.identity?.authAccount;
      if (account) {
        if (typeof account.isLocked === 'function' && account.isLocked()) {
          lockedAccounts += 1;
        }
        if (account.mfaEnabled) mfaEnabled += 1;
      }
    }

    return {
      structureId,
      totalStaff: memberships.length,
      activeStaff,
      lockedAccounts,
      mfaEnabled,
      generatedAt: new Date().toISOString(),
    };
  }

  async unlockAccount(
    structureId: string,
    identityId: string,
    actorIdentityId: string,
  ): Promise<{ identityId: string; unlocked: boolean }> {
    await this.assertIdentityInStructure(structureId, identityId);
    const account = await this.authAccountRepo.findOne({
      where: { identityId },
    });
    if (!account) {
      throw new NotFoundException('Compte introuvable pour ce profil');
    }

    account.failedAttempts = 0;
    account.lockedUntil = undefined;
    await this.authAccountRepo.save(account);

    await this.safeAudit('UPDATE', identityId, actorIdentityId, {
      action: 'IT_UNLOCK_ACCOUNT',
      structureId,
    });
    this.logger.log(
      `Déblocage compte ${identityId} par IT ${actorIdentityId} (structure ${structureId})`,
    );
    return { identityId, unlocked: true };
  }

  async resetMfa(
    structureId: string,
    identityId: string,
    actorIdentityId: string,
  ): Promise<{ identityId: string; mfaReset: boolean }> {
    await this.assertIdentityInStructure(structureId, identityId);
    const account = await this.authAccountRepo.findOne({
      where: { identityId },
    });
    if (!account) {
      throw new NotFoundException('Compte introuvable pour ce profil');
    }

    account.mfaEnabled = false;
    account.mfaSecret = undefined;
    account.mfaBackupCodes = undefined;
    await this.authAccountRepo.save(account);

    await this.safeAudit('UPDATE', identityId, actorIdentityId, {
      action: 'IT_RESET_MFA',
      structureId,
    });
    this.logger.log(
      `Reset MFA ${identityId} par IT ${actorIdentityId} (structure ${structureId})`,
    );
    return { identityId, mfaReset: true };
  }

  // ============================================================
  // SESSION_MANAGE — sessions actives (scopé structure)
  // ============================================================

  async listSessions(structureId: string): Promise<
    Array<{
      identityId: string;
      fullName?: string;
      role?: string;
      lastLoginAt?: Date;
      lastLoginIp?: string;
      sessionExpiresAt?: Date;
    }>
  > {
    const memberships = await this.membershipRepo.find({
      where: { structureId, deletedAt: IsNull() },
      relations: ['identity', 'identity.authAccount', 'roles'],
    });
    const now = new Date();
    return memberships
      .filter((m) => {
        const acc = m.identity?.authAccount;
        return Boolean(acc?.refreshTokenExpires && acc.refreshTokenExpires > now);
      })
      .map((m) => {
        const acc = m.identity?.authAccount;
        return {
          identityId: m.identityId,
          fullName: m.identity?.fullName,
          role: m.roles?.[0]?.role,
          lastLoginAt: acc?.lastLoginAt,
          lastLoginIp: acc?.lastLoginIp,
          sessionExpiresAt: acc?.refreshTokenExpires,
        };
      });
  }

  async revokeSessions(
    structureId: string,
    identityId: string,
    actorIdentityId: string,
  ): Promise<{ identityId: string; revoked: boolean }> {
    await this.assertIdentityInStructure(structureId, identityId);
    const account = await this.authAccountRepo.findOne({ where: { identityId } });
    if (!account) {
      throw new NotFoundException('Compte introuvable pour ce profil');
    }
    account.refreshTokenHash = undefined;
    account.refreshTokenExpires = undefined;
    await this.authAccountRepo.save(account);

    await this.safeAudit('UPDATE', identityId, actorIdentityId, {
      action: 'IT_REVOKE_SESSIONS',
      structureId,
    });
    return { identityId, revoked: true };
  }

  // ============================================================
  // SYSTEM_CONFIG / FEATURE_FLAG_MANAGE — réglages techniques (structure)
  // ============================================================

  async listSettings(structureId: string): Promise<ItSetting[]> {
    return this.settingRepo.find({
      where: { structureId },
      order: { key: 'ASC' },
    });
  }

  async upsertSetting(
    structureId: string,
    key: string,
    value: Record<string, any>,
    actorIdentityId: string,
  ): Promise<ItSetting> {
    let setting = await this.settingRepo.findOne({
      where: { structureId, key },
    });
    if (!setting) {
      setting = this.settingRepo.create({
        structureId,
        key,
        value,
        updatedBy: actorIdentityId,
      });
    } else {
      setting.value = value;
      setting.updatedBy = actorIdentityId;
    }
    const saved = await this.settingRepo.save(setting);
    await this.safeAudit('UPDATE', saved.id, actorIdentityId, {
      action: 'IT_UPSERT_SETTING',
      structureId,
      key,
    });
    return saved;
  }

  private async assertIdentityInStructure(
    structureId: string,
    identityId: string,
  ): Promise<void> {
    const membership = await this.membershipRepo.findOne({
      where: { structureId, identityId, deletedAt: IsNull() },
    });
    if (!membership) {
      throw new NotFoundException(
        "Ce compte n'appartient pas à votre structure",
      );
    }
  }

  private async safeAudit(
    action: 'CREATE' | 'UPDATE' | 'DELETE',
    resourceId: string,
    identityId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    if (!this.auditService) return;
    try {
      await this.auditService.logAsync({
        action: AuditAction[action],
        resourceType: AuditResourceType.USER,
        resourceId,
        identityId,
        endpoint: '/it',
        httpMethod: 'POST',
        metadata,
      });
    } catch (error) {
      this.logger.warn(
        `Audit IT échoué: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
