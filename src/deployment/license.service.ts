// src/deployment/license.service.ts
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DeploymentService } from './deployment.service';
import { InstallFingerprintService } from './install-fingerprint.service';
import {
  DeploymentLicense,
  DeploymentLicenseStatus,
  DeploymentLicenseType,
  LicenseAiEntitlement,
  LicenseFeatures,
  LicenseLimits,
} from './entities/deployment-license.entity';
import {
  DeploymentMode,
  LicenseState,
} from './entities/deployment-profile.entity';
import {
  LicenseAuditEvent,
  LicenseAuditLog,
} from './entities/license-audit-log.entity';
import { LicenseVerifierService } from './license/license-verifier.service';
import {
  LicensePayload,
  LicenseVerificationInput,
  LicenseVerificationStatus,
} from './license/license.types';

const ARMOR_BEGIN = '-----BEGIN MEDIQORA LICENSE-----';
const ARMOR_END = '-----END MEDIQORA LICENSE-----';
const DAY_MS = 24 * 60 * 60 * 1000;

export interface LicenseFileEnvelope extends LicenseVerificationInput {
  keyId?: string | null;
}

export interface LicenseActivationResult {
  license: DeploymentLicense;
  state: LicenseState;
  previousLicenseId: string | null;
}

export interface LicenseEvaluationResult {
  state: LicenseState;
  license: DeploymentLicense | null;
  reason: string;
  payload: LicensePayload | null;
}

export interface EffectiveLicenseEntitlements {
  licenseState: LicenseState;
  licenseId: string | null;
  expiresAt: Date | null;
  graceEndsAt: Date | null;
  generation: number | null;
  features: LicenseFeatures;
  limits: LicenseLimits;
  ai: LicenseAiEntitlement | null;
  writeAllowed: boolean;
}

@Injectable()
export class LicenseService {
  private readonly logger = new Logger(LicenseService.name);

  constructor(
    @InjectRepository(DeploymentLicense)
    private readonly licenseRepo: Repository<DeploymentLicense>,
    @InjectRepository(LicenseAuditLog)
    private readonly auditRepo: Repository<LicenseAuditLog>,
    private readonly deploymentService: DeploymentService,
    private readonly verifier: LicenseVerifierService,
    private readonly fingerprintService: InstallFingerprintService,
    private readonly configService: ConfigService,
  ) {}

  parseLicenseFile(content: string): LicenseFileEnvelope {
    const text = (content || '').trim();
    if (!text) {
      throw new BadRequestException('Fichier de licence vide.');
    }

    let jsonText = text;
    if (text.includes(ARMOR_BEGIN)) {
      const start = text.indexOf(ARMOR_BEGIN) + ARMOR_BEGIN.length;
      const end = text.indexOf(ARMOR_END);
      if (end <= start) {
        throw new BadRequestException('Fichier de licence .lic mal formé.');
      }
      const base64 = text
        .slice(start, end)
        .replace(/\s+/g, '');
      jsonText = Buffer.from(base64, 'base64').toString('utf8');
    }

    let parsed: Record<string, unknown>;
    try {
      const value: unknown = JSON.parse(jsonText);
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        throw new Error('not-an-object');
      }
      parsed = value as Record<string, unknown>;
    } catch {
      throw new BadRequestException(
        'Fichier de licence illisible (JSON invalide).',
      );
    }

    const payloadRaw =
      typeof parsed.payloadRaw === 'string'
        ? parsed.payloadRaw
        : typeof parsed.payload === 'string'
          ? parsed.payload
          : null;
    const signature =
      typeof parsed.signature === 'string' ? parsed.signature : null;
    const keyId =
      typeof parsed.keyId === 'string'
        ? parsed.keyId
        : typeof parsed.key_id === 'string'
          ? parsed.key_id
          : null;

    if (!payloadRaw || !signature) {
      throw new BadRequestException(
        'Fichier de licence incomplet (payloadRaw/signature manquants).',
      );
    }

    return { keyId, payloadRaw, signature };
  }

  async activate(
    content: string,
    meta: { actor?: string | null; ip?: string | null; now?: Date } = {},
  ): Promise<LicenseActivationResult> {
    const envelope = this.parseLicenseFile(content);
    const profile = await this.deploymentService.getEffectiveProfile();

    let declaredInstallationId: string | null = null;
    try {
      const parsed: unknown = JSON.parse(envelope.payloadRaw);
      if (parsed && typeof parsed === 'object') {
        const candidate = (parsed as Record<string, unknown>).installation_id;
        if (typeof candidate === 'string') {
          declaredInstallationId = candidate;
        }
      }
    } catch {
      declaredInstallationId = null;
    }

    const result = this.verifier.verify(envelope, {
      installationId:
        profile.installationId ?? declaredInstallationId ?? undefined,
      installFingerprint: profile.installFingerprint ?? undefined,
      currentGenerationHwm: profile.licenseGenerationHwm ?? 0,
      now: meta.now,
    });

    if (!result.valid || !result.payload) {
      await this.audit(
        result.status === LicenseVerificationStatus.SIGNATURE_INVALID
          ? LicenseAuditEvent.SIGNATURE_INVALID
          : LicenseAuditEvent.VERIFICATION_FAILED,
        null,
        { status: result.status, reason: result.reason },
        meta,
      );
      throw new BadRequestException({
        message: `Licence refusée: ${result.reason}`,
        code: result.status,
      });
    }

    const payload = result.payload;
    const previous = await this.getActiveLicense();

    if (previous) {
      previous.status = DeploymentLicenseStatus.SUPERSEDED;
      await this.licenseRepo.save(previous);
    }

    const state =
      result.status === LicenseVerificationStatus.IN_GRACE
        ? LicenseState.GRACE
        : LicenseState.VALID;

    const now = meta.now ?? new Date();
    const license = this.licenseRepo.create({
      licenseId: payload.license_id,
      keyId: payload.key_id,
      licenseType: payload.license_type as DeploymentLicenseType,
      edition: payload.edition ?? null,
      structurePublicId: payload.structure_public_id ?? null,
      installationId: payload.installation_id,
      installFingerprint: payload.install_fingerprint ?? null,
      deploymentMode: payload.deployment_mode,
      issuedAt: new Date(payload.issued_at),
      notBefore: new Date(payload.not_before),
      expiresAt: new Date(payload.expires_at),
      gracePeriodDays: payload.grace_period_days,
      licenseGeneration: payload.license_generation,
      features: payload.features ?? null,
      limits: payload.limits ?? null,
      aiEntitlement: payload.ai_entitlement ?? null,
      payloadRaw: envelope.payloadRaw,
      signature: envelope.signature,
      status: DeploymentLicenseStatus.ACTIVE,
      activatedAt: now,
      lastValidatedAt: now,
    });

    const saved = await this.licenseRepo.save(license);

    const resolvedFingerprint =
      payload.install_fingerprint ??
      profile.installFingerprint ??
      this.fingerprintService.computeFingerprint();

    await this.deploymentService.setMode(DeploymentMode.ON_PREMISE);
    await this.deploymentService.setInstallationBinding({
      installationId: payload.installation_id,
      installFingerprint: resolvedFingerprint,
      structurePublicId:
        payload.structure_public_id ?? profile.structurePublicId ?? null,
    });
    await this.deploymentService.bumpGenerationHwm(
      payload.license_generation,
    );
    await this.deploymentService.updateLicenseState(state, now);
    await this.deploymentService.lockMode();

    await this.audit(
      previous ? LicenseAuditEvent.RENEWED : LicenseAuditEvent.ACTIVATED,
      payload.license_id,
      {
        generation: payload.license_generation,
        expiresAt: payload.expires_at,
        state,
      },
      meta,
    );

    this.logger.log(
      `Licence ${payload.license_id} activée (génération=${payload.license_generation}, état=${state}).`,
    );

    return {
      license: saved,
      state,
      previousLicenseId: previous?.licenseId ?? null,
    };
  }

  async getActiveLicense(): Promise<DeploymentLicense | null> {
    return this.licenseRepo.findOne({
      where: { status: DeploymentLicenseStatus.ACTIVE },
      order: { licenseGeneration: 'DESC', id: 'DESC' },
    });
  }

  async evaluate(now: Date = new Date()): Promise<LicenseEvaluationResult> {
    const profile = await this.deploymentService.getEffectiveProfile();
    if (profile.deploymentMode !== DeploymentMode.ON_PREMISE) {
      return {
        state: LicenseState.UNLICENSED,
        license: null,
        reason: 'Déploiement CLOUD: aucune licence locale requise.',
        payload: null,
      };
    }

    const license = await this.getActiveLicense();
    if (!license) {
      await this.transition(LicenseState.UNLICENSED, null, now);
      return {
        state: LicenseState.UNLICENSED,
        license: null,
        reason: 'Aucune licence active.',
        payload: null,
      };
    }

    // ✅ Révocation poussée par MediQora (heartbeat) : priorité absolue.
    if (license.status === DeploymentLicenseStatus.REVOKED) {
      await this.transition(LicenseState.READ_ONLY, license, now);
      return {
        state: LicenseState.READ_ONLY,
        license,
        reason: 'Licence révoquée par MediQora.',
        payload: null,
      };
    }

    const result = this.verifier.verify(
      {
        keyId: license.keyId,
        payloadRaw: license.payloadRaw,
        signature: license.signature,
      },
      {
        installationId: profile.installationId,
        installFingerprint: profile.installFingerprint,
        currentGenerationHwm: profile.licenseGenerationHwm,
        now,
      },
    );

    let state: LicenseState;
    let reason = result.reason;
    switch (result.status) {
      case LicenseVerificationStatus.VALID:
        state = LicenseState.VALID;
        break;
      case LicenseVerificationStatus.IN_GRACE:
        state = LicenseState.GRACE;
        break;
      case LicenseVerificationStatus.EXPIRED:
        state = LicenseState.READ_ONLY;
        break;
      default:
        state = LicenseState.READ_ONLY;
        break;
    }

    // ✅ Fenêtre de confiance hors ligne : au-delà, la révocation/renouvellement
    // cloud est considérée comme non appliquée → lecture seule.
    if (
      (state === LicenseState.VALID || state === LicenseState.GRACE) &&
      this.isHeartbeatConfigured()
    ) {
      const offlineReason = this.checkOfflineWindow(profile, now);
      if (offlineReason) {
        state = LicenseState.READ_ONLY;
        reason = offlineReason;
      }
    }

    await this.transition(state, license, now, result.status);

    return {
      state,
      license,
      reason,
      payload: result.payload ?? null,
    };
  }

  async revokeActive(reason = 'Licence révoquée'): Promise<boolean> {
    const license = await this.getActiveLicense();
    if (!license) {
      return false;
    }

    license.status = DeploymentLicenseStatus.REVOKED;
    await this.licenseRepo.save(license);
    await this.deploymentService.updateLicenseState(LicenseState.READ_ONLY);
    await this.audit(LicenseAuditEvent.REVOKED, license.licenseId, { reason });

    this.logger.warn(`Licence ${license.licenseId} révoquée: ${reason}`);
    return true;
  }

  isHeartbeatConfigured(): boolean {
    const url = this.configService.get<string>('MEDIQORA_LICENSE_SERVER_URL');
    return Boolean(url && url.trim());
  }

  private checkOfflineWindow(
    profile: { lastSeenTimestamp?: Date | null },
    now: Date,
  ): string | null {
    if (!profile.lastSeenTimestamp) {
      return null;
    }

    const days = this.getOfflineWindowDays();
    const elapsed = now.getTime() - profile.lastSeenTimestamp.getTime();
    if (elapsed > days * DAY_MS) {
      return `Aucune synchronisation avec MediQora depuis plus de ${days} jours.`;
    }

    return null;
  }

  private getOfflineWindowDays(): number {
    const configured = Number(
      this.configService.get('MEDIQORA_LICENSE_OFFLINE_GRACE_DAYS') ?? 45,
    );
    return Number.isFinite(configured) && configured > 0 ? configured : 45;
  }

  async getEffectiveEntitlements(
    now: Date = new Date(),
  ): Promise<EffectiveLicenseEntitlements> {
    const { state, license, payload } = await this.evaluate(now);

    const expiresAt = payload
      ? new Date(payload.expires_at)
      : (license?.expiresAt ?? null);
    const graceDays = payload
      ? payload.grace_period_days
      : (license?.gracePeriodDays ?? 0);
    const graceEndsAt =
      expiresAt && state !== LicenseState.UNLICENSED
        ? new Date(expiresAt.getTime() + graceDays * DAY_MS)
        : null;

    return {
      licenseState: state,
      licenseId: payload?.license_id ?? license?.licenseId ?? null,
      expiresAt,
      graceEndsAt,
      generation:
        payload?.license_generation ?? license?.licenseGeneration ?? null,
      features: payload?.features ?? license?.features ?? {},
      limits: payload?.limits ?? license?.limits ?? {},
      ai: payload?.ai_entitlement ?? license?.aiEntitlement ?? null,
      writeAllowed:
        state === LicenseState.VALID || state === LicenseState.GRACE,
    };
  }

  async getStatusView(now: Date = new Date()) {
    const { state, license, payload, reason } = await this.evaluate(now);
    return {
      licenseState: state,
      reason,
      licenseId: payload?.license_id ?? license?.licenseId ?? null,
      licenseType: payload?.license_type ?? license?.licenseType ?? null,
      edition: payload?.edition ?? license?.edition ?? null,
      installationId:
        payload?.installation_id ?? license?.installationId ?? null,
      generation:
        payload?.license_generation ?? license?.licenseGeneration ?? null,
      issuedAt: payload ? new Date(payload.issued_at) : (license?.issuedAt ?? null),
      notBefore: payload
        ? new Date(payload.not_before)
        : (license?.notBefore ?? null),
      expiresAt: payload
        ? new Date(payload.expires_at)
        : (license?.expiresAt ?? null),
      gracePeriodDays:
        payload?.grace_period_days ?? license?.gracePeriodDays ?? null,
      activatedAt: license?.activatedAt ?? null,
      writeAllowed:
        state === LicenseState.VALID || state === LicenseState.GRACE,
    };
  }

  private async transition(
    state: LicenseState,
    license: DeploymentLicense | null,
    now: Date,
    verificationStatus?: LicenseVerificationStatus,
  ): Promise<void> {
    const profile = await this.deploymentService.getEffectiveProfile();
    if (profile.licenseState === state) {
      return;
    }

    await this.deploymentService.updateLicenseState(state, now);

    let event: LicenseAuditEvent | null = null;
    if (state === LicenseState.GRACE) {
      event = LicenseAuditEvent.ENTER_GRACE;
    } else if (state === LicenseState.READ_ONLY) {
      event = LicenseAuditEvent.ENTER_READ_ONLY;
    } else if (state === LicenseState.INVALID) {
      event = LicenseAuditEvent.VERIFICATION_FAILED;
    }

    if (event) {
      await this.audit(event, license?.licenseId ?? null, {
        state,
        verificationStatus: verificationStatus ?? null,
      });
    }
  }

  private async audit(
    event: LicenseAuditEvent,
    licenseId: string | null,
    metadata: Record<string, unknown>,
    meta: { actor?: string | null; ip?: string | null } = {},
  ): Promise<void> {
    try {
      await this.auditRepo.save(
        this.auditRepo.create({
          event,
          licenseId,
          actor: meta.actor ?? null,
          ip: meta.ip ?? null,
          metadata,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Échec d'écriture du journal de licence (${event}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
